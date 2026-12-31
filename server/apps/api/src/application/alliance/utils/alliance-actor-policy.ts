import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

export interface ResolvedAlliancePublishPolicy {
  pmId: number;
  source: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  isVerifiedPrincipal: boolean;
  isSupervisedSubAgent: boolean;
  isApprovedSubAgent?: boolean;
  canPublishIndependently?: boolean;
  linkedPrincipalPmId?: number | null;
  principalPmId: number | null;
  principalSource: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT' | null;
  principalDisplayName: string | null;
  /** When set (approved sub-agent), rent settlement locks to this Principal account when publishing under Principal */
  lockedSettlementAccountId: number | null;
}

/**
 * Approved sub-agents own their personal listings outright (`listing.pmId === subAgentPmId`),
 * while listings published under a Principal are created directly with `listing.pmId === principalPmId`.
 * Therefore another PM is never allowed to override a listing owned by a different approved sub-agent.
 */
export async function isPrincipalOfListingOwner(
  _prisma: PrismaService,
  _actorPmId: number,
  _listingOwnerPmId: number,
): Promise<boolean> {
  return false;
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

  // Approving a sub-agent automatically verifies them.
  // They can manage their own settlement accounts, templates, and personal listings,
  // OR opt to publish directly under their Principal (`publishUnderPrincipal: true`).
  if (hasApprovedParent) {
    const principalPmId: number = profile.parentProfile.pmId;
    const principalAccount = await (prisma as any).upward_settlement_account.findFirst({
      where: { pmId: principalPmId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    return {
      pmId,
      source,
      isVerifiedPrincipal: true,
      isSupervisedSubAgent: false,
      isApprovedSubAgent: true,
      canPublishIndependently: true,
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
