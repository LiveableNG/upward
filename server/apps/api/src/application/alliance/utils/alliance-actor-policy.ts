import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

export interface ResolvedAlliancePublishPolicy {
  pmId: number;
  source: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  isVerifiedPrincipal: boolean;
  isSupervisedSubAgent: boolean;
  canPublishIndependently?: boolean;
  linkedPrincipalPmId?: number | null;
  principalPmId: number | null;
  principalSource: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT' | null;
  principalDisplayName: string | null;
  /** When set (supervised sub-agent), rent settlement defaults to this Principal account */
  lockedSettlementAccountId: number | null;
}

/**
 * Checks whether `actorPmId` is the supervising Principal of an unverified sub-agent `listingOwnerPmId`.
 * Independently verified sub-agents publish as their own entity and are not overridden by a Principal.
 */
export async function isPrincipalOfListingOwner(
  prisma: PrismaService,
  actorPmId: number,
  listingOwnerPmId: number,
): Promise<boolean> {
  if (actorPmId === listingOwnerPmId) return false;
  const subProfile = await (prisma as any).upward_alliance_pm_profile.findUnique({
    where: { pmId: listingOwnerPmId },
    select: {
      parentProfileId: true,
      subAgentStatus: true,
      verificationStatus: true,
      parentProfile: { select: { pmId: true } },
    },
  });
  return Boolean(
    subProfile?.parentProfileId &&
      subProfile?.subAgentStatus === 'APPROVED' &&
      subProfile?.verificationStatus !== 'VERIFIED' &&
      subProfile?.parentProfile?.pmId === actorPmId,
  );
}

/**
 * If `pmId` is an approved sub-agent under a Principal, returns the PM IDs of all other
 * members in the same agency pool (the Principal + all other approved sibling sub-agents).
 * Returns [] if the user is not an approved sub-agent.
 */
export async function getAgencyTeamPmIdsForSubAgent(
  prisma: PrismaService,
  pmId: number,
): Promise<number[]> {
  const viewerProfile = await (prisma as any).upward_alliance_pm_profile.findUnique({
    where: { pmId },
    select: {
      parentProfileId: true,
      subAgentStatus: true,
      parentProfile: {
        select: {
          pmId: true,
          subAgents: {
            where: { subAgentStatus: 'APPROVED' },
            select: { pmId: true },
          },
        },
      },
    },
  });

  if (
    !viewerProfile?.parentProfileId ||
    viewerProfile?.subAgentStatus !== 'APPROVED' ||
    !viewerProfile?.parentProfile?.pmId
  ) {
    return [];
  }

  const ids = new Set<number>([viewerProfile.parentProfile.pmId]);
  for (const sibling of viewerProfile.parentProfile.subAgents || []) {
    if (sibling.pmId && sibling.pmId !== pmId) {
      ids.add(sibling.pmId);
    }
  }
  ids.delete(pmId);
  return Array.from(ids);
}

/**
 * Enforces the Upward Alliance publishing & rent-settlement policy:
 * - Upward PM & Good Tenants PMs are approved Principals.
 * - Verified independent agents (NIESV / Company / Admin) are approved Principals.
 * - Approved sub-agents can publish immediately under their Principal, but rent settlement
 *   is strictly locked to their Principal's settlement account.
 * - Unverified independent agents are blocked from creating/publishing listings
 *   (they can still browse Discover, share links, and earn commissions).
 */
export async function resolveAlliancePublishPolicy(
  prisma: PrismaService,
  pmId: number,
): Promise<ResolvedAlliancePublishPolicy> {
  const profile = await (prisma as any).upward_alliance_pm_profile.findUnique({
    where: { pmId },
    select: {
      id: true,
      pmId: true,
      isEnabled: true,
      source: true,
      verificationStatus: true,
      parentProfileId: true,
      subAgentStatus: true,
      parentProfile: {
        select: {
          id: true,
          pmId: true,
          source: true,
          displayName: true,
          companyName: true,
        },
      },
    },
  });

  if (!profile || !profile.isEnabled) {
    throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
  }

  const source = (profile.source || 'UPWARD_PM') as
    | 'UPWARD_PM'
    | 'GOOD_TENANTS'
    | 'ALLIANCE_DIRECT';

  const hasApprovedParent = Boolean(
    profile.parentProfileId &&
      profile.subAgentStatus === 'APPROVED' &&
      profile.parentProfile?.pmId,
  );
  const isVerified = profile.verificationStatus === 'VERIFIED';
  const isSupervisedSubAgent = hasApprovedParent && !isVerified;

  // An unverified supervised sub-agent operates under their Principal's rent settlement rules.
  if (isSupervisedSubAgent) {
    const principalPmId: number = profile.parentProfile.pmId;
    const principalAccount = await (prisma as any).upward_settlement_account.findFirst({
      where: { pmId: principalPmId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    return {
      pmId,
      source,
      isVerifiedPrincipal: false,
      isSupervisedSubAgent: true,
      canPublishIndependently: false,
      linkedPrincipalPmId: principalPmId,
      principalPmId,
      principalSource: (profile.parentProfile.source || 'UPWARD_PM') as
        | 'UPWARD_PM'
        | 'GOOD_TENANTS'
        | 'ALLIANCE_DIRECT',
      principalDisplayName:
        profile.parentProfile.companyName || profile.parentProfile.displayName || null,
      lockedSettlementAccountId: principalAccount?.id ?? null,
    };
  }

  // Independently verified sub-agents publish under their own entity & settlement accounts,
  // while keeping their team link to view and refer their Principal's listings.
  if (hasApprovedParent && isVerified) {
    return {
      pmId,
      source,
      isVerifiedPrincipal: true,
      isSupervisedSubAgent: false,
      canPublishIndependently: true,
      linkedPrincipalPmId: profile.parentProfile.pmId,
      principalPmId: null,
      principalSource: null,
      principalDisplayName:
        profile.parentProfile.companyName || profile.parentProfile.displayName || null,
      lockedSettlementAccountId: null,
    };
  }

  const isApprovedHostPm = source === 'UPWARD_PM' || source === 'GOOD_TENANTS';
  const isVerifiedIndependent = isVerified;

  if (!isApprovedHostPm && !isVerifiedIndependent) {
    throw new ForbiddenException({
      code: 'VERIFICATION_REQUIRED',
      message:
        'Verify your account or join an approved Principal Agent to publish listings. You can still browse Discover and share listings to earn commissions.',
    });
  }

  return {
    pmId,
    source,
    isVerifiedPrincipal: true,
    isSupervisedSubAgent: false,
    canPublishIndependently: true,
    linkedPrincipalPmId: null,
    principalPmId: null,
    principalSource: null,
    principalDisplayName: null,
    lockedSettlementAccountId: null,
  };
}
