/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceTotalPackageOfferDto } from '../dtos/alliance-offer.dto';
import {
  getAgencyTeamPmIdsForSubAgent,
  isPrincipalOfListingOwner,
  resolveAlliancePublishPolicy,
} from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import {
  isS3DocumentTemplateKey,
  isS3HtmlTemplateKey,
  mergeAllianceContractPlaceholders,
  summarizeOfferFeeCategories,
} from '../utils/alliance-contract-template.util';
import { buildAllianceDealPath } from '../utils/alliance-url.util';
import {
  assertNoShortletOverlap,
  formatShortletDateLabel,
  parseShortletDates,
} from '../utils/alliance-shortlet.util';

@Injectable()
export class CreateAllianceTotalPackageOfferUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(
    referralUuid: string,
    dto: CreateAllianceTotalPackageOfferDto,
    actor: PmActorContext,
  ) {
    const pmId = actor.ownerPmId;

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      include: {
        listing: {
          select: {
            id: true,
            uuid: true,
            pmId: true,
            title: true,
            intent: true,
            shortletConfig: true,
            titleDocumentType: true,
            price: true,
            currency: true,
            address: true,
            city: true,
            state: true,
            targetPropertyId: true,
            targetUnitId: true,
            coBrokerCommissionType: true,
            coBrokerCommissionRate: true,
            subAgentCommissionRate: true,
          },
        },
      },
    });

    if (!referral || !referral.listing) {
      throw new NotFoundException('Referral not found');
    }
    if (referral.status === 'CLOSED' || referral.stage === 'LOST') {
      throw new BadRequestException('Cannot send a Total Package offer on a closed lead');
    }
    if (referral.status === 'CONVERTED' || referral.stage === 'CONVERTED') {
      throw new BadRequestException('This lead has already been converted');
    }
    if (referral.stage === 'NEW') {
      throw new BadRequestException(
        'Wait for the prospect to accept the recommendation or express interest before sending a Total Package offer.',
      );
    }

    const listingOwnerPmId: number = referral.listing.pmId;
    const ownerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: listingOwnerPmId },
      select: {
        parentProfileId: true,
        subAgentStatus: true,
        verificationStatus: true,
        parentProfile: { select: { pmId: true } },
      },
    });

    const principalPmId: number =
      ownerProfile?.parentProfileId &&
      ownerProfile?.subAgentStatus === 'APPROVED' &&
      ownerProfile?.verificationStatus !== 'VERIFIED' &&
      ownerProfile?.parentProfile?.pmId
        ? ownerProfile.parentProfile.pmId
        : listingOwnerPmId;

    const actorPolicy = await resolveAlliancePublishPolicy(this.prisma, pmId);
    const actorIsPrincipal =
      pmId === principalPmId ||
      (await isPrincipalOfListingOwner(this.prisma, pmId, listingOwnerPmId));
    const actorIsSubAgent = Boolean(
      (actorPolicy.isSupervisedSubAgent && actorPolicy.principalPmId === principalPmId) ||
        actorPolicy.linkedPrincipalPmId === principalPmId,
    );

    if (!actorIsPrincipal && !(actorIsSubAgent && referral.referringPmId === pmId)) {
      throw new ForbiddenException(
        'Only the Principal (or the supervised sub-agent who owns this lead) can draft a Total Package offer.',
      );
    }

    // Enforce CUSTOM employee property scope when acting on company-owned listings
    if (referral.listing.pmId === pmId) {
      await assertEmployeeListingAccess(this.prisma, actor, referral.listing);
    }

    // Validate optional contract template strictly belongs to the Principal
    let contractTitle: string | null = null;
    let contractContent: string | null = null;
    if (dto.documentTemplateId) {
      const tpl = await (this.prisma as any).upward_pm_document_template.findFirst({
        where: { id: dto.documentTemplateId, pmId: principalPmId },
        select: { id: true, name: true, content: true },
      });
      if (!tpl) {
        throw new BadRequestException(
          'Selected contract template does not belong to this Principal account.',
        );
      }
      contractTitle = tpl.name;
      contractContent = tpl.content;
      if (contractContent && isS3HtmlTemplateKey(contractContent) && this.s3Service) {
        contractContent = await this.s3Service
          .getFileContent(contractContent)
          .catch(() => contractContent);
      }
    }

    // Lock Base Price & One-Time Commission Fee strictly from listing + referrer role
    const listingIntent: string = referral.listing.intent || 'RENT';
    const isShortlet = listingIntent === 'SHORTLET';
    const isSale = listingIntent === 'SALE';
    const unitPrice = Math.max(0, Number(referral.listing.price || 0));

    let checkInDate: Date | null = null;
    let checkOutDate: Date | null = null;
    let nightsCount: number | null = null;
    let guestsCount: number | null = null;
    let isDepositOnly = false;
    let baseRent = unitPrice;
    let baseLineLabel = 'Base Annual Rent';

    if (isShortlet) {
      const priorForDates = await (this.prisma as any).upward_alliance_offer.findFirst({
        where: { referralId: referral.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, checkInDate: true, checkOutDate: true, guestsCount: true },
      });
      const parsed = parseShortletDates(
        dto.checkInDate ?? priorForDates?.checkInDate,
        dto.checkOutDate ?? priorForDates?.checkOutDate,
      );
      await assertNoShortletOverlap(
        this.prisma,
        referral.listing.id,
        parsed.checkInDate,
        parsed.checkOutDate,
        undefined,
        referral.listing.shortletConfig,
      );
      checkInDate = parsed.checkInDate;
      checkOutDate = parsed.checkOutDate;
      nightsCount = parsed.nightsCount;
      guestsCount = Math.max(1, Number(dto.guestsCount ?? priorForDates?.guestsCount ?? 1));
      baseRent = Math.round(unitPrice * nightsCount);
      baseLineLabel = `Shortlet Stay (${nightsCount} night${nightsCount > 1 ? 's' : ''})`;
    } else if (isSale) {
      if (dto.isDepositOnly && Number(dto.depositAmount) > 0) {
        isDepositOnly = true;
        baseRent = Math.round(Number(dto.depositAmount));
        baseLineLabel = 'Reservation / Commitment Deposit';
      } else {
        baseLineLabel = 'Purchase Price';
      }
    }
    let isSubAgentReferrer = false;
    if (referral.referringPmId) {
      const refTeam = await getAgencyTeamPmIdsForSubAgent(this.prisma, referral.referringPmId);
      if (
        refTeam.includes(listingOwnerPmId) ||
        (referral.referringPmId === listingOwnerPmId && refTeam.length > 0)
      ) {
        isSubAgentReferrer = true;
      }
    }
    const isDirectPrincipalLead =
      referral.referringPmId === principalPmId && !isSubAgentReferrer;

    let commissionAmount = 0;
    if (!isDirectPrincipalLead) {
      if (isSubAgentReferrer) {
        commissionAmount = Math.max(
          0,
          Math.round(Number(referral.listing.subAgentCommissionRate ?? 0)),
        );
      } else {
        const raw = Number(referral.listing.coBrokerCommissionRate ?? 0);
        commissionAmount =
          referral.listing.coBrokerCommissionType === 'PERCENTAGE'
            ? Math.round((baseRent * raw) / 100)
            : Math.max(0, Math.round(raw));
      }
    }

    // Clamp embedded commission so it never exceeds base rent; never expose as a separate tenant line item.
    commissionAmount = baseRent > 0 ? Math.min(commissionAmount, baseRent) : 0;

    const customItems = (dto.items || []).filter((it) => Number(it.amount) > 0);
    const otherFeesTotal = customItems.reduce((sum, it) => sum + Number(it.amount), 0);
    const totalPackageAmount = baseRent + otherFeesTotal;

    const lineItemsToCreate: Array<{
      label: string;
      category: 'RENT' | 'COMMISSION' | 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';
      amount: number;
      isLocked: boolean;
      sortOrder: number;
    }> = [
      {
        label: baseLineLabel,
        category: 'RENT',
        amount: baseRent,
        isLocked: true,
        sortOrder: 0,
      },
      ...customItems.map((it, idx) => ({
        label: it.label.trim(),
        category: it.category,
        amount: Number(it.amount),
        isLocked: false,
        sortOrder: idx + 1,
      })),
    ];

    const expiresAt = new Date(Date.now() + (dto.expiresInDays || 14) * 24 * 60 * 60 * 1000);
    const parsedMoveInDate = dto.moveInDate ? new Date(dto.moveInDate) : null;
    const validMoveInDate =
      parsedMoveInDate && !Number.isNaN(parsedMoveInDate.getTime()) ? parsedMoveInDate : null;
    const tenancyDurationMonths = dto.tenancyDurationMonths || 12;

    if (contractContent && !isS3DocumentTemplateKey(contractContent)) {
      const principalProfile = await (this.prisma as any).upward_alliance_pm_profile
        ?.findUnique?.({
          where: { pmId: principalPmId },
          select: {
            displayName: true,
            companyName: true,
            email: true,
            phone: true,
          },
        })
        ?.catch?.(() => null);

      let propertyName: string | null = referral.listing.title || null;
      let propertyAddress: string | null = [
        referral.listing.address,
        referral.listing.city,
        referral.listing.state,
      ]
        .filter(Boolean)
        .join(', ') || null;
      let unitName: string | null = null;

      if (referral.listing.targetPropertyId && (this.prisma as any).upward_pm_property?.findUnique) {
        const prop = await (this.prisma as any).upward_pm_property
          .findUnique({
            where: { id: referral.listing.targetPropertyId },
            select: { name: true, address: true },
          })
          .catch(() => null);
        if (prop?.name) propertyName = prop.name;
        if (prop?.address) propertyAddress = prop.address;
      }

      if (referral.listing.targetUnitId && (this.prisma as any).upward_pm_unit?.findUnique) {
        const unit = await (this.prisma as any).upward_pm_unit
          .findUnique({
            where: { id: referral.listing.targetUnitId },
            select: { unitName: true },
          })
          .catch(() => null);
        if (unit?.unitName) unitName = unit.unitName;
      }

      const feeSummary = summarizeOfferFeeCategories(customItems);
      const pmCompanyName =
        principalProfile?.companyName || principalProfile?.displayName || null;

      const merged = mergeAllianceContractPlaceholders(contractContent, {
        tenantName: referral.clientName,
        tenantEmail: referral.clientEmail,
        tenantPhone: referral.clientPhone,
        propertyName,
        unitName,
        propertyAddress,
        rentAmount: baseRent,
        serviceCharge: feeSummary.serviceCharge,
        cautionFee: feeSummary.cautionFee,
        legalFee: feeSummary.legalFee,
        otherFees: feeSummary.otherFees,
        totalPackage: totalPackageAmount,
        currency: referral.listing.currency || 'NGN',
        leaseStartDate: validMoveInDate,
        tenancyDurationMonths,
        agreementDate: new Date(),
        landlordName: pmCompanyName,
        pmCompanyName,
        pmEmail: principalProfile?.email || null,
        pmPhone: principalProfile?.phone || null,
      });
      contractContent = merged.content;
    }

    let hadPriorOffer = false;
    let wasPendingApproval = false;

    const offer = await this.prisma.$transaction(async (tx: any) => {
      // Inspect existing open offers before superseding them so we send the right context email
      const priorOffers = await tx.upward_alliance_offer.findMany({
        where: { referralId: referral.id, status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] } },
        select: { status: true, paymentRequestId: true },
      });
      hadPriorOffer = priorOffers.length > 0;
      wasPendingApproval = priorOffers.some((o: any) => o.status === 'PENDING_APPROVAL');

      const prevPrIds = priorOffers.map((o: any) => o.paymentRequestId).filter(Boolean);
      if (prevPrIds.length > 0) {
        await tx.upward_payment_request.updateMany({
          where: { id: { in: prevPrIds }, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
      }

      // Expire any previous open offers on this referral
      await tx.upward_alliance_offer.updateMany({
        where: { referralId: referral.id, status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] } },
        data: { status: 'EXPIRED' },
      });

      const created = await tx.upward_alliance_offer.create({
        data: {
          referralId: referral.id,
          listingId: referral.listing.id,
          createdByPmId: pmId,
          principalPmId,
          baseRent,
          commissionAmount,
          otherFeesTotal,
          totalPackageAmount,
          currency: referral.listing.currency || 'NGN',
          documentTemplateId: dto.documentTemplateId ?? null,
          contractTitle,
          contractContent,
          moveInDate: isShortlet || isSale ? null : validMoveInDate,
          tenancyDurationMonths: isShortlet || isSale ? 12 : tenancyDurationMonths,
          checkInDate,
          checkOutDate,
          nightsCount,
          guestsCount,
          isDepositOnly,
          status: 'SENT',
          notes: dto.notes?.trim() || null,
          expiresAt,
          items: {
            create: lineItemsToCreate,
          },
        },
        include: {
          items: { orderBy: { sortOrder: 'asc' } },
        },
      });

      // Advance referral to APPLICATION stage
      await tx.upward_alliance_referral.update({
        where: { id: referral.id },
        data: { stage: 'APPLICATION' },
      });

      return created;
    });

    // Notify tenant (in-app + push + branded email) and notify counterpart PM/agent in Alliance
    if (this.allianceNotifications) {
      const totalFormatted = this.allianceNotifications.formatNaira(totalPackageAmount);
      const listingTitle = referral.listing.title || 'your selected property';
      const counterpartPmId =
        pmId === principalPmId
          ? referral.referringPmId && referral.referringPmId !== principalPmId
            ? referral.referringPmId
            : null
          : principalPmId;

      const dealPath = referral.shareToken
        ? buildAllianceDealPath(referral.shareToken)
        : '/dashboard/alliance?tab=deals';

      const escapeHtml = (v: string) =>
        v
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      const safeClientName = escapeHtml(referral.clientName || 'there');
      const safeListingTitle = escapeHtml(listingTitle);

      const roomName = isShortlet ? 'Booking Room' : 'Deal Room';
      const offerNoun = isShortlet
        ? 'Booking Offer'
        : isSale
          ? isDepositOnly
            ? 'Reservation Deposit'
            : 'Purchase Offer'
          : 'Total Package';
      const stayNote =
        isShortlet && checkInDate && checkOutDate && nightsCount
          ? ` (${formatShortletDateLabel(checkInDate)} to ${formatShortletDateLabel(checkOutDate)}, ${nightsCount} night${nightsCount > 1 ? 's' : ''})`
          : '';

      const tenantNotification = wasPendingApproval
        ? {
            title: isShortlet ? 'Booking Updated & Approved' : 'Offer Updated & Approved',
            message: `Your ${offerNoun} for "${listingTitle}"${stayNote} was updated to ${totalFormatted} and unlocked for payment.`,
            subject: `Updated & Approved: ${listingTitle}`,
            heading: isShortlet ? 'Your Booking Was Updated & Approved' : 'Your Offer Was Updated & Approved',
            bodyHtml: `<p>Hi <strong>${safeClientName}</strong>,</p><p>The host updated your ${offerNoun} for <strong>${safeListingTitle}</strong>${stayNote} (<strong>${totalFormatted}</strong>) and unlocked checkout. Open your ${roomName} to review and complete payment.</p>`,
            ctaLabel: `Open ${roomName}`,
          }
        : hadPriorOffer
          ? {
              title: `${offerNoun} Updated`,
              message: `Your ${offerNoun} for "${listingTitle}"${stayNote} was updated to ${totalFormatted}. Open your ${roomName} to review.`,
              subject: `Offer Updated: ${listingTitle}`,
              heading: `Your ${offerNoun} Was Updated`,
              bodyHtml: `<p>Hi <strong>${safeClientName}</strong>,</p><p>Your ${offerNoun} for <strong>${safeListingTitle}</strong>${stayNote} has been updated to <strong>${totalFormatted}</strong>. Open your ${roomName} to review the updated breakdown and proceed.</p>`,
              ctaLabel: `Open ${roomName}`,
            }
          : {
              title: `Your ${offerNoun} Is Ready`,
              message: `Review your itemized ${offerNoun} (${totalFormatted}) for "${listingTitle}"${stayNote}.`,
              subject: `${offerNoun} Ready: ${listingTitle}`,
              heading: `Your ${offerNoun} Is Ready`,
              bodyHtml: `<p>Hi <strong>${safeClientName}</strong>,</p><p>Your itemized ${offerNoun} of <strong>${totalFormatted}</strong> for <strong>${safeListingTitle}</strong>${stayNote} is ready. Open your ${roomName} to review and complete payment.</p>`,
              ctaLabel: `Open ${roomName}`,
            };

      await Promise.all([
        this.allianceNotifications.notifyTenant({
          userId: referral.matchedUserId,
          guestEmail: referral.clientEmail,
          title: tenantNotification.title,
          message: tenantNotification.message,
          type: 'ALLIANCE_OFFER',
          url: dealPath,
          push: true,
          email: {
            subject: tenantNotification.subject,
            heading: tenantNotification.heading,
            bodyHtml: tenantNotification.bodyHtml,
            ctaLabel: tenantNotification.ctaLabel,
            ctaUrl: dealPath,
          },
        }),
        counterpartPmId
          ? this.allianceNotifications.notifyPm(counterpartPmId, {
              title: 'Total Package Offer Sent',
              message: `A Total Package offer of ${totalFormatted} was sent to ${referral.clientName || 'the prospect'} for ${listingTitle}.`,
              type: 'ALLIANCE_OFFER_SENT',
              url: '/referrals',
            })
          : Promise.resolve(),
      ]);
    } else if (referral.matchedUserId) {
      await (this.prisma as any).upward_notification
        ?.create({
          data: {
            userId: referral.matchedUserId,
            title: 'Your Total Package Offer is Ready',
            message: `Review your itemized Total Package (${offer.currency} ${totalPackageAmount.toLocaleString()}) for "${referral.listing.title}".`,
            type: 'ALLIANCE_OFFER',
          },
        })
        .catch(() => undefined);
    }

    return offer;
  }
}
