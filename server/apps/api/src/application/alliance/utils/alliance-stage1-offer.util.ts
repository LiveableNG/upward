/* eslint-disable @typescript-eslint/no-explicit-any */
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { getAgencyTeamPmIdsForSubAgent } from './alliance-actor-policy';
import {
  isS3DocumentTemplateKey,
  isS3HtmlTemplateKey,
  mergeAllianceContractPlaceholders,
  summarizeOfferFeeCategories,
} from './alliance-contract-template.util';
import { sanitizeShortletConfig } from './alliance-shortlet.util';

export type AlliancePackageFeeCategory =
  | 'SERVICE_CHARGE'
  | 'CAUTION'
  | 'LEGAL'
  | 'OTHER';

export interface SanitizedPackageFee {
  label: string;
  category: AlliancePackageFeeCategory;
  amount: number;
}

const VALID_FEE_CATEGORIES = new Set<AlliancePackageFeeCategory>([
  'SERVICE_CHARGE',
  'CAUTION',
  'LEGAL',
  'OTHER',
]);

/**
 * Sanitizes raw JSON or DTO packageFees into valid positive fee rows.
 */
export function sanitizePackageFees(raw: unknown): SanitizedPackageFee[] {
  if (!Array.isArray(raw)) return [];
  const result: SanitizedPackageFee[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const label = String((item as any).label || '').trim();
    const amount = Number((item as any).amount || 0);
    const rawCat = String((item as any).category || 'OTHER').toUpperCase() as AlliancePackageFeeCategory;
    const category = VALID_FEE_CATEGORIES.has(rawCat) ? rawCat : 'OTHER';
    if (label.length > 0 && Number.isFinite(amount) && amount > 0) {
      result.push({
        label: label.slice(0, 150),
        category,
        amount: Math.round(amount),
      });
    }
  }
  return result;
}

/**
 * Auto-generates a Stage-1 Total Package offer when a prospect expresses interest
 * on a listing that already has upfront `packageFees` or a default `documentTemplateId`.
 * Safe no-op if an active offer exists or neither field is configured.
 * Commission is always embedded inside baseRent (never added as a tenant line item).
 */
export interface Stage1BookingOptions {
  checkInDate?: Date;
  checkOutDate?: Date;
  nightsCount?: number;
  guestsCount?: number;
}

export async function autoGenerateStage1OfferIfConfigured(
  prisma: PrismaService | any,
  referralId: number,
  s3Service?: S3Service,
  bookingOptions?: Stage1BookingOptions,
): Promise<{ uuid: string; totalPackageAmount: number; status?: string; instantBook?: boolean } | null> {
  if (!prisma?.upward_alliance_referral || !prisma?.upward_alliance_offer) {
    return null;
  }

  const referral = await prisma.upward_alliance_referral.findUnique({
    where: { id: referralId },
    include: {
      listing: {
        select: {
          id: true,
          pmId: true,
          intent: true,
          shortletConfig: true,
          titleDocumentType: true,
          title: true,
          price: true,
          currency: true,
          address: true,
          city: true,
          state: true,
          targetPropertyId: true,
          targetUnitId: true,
          packageFees: true,
          documentTemplateId: true,
          coBrokerCommissionType: true,
          coBrokerCommissionRate: true,
          subAgentCommissionRate: true,
        },
      },
      offers: {
        where: { status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED', 'PAID'] } },
        select: { id: true, uuid: true, status: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!referral || !referral.listing) return null;
  if (referral.status === 'CLOSED' || referral.status === 'CONVERTED' || referral.stage === 'LOST') {
    return null;
  }

  const intent: string = referral.listing.intent || 'RENT';
  const isShortlet = intent === 'SHORTLET';
  const isSale = intent === 'SALE';
  const hasBookingDates = Boolean(
    isShortlet &&
      bookingOptions?.checkInDate &&
      bookingOptions?.checkOutDate &&
      Number(bookingOptions?.nightsCount || 0) >= 1,
  );
  const shortletCfg = isShortlet ? sanitizeShortletConfig(referral.listing.shortletConfig) : null;
  const isInstantBook = Boolean(isShortlet && hasBookingDates && !shortletCfg?.requireHostApproval);

  const existingOffer = referral.offers?.[0] || null;
  if (existingOffer) {
    // For shortlets with updated dates on an unpaid offer, refresh the offer in-place so guests can re-pick dates cleanly
    if (
      isShortlet &&
      hasBookingDates &&
      (existingOffer.status === 'PENDING_APPROVAL' || existingOffer.status === 'SENT')
    ) {
      const unitPrice = Math.max(0, Math.round(Number(referral.listing.price || 0)));
      const nightsCount = Math.max(1, Number(bookingOptions?.nightsCount || 1));
      const baseRent = unitPrice * nightsCount;
      const fees = sanitizePackageFees(referral.listing.packageFees);
      const otherFeesTotal = fees.reduce((sum, f) => sum + f.amount, 0);
      const totalPackageAmount = baseRent + otherFeesTotal;
      const nextStatus = isInstantBook ? 'SENT' : 'PENDING_APPROVAL';
      const baseLineLabel = `Shortlet Stay (${nightsCount} night${nightsCount > 1 ? 's' : ''})`;

      const updated = await prisma.$transaction(async (tx: any) => {
        if (tx.upward_alliance_offer_item?.deleteMany) {
          await tx.upward_alliance_offer_item.deleteMany({
            where: { offerId: existingOffer.id },
          });
        }
        return tx.upward_alliance_offer.update({
          where: { id: existingOffer.id },
          data: {
            baseRent,
            otherFeesTotal,
            totalPackageAmount,
            checkInDate: bookingOptions?.checkInDate,
            checkOutDate: bookingOptions?.checkOutDate,
            nightsCount,
            guestsCount: Number(bookingOptions?.guestsCount || 1),
            status: nextStatus,
            expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            items: {
              create: [
                {
                  label: baseLineLabel,
                  category: 'RENT' as const,
                  amount: baseRent,
                  isLocked: true,
                  sortOrder: 0,
                },
                ...fees.map((f, idx) => ({
                  label: f.label,
                  category: f.category,
                  amount: f.amount,
                  isLocked: false,
                  sortOrder: idx + 1,
                })),
              ],
            },
          },
          select: { uuid: true, totalPackageAmount: true, status: true },
        });
      });

      return { ...updated, instantBook: isInstantBook };
    }
    return null;
  }

  const fees = sanitizePackageFees(referral.listing.packageFees);
  const templateId: number | null = referral.listing.documentTemplateId ?? null;
  if (!hasBookingDates && fees.length === 0 && !templateId) {
    return null;
  }

  const listingOwnerPmId: number = referral.listing.pmId;
  const ownerProfile = await prisma.upward_alliance_pm_profile?.findUnique({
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

  let contractTitle: string | null = null;
  let contractContent: string | null = null;
  if (templateId && prisma.upward_pm_document_template) {
    const tpl = await prisma.upward_pm_document_template.findFirst({
      where: { id: templateId, pmId: principalPmId },
      select: { name: true, content: true },
    });
    if (tpl) {
      contractTitle = tpl.name;
      contractContent = tpl.content;
      if (contractContent && isS3HtmlTemplateKey(contractContent) && s3Service) {
        contractContent = await s3Service
          .getFileContent(contractContent)
          .catch(() => contractContent);
      }
    }
  }

  const unitPrice = Math.max(0, Math.round(Number(referral.listing.price || 0)));
  const nightsCount = hasBookingDates ? Math.max(1, Number(bookingOptions?.nightsCount || 1)) : 1;
  const baseRent = hasBookingDates ? unitPrice * nightsCount : unitPrice;
  const baseLineLabel = hasBookingDates
    ? `Shortlet Stay (${nightsCount} night${nightsCount > 1 ? 's' : ''})`
    : isSale
      ? 'Asking Sale Price'
      : 'Base Annual Rent';
  let isSubAgentReferrer = false;
  if (referral.referringPmId) {
    try {
      const refTeam = await getAgencyTeamPmIdsForSubAgent(prisma, referral.referringPmId);
      if (
        refTeam.includes(listingOwnerPmId) ||
        (referral.referringPmId === listingOwnerPmId && refTeam.length > 0)
      ) {
        isSubAgentReferrer = true;
      }
    } catch {
      isSubAgentReferrer = false;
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
  commissionAmount = baseRent > 0 ? Math.min(commissionAmount, baseRent) : 0;

  const otherFeesTotal = fees.reduce((sum, f) => sum + f.amount, 0);
  const totalPackageAmount = baseRent + otherFeesTotal;

  if (contractContent && !isS3DocumentTemplateKey(contractContent)) {
    const principalProfile = await prisma.upward_alliance_pm_profile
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

    if (referral.listing.targetPropertyId && prisma.upward_pm_property?.findUnique) {
      const prop = await prisma.upward_pm_property
        .findUnique({
          where: { id: referral.listing.targetPropertyId },
          select: { name: true, address: true },
        })
        .catch(() => null);
      if (prop?.name) propertyName = prop.name;
      if (prop?.address) propertyAddress = prop.address;
    }

    if (referral.listing.targetUnitId && prisma.upward_pm_unit?.findUnique) {
      const unit = await prisma.upward_pm_unit
        .findUnique({
          where: { id: referral.listing.targetUnitId },
          select: { unitName: true },
        })
        .catch(() => null);
      if (unit?.unitName) unitName = unit.unitName;
    }

    const feeSummary = summarizeOfferFeeCategories(fees);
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
      leaseStartDate: new Date(),
      tenancyDurationMonths: 12,
      agreementDate: new Date(),
      landlordName: pmCompanyName,
      pmCompanyName,
      pmEmail: principalProfile?.email || null,
      pmPhone: principalProfile?.phone || null,
    });
    contractContent = merged.content;
  }

  const itemsToCreate = [
    {
      label: baseLineLabel,
      category: 'RENT' as const,
      amount: baseRent,
      isLocked: true,
      sortOrder: 0,
    },
    ...fees.map((f, idx) => ({
      label: f.label,
      category: f.category,
      amount: f.amount,
      isLocked: false,
      sortOrder: idx + 1,
    })),
  ];

  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx: any) => {
    const offer = await tx.upward_alliance_offer.create({
      data: {
        referralId: referral.id,
        listingId: referral.listing.id,
        createdByPmId: principalPmId,
        principalPmId,
        baseRent,
        commissionAmount,
        otherFeesTotal,
        totalPackageAmount,
        currency: referral.listing.currency || 'NGN',
        documentTemplateId: contractTitle ? templateId : null,
        contractTitle,
        contractContent,
        tenancyDurationMonths: 12,
        checkInDate: hasBookingDates ? bookingOptions?.checkInDate : null,
        checkOutDate: hasBookingDates ? bookingOptions?.checkOutDate : null,
        nightsCount: hasBookingDates ? nightsCount : null,
        guestsCount: hasBookingDates ? Number(bookingOptions?.guestsCount || 1) : null,
        status: isInstantBook ? 'SENT' : 'PENDING_APPROVAL',
        notes: null,
        expiresAt,
        items: { create: itemsToCreate },
      },
      select: { uuid: true, totalPackageAmount: true, status: true },
    });

    if (isInstantBook && tx.upward_alliance_referral?.update) {
      await tx.upward_alliance_referral
        .update({
          where: { id: referral.id },
          data: { stage: 'APPLICATION' },
        })
        .catch(() => null);
    }

    return offer;
  });

  return { ...created, instantBook: isInstantBook };
}
