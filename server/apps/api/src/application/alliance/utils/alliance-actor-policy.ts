import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

export interface ResolvedAlliancePublishPolicy {
  pmId: number;
  source: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  isVerifiedPrincipal: boolean;
  isSupervisedSubAgent: boolean;
  principalPmId: number | null;
  principalDisplayName: string | null;
  /** When set (supervised sub-agent), rent settlement is strictly locked to this account */
  lockedSettlementAccountId: number | null;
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

  const isSupervisedSubAgent = Boolean(
    profile.parentProfileId &&
      profile.subAgentStatus === 'APPROVED' &&
      profile.parentProfile?.pmId,
  );

  // A supervised sub-agent ALWAYS operates under their Principal's rent settlement rules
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
      principalPmId,
      principalDisplayName:
        profile.parentProfile.companyName || profile.parentProfile.displayName || null,
      lockedSettlementAccountId: principalAccount?.id ?? null,
    };
  }

  const isApprovedHostPm = source === 'UPWARD_PM' || source === 'GOOD_TENANTS';
  const isVerifiedIndependent = profile.verificationStatus === 'VERIFIED';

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
    principalPmId: null,
    principalDisplayName: null,
    lockedSettlementAccountId: null,
  };
}
