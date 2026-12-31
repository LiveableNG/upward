/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  isPrincipalOfListingOwner,
  resolveAlliancePublishPolicy,
} from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import { buildAllianceDealPath } from '../utils/alliance-url.util';
import {
  assertNoShortletOverlap,
  formatShortletDateLabel,
} from '../utils/alliance-shortlet.util';

@Injectable()
export class ApproveAllianceOfferUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(referralUuid: string, actor: PmActorContext) {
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
            status: true,
            targetPropertyId: true,
            targetUnitId: true,
          },
        },
        offers: {
          where: { status: 'PENDING_APPROVAL' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });

    if (!referral || !referral.listing) {
      throw new NotFoundException('Referral not found');
    }
    if (referral.listing.status === 'ARCHIVED') {
      throw new BadRequestException('This listing has already been rented or archived.');
    }
    if (referral.status === 'CLOSED' || referral.stage === 'LOST') {
      throw new BadRequestException('Cannot approve an offer on a closed lead.');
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
        'Only the Principal property manager can approve and unlock signing & payment.',
      );
    }

    if (referral.listing.pmId === pmId) {
      await assertEmployeeListingAccess(this.prisma, actor, referral.listing);
    }

    const pendingOffer = referral.offers?.[0];
    if (!pendingOffer) {
      throw new NotFoundException('No offer pending approval found for this lead.');
    }

    const listingIntent: string = referral.listing.intent || 'RENT';
    const isShortlet = listingIntent === 'SHORTLET';
    const isSale = listingIntent === 'SALE';
    if (isShortlet && pendingOffer.checkInDate && pendingOffer.checkOutDate) {
      await assertNoShortletOverlap(
        this.prisma,
        referral.listing.id,
        new Date(pendingOffer.checkInDate),
        new Date(pendingOffer.checkOutDate),
        pendingOffer.id,
        referral.listing.shortletConfig,
      );
    }

    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.$transaction(async (tx: any) => {
      const offer = await tx.upward_alliance_offer.update({
        where: { id: pendingOffer.id },
        data: {
          status: 'SENT',
          expiresAt,
        },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      });

      await tx.upward_alliance_referral.update({
        where: { id: referral.id },
        data: { stage: 'APPLICATION' },
      });

      return offer;
    });

    if (this.allianceNotifications) {
      const listingTitle = referral.listing.title || 'your selected property';
      const totalFormatted = this.allianceNotifications.formatNaira(updated.totalPackageAmount);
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

      const staySummary =
        isShortlet && pendingOffer.checkInDate && pendingOffer.checkOutDate
          ? ` (${formatShortletDateLabel(pendingOffer.checkInDate)} to ${formatShortletDateLabel(pendingOffer.checkOutDate)}, ${pendingOffer.nightsCount || 1} night${(pendingOffer.nightsCount || 1) > 1 ? 's' : ''})`
          : '';
      const heading = isShortlet
        ? 'Your Booking Is Approved!'
        : isSale
          ? 'Your Purchase Offer Is Approved'
          : "You're Approved to Proceed";
      const subject = isShortlet
        ? `Booking Approved: ${listingTitle}`
        : isSale
          ? `Offer Approved: ${listingTitle}`
          : `Approved: Sign & Pay for ${listingTitle}`;
      const bodyHtml = isShortlet
        ? `<p>Hi <strong>${safeClientName}</strong>,</p><p>The host confirmed availability for <strong>${safeListingTitle}</strong>${staySummary}. Open your Booking Room to complete your <strong>${totalFormatted}</strong> payment and lock in your stay.</p>`
        : isSale
          ? `<p>Hi <strong>${safeClientName}</strong>,</p><p>Your offer for <strong>${safeListingTitle}</strong> has been approved. Open your Deal Room to review any agreement and complete your <strong>${totalFormatted}</strong> payment.</p>`
          : `<p>Hi <strong>${safeClientName}</strong>,</p><p>Your application for <strong>${safeListingTitle}</strong> has been approved. Open your Deal Room to e-sign your tenancy agreement and complete your <strong>${totalFormatted}</strong> Total Package payment.</p>`;

      await this.allianceNotifications.notifyTenant({
        userId: referral.matchedUserId,
        guestEmail: referral.clientEmail,
        title: isShortlet ? 'Booking Approved: Ready to Pay' : 'Approved: Ready to Sign & Pay',
        message: isShortlet
          ? `Your stay at "${listingTitle}"${staySummary} (${totalFormatted}) is approved. Open your Booking Room to pay.`
          : `Your application for "${listingTitle}" (${totalFormatted}) has been approved. Open your Deal Room to sign and pay.`,
        type: 'ALLIANCE_OFFER',
        url: dealPath,
        push: true,
        email: {
          subject,
          heading,
          bodyHtml,
          ctaLabel: isShortlet ? 'Open Booking Room' : 'Open Deal Room',
          ctaUrl: dealPath,
        },
      });
    }

    return updated;
  }
}
