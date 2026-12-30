import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_PM_QUALIFICATION_REPOSITORY,
  IAllianceProfileRepository,
  IAlliancePmQualificationRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import {
  PROPERTY_MANAGER_REPOSITORY,
  PropertyManagerRepository,
} from '../../../domains/pm/property-manager.repository';
import {
  SETTLEMENT_ACCOUNT_REPOSITORY,
  ISettlementAccountRepository,
} from '../../../domains/pm/ISettlementAccountRepository';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';

@Injectable()
export class GetPmAllianceProfileUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_PM_QUALIFICATION_REPOSITORY)
    private readonly pmQualRepo: IAlliancePmQualificationRepository,
    @Inject(PROPERTY_MANAGER_REPOSITORY)
    private readonly pmRepo: PropertyManagerRepository,
    @Inject(SETTLEMENT_ACCOUNT_REPOSITORY)
    private readonly settlementAccountRepo: ISettlementAccountRepository,
    private readonly prisma: PrismaService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(pmIdentifier: number | string) {
    let pmId: number;
    let pmUuid: string;

    if (typeof pmIdentifier === 'number') {
      pmId = pmIdentifier;
      const pm = await this.prisma.upward_property_manager.findUnique({
        where: { id: pmId },
        select: { uuid: true },
      });
      if (!pm) {
        throw new NotFoundException('Property manager not found');
      }
      pmUuid = pm.uuid;
    } else {
      pmUuid = pmIdentifier;
      const pm = await this.prisma.upward_property_manager.findUnique({
        where: { uuid: pmUuid },
        select: { id: true },
      });
      if (!pm) {
        throw new NotFoundException('Property manager not found');
      }
      pmId = pm.id;
    }

    const [profile, qualifications, subscription, pmDomain, settlementAccounts, pmMeta] =
      await Promise.all([
        this.profileRepo.ensureProfile(pmId),
        this.pmQualRepo.findByPmId(pmId),
        this.prisma.upward_subscription.findUnique({
          where: { pmId },
          select: { tier: true },
        }),
        this.pmRepo.findById(pmId),
        this.settlementAccountRepo.findByPmId(pmId),
        this.prisma.upward_property_manager.findUnique({
          where: { id: pmId },
          select: { pmType: true, passwordHash: true },
        }),
      ]);

    let parentProfile: {
      id: number;
      uuid: string;
      displayName: string | null;
      companyName: string | null;
    } | null = null;

    if (profile.parentProfileId) {
      const parent = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { id: profile.parentProfileId },
        select: {
          id: true,
          uuid: true,
          displayName: true,
          companyName: true,
        },
      });
      if (parent) {
        parentProfile = {
          id: parent.id,
          uuid: parent.uuid,
          displayName: parent.displayName ?? null,
          companyName: parent.companyName ?? null,
        };
      }
    }

    const primarySettlement =
      settlementAccounts.find((a) => a.isPrimary) ?? settlementAccounts[0] ?? null;

    const payoutAccount = primarySettlement
      ? {
          bankName: primarySettlement.bankName,
          bankCode: primarySettlement.bankCode ?? null,
          accountNumber: primarySettlement.accountNumber,
          accountName: primarySettlement.accountName,
          managedBy: 'UPWARD_PM_SETTLEMENT' as const,
        }
      : pmDomain?.bankName && pmDomain?.accountNumber
        ? {
            bankName: pmDomain.bankName,
            bankCode: pmDomain.bankCode ?? null,
            accountNumber: pmDomain.accountNumber,
            accountName: pmDomain.accountName ?? '',
            managedBy:
              (profile.source || 'UPWARD_PM') === 'UPWARD_PM'
                ? ('UPWARD_PM_SETTLEMENT' as const)
                : ('ALLIANCE_DIRECT' as const),
          }
        : null;

    const mappedSettlementAccounts = settlementAccounts.map((acc) => ({
      uuid: acc.uuid,
      bankName: acc.bankName,
      bankCode: acc.bankCode ?? null,
      accountNumber: acc.accountNumber,
      accountName: acc.accountName,
      title: acc.title ?? null,
      isPrimary: acc.isPrimary,
      assignedPropertiesCount: acc.pmProperties?.length ?? 0,
    }));

    const pmFullName = pmDomain
      ? `${pmDomain.firstName || ''} ${pmDomain.lastName || ''}`.trim() || null
      : null;
    const resolvedCompanyName = profile.companyName || pmDomain?.businessName || null;
    const resolvedDisplayName = profile.displayName || pmFullName || resolvedCompanyName || null;
    const resolvedEmail = profile.email || pmDomain?.email || null;
    const resolvedPhone = profile.phone || pmDomain?.phone || null;

    let resolvedAvatarUrl: string | null = profile.avatarUrl || pmDomain?.profilePic || null;
    if (resolvedAvatarUrl && this.s3Service) {
      let s3Key: string | null = null;
      if (resolvedAvatarUrl.includes('amazonaws.com/')) {
        s3Key = resolvedAvatarUrl.split('amazonaws.com/')[1]?.split('?')[0] || null;
      } else if (
        !resolvedAvatarUrl.startsWith('http://') &&
        !resolvedAvatarUrl.startsWith('https://') &&
        !resolvedAvatarUrl.startsWith('data:') &&
        !resolvedAvatarUrl.startsWith('/')
      ) {
        s3Key = resolvedAvatarUrl;
      }
      if (s3Key) {
        try {
          resolvedAvatarUrl = await this.s3Service.getDownloadUrl(s3Key);
        } catch {
          // keep raw URL fallback
        }
      }
    }

    let signedVerificationDocUrl: string | null = profile.verificationDocUrl ?? null;
    if (
      signedVerificationDocUrl &&
      this.s3Service &&
      signedVerificationDocUrl.includes('amazonaws.com/')
    ) {
      const key = signedVerificationDocUrl.split('amazonaws.com/')[1];
      if (key) {
        try {
          signedVerificationDocUrl = await this.s3Service.getDownloadUrl(key);
        } catch {
          // keep raw URL fallback
        }
      }
    }

    const resolvedSource = profile.source || 'UPWARD_PM';
    const isApprovedHostPm =
      (resolvedSource === 'UPWARD_PM' || resolvedSource === 'GOOD_TENANTS') &&
      Boolean(profile.isEnabled);
    const isVerifiedAgent =
      profile.verificationStatus === 'VERIFIED' && Boolean(profile.isEnabled);
    const isApprovedSubAgent = Boolean(
      profile.parentProfileId &&
        profile.subAgentStatus === 'APPROVED' &&
        profile.isEnabled,
    );
    const canPublishListings = isApprovedHostPm || isVerifiedAgent || isApprovedSubAgent;
    const rawSelectedMode = profile.selectedWorkspaceMode;
    const selectedWorkspaceMode: 'LITE' | 'FULL' | null =
      rawSelectedMode === 'LITE' || rawSelectedMode === 'FULL' ? rawSelectedMode : null;
    const workspaceMode: 'LITE' | 'FULL' = selectedWorkspaceMode ?? (canPublishListings ? 'FULL' : 'LITE');

    const isGoodTenants =
      resolvedSource === 'GOOD_TENANTS' || pmMeta?.pmType === 'ALLIANCE_FEDERATED_GT';
    const hasExistingUpwardPmAccount = Boolean(
      pmMeta &&
        !isGoodTenants &&
        pmMeta.pmType !== 'ALLIANCE_DIRECT_AGENT' &&
        pmMeta.passwordHash !== 'ALLIANCE_DIRECT_OTP' &&
        pmMeta.passwordHash !== 'FEDERATED_GT_SSO',
    );
    const needsUpwardPmPassword =
      resolvedSource === 'ALLIANCE_DIRECT' && !isGoodTenants && !hasExistingUpwardPmAccount;

    return {
      id: profile.id,
      uuid: profile.uuid,
      pmId: profile.pmId,
      pmUuid,
      source: resolvedSource,
      hasExistingUpwardPmAccount,
      needsUpwardPmPassword,
      externalPmId: profile.externalPmId ?? null,
      displayName: resolvedDisplayName,
      email: resolvedEmail,
      phone: resolvedPhone,
      companyName: resolvedCompanyName,
      avatarUrl: resolvedAvatarUrl,
      verificationStatus: profile.verificationStatus ?? 'UNVERIFIED',
      verificationMethod: profile.verificationMethod ?? null,
      verifiedAt: profile.verifiedAt ?? null,
      niesvNumber: profile.niesvNumber ?? null,
      verificationDocUrl: profile.verificationDocUrl ?? null,
      signedVerificationDocUrl,
      companyId: profile.companyId ?? null,
      companyMembershipStatus: profile.companyMembershipStatus ?? null,
      parentProfileId: profile.parentProfileId ?? null,
      parentProfile,
      subAgentStatus: profile.subAgentStatus ?? null,
      principalSlug: profile.principalSlug ?? null,
      subscriptionTier: subscription?.tier ?? null,
      payoutAccount,
      settlementAccounts: mappedSettlementAccounts,
      isEnabled: profile.isEnabled,
      canPublishListings,
      workspaceMode,
      selectedWorkspaceMode,
      workspaceModeSelectedAt: profile.workspaceModeSelectedAt ?? null,
      hasSelectedWorkspaceMode: Boolean(selectedWorkspaceMode),
      enabledAt: profile.enabledAt,
      disabledAt: profile.disabledAt,
      pmTitle: profile.pmTitle,
      bio: profile.bio,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      qualifications: qualifications
        .filter((q) => q.qualification?.isActive)
        .map((q) => ({
          id: q.qualification!.id,
          uuid: q.qualification!.uuid,
          slug: q.qualification!.slug,
          name: q.qualification!.name,
          description: q.qualification!.description,
          assignedAt: q.assignedAt,
        })),
    };
  }
}
