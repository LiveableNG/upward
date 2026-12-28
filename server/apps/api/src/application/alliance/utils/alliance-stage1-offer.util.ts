/* eslint-disable @typescript-eslint/no-explicit-any */
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { getAgencyTeamPmIdsForSubAgent } from './alliance-actor-policy';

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
export async function autoGenerateStage1OfferIfConfigured(
  prisma: PrismaService | any,
  referralId: number,
): Promise<{ uuid: string; totalPackageAmount: number } | null> {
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
          title: true,
          price: true,
          currency: true,
          packageFees: true,
          documentTemplateId: true,
          coBrokerCommissionType: true,
          coBrokerCommissionRate: true,
          subAgentCommissionRate: true,
        },
      },
      offers: {
        where: { status: { in: ['SENT', 'SIGNED', 'PAID'] } },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!referral || !referral.listing) return null;
  if (referral.status === 'CLOSED' || referral.status === 'CONVERTED' || referral.stage === 'LOST') {
    return null;
  }
  if (referral.offers && referral.offers.length > 0) {
    return null;
  }

  const fees = sanitizePackageFees(referral.listing.packageFees);
  const templateId: number | null = referral.listing.documentTemplateId ?? null;
  if (fees.length === 0 && !templateId) {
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
    }
  }

  const baseRent = Math.max(0, Math.round(Number(referral.listing.price || 0)));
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

  const itemsToCreate = [
    {
      label: 'Base Annual Rent',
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
        status: 'SENT',
        notes: 'Generated automatically from the listing Total Package.',
        expiresAt,
        items: { create: itemsToCreate },
      },
      select: { uuid: true, totalPackageAmount: true },
    });

    await tx.upward_alliance_referral.update({
      where: { id: referral.id },
      data: { stage: 'APPLICATION' },
    });

    return offer;
  });

  return created;
}
