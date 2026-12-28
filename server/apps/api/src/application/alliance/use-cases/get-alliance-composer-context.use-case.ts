import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';

@Injectable()
export class GetAllianceComposerContextUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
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

    if (!profile) {
      throw new ForbiddenException('Upward Alliance profile not found for this account');
    }

    const source = (profile.source || 'UPWARD_PM') as
      | 'UPWARD_PM'
      | 'GOOD_TENANTS'
      | 'ALLIANCE_DIRECT';
    const verificationStatus = profile.verificationStatus || 'UNVERIFIED';
    const hasApprovedParent = Boolean(
      profile.parentProfileId &&
        profile.subAgentStatus === 'APPROVED' &&
        profile.parentProfile?.pmId,
    );
    const isSupervisedSubAgent = hasApprovedParent && verificationStatus !== 'VERIFIED';
    const isApprovedHostPm =
      (source === 'UPWARD_PM' || source === 'GOOD_TENANTS') && Boolean(profile.isEnabled);
    const isVerifiedPrincipal =
      !isSupervisedSubAgent &&
      Boolean(profile.isEnabled) &&
      (isApprovedHostPm || verificationStatus === 'VERIFIED');
    const canPublish = Boolean(profile.isEnabled) && (isVerifiedPrincipal || isSupervisedSubAgent);

    const effectiveInventoryPmId = isSupervisedSubAgent
      ? (profile.parentProfile.pmId as number)
      : pmId;
    const effectiveInventorySource = isSupervisedSubAgent
      ? ((profile.parentProfile.source || 'UPWARD_PM') as
          | 'UPWARD_PM'
          | 'GOOD_TENANTS'
          | 'ALLIANCE_DIRECT')
      : source;
    const canLinkInventory = canPublish && effectiveInventorySource === 'UPWARD_PM';

    const policy = {
      source,
      verificationStatus,
      isVerifiedPrincipal,
      isSupervisedSubAgent,
      canPublish,
      canLinkInventory,
      isEmployee: Boolean(actor.isEmployee),
      accessLevel: actor.accessLevel || 'ALL',
      principalDisplayName: isSupervisedSubAgent
        ? profile.parentProfile?.companyName || profile.parentProfile?.displayName || 'Your Principal'
        : null,
    };

    // Unverified independent agents cannot publish or view inventory/payout accounts
    if (!canPublish) {
      return {
        policy,
        settlementAccounts: [],
        splitProfiles: [],
        properties: [],
        documentTemplates: [],
      };
    }

    const [rawAccounts, documentTemplates] = await Promise.all([
      (this.prisma as any).upward_settlement_account.findMany({
        where: { pmId: effectiveInventoryPmId },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        include: {
          manualAccount: {
            select: {
              bankName: true,
              bankCode: true,
              accountNumber: true,
              accountName: true,
            },
          },
        },
      }),
      (this.prisma as any).upward_pm_document_template
        .findMany({
          where: { pmId: effectiveInventoryPmId },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, uuid: true, name: true, type: true },
        })
        .catch(() => []),
    ]);

    const settlementAccounts = rawAccounts.map((acc: any) => ({
      id: acc.id,
      uuid: acc.uuid,
      title: acc.title || acc.manualAccount?.bankName || 'Settlement Account',
      origin: acc.origin || 'UPWARD_PM',
      isPrimary: Boolean(acc.isPrimary),
      bankName: acc.manualAccount?.bankName || '',
      bankCode: acc.manualAccount?.bankCode || null,
      accountNumber: acc.manualAccount?.accountNumber || '',
      accountName: acc.manualAccount?.accountName || '',
    }));

    if (effectiveInventorySource !== 'UPWARD_PM') {
      return {
        policy,
        settlementAccounts,
        splitProfiles: [],
        properties: [],
        documentTemplates,
      };
    }

    const allowedPropertyIds = await resolveEmployeeAllowedPropertyIds(this.prisma, actor);

    // Upward PM (or sub-agent under an Upward PM Principal): load split profiles + canonical properties + vacant unlisted units
    const [rawSplits, rawProperties] = await Promise.all([
      (this.prisma as any).upward_pm_split_profile.findMany({
        where: { pmId: effectiveInventoryPmId },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        include: {
          items: {
            include: {
              manualAccount: {
                select: { bankName: true, accountName: true, accountNumber: true },
              },
            },
          },
        },
      }),
      (this.prisma as any).upward_pm_property.findMany({
        where: {
          pmId: effectiveInventoryPmId,
          ...(allowedPropertyIds !== null ? { id: { in: allowedPropertyIds } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          uuid: true,
          name: true,
          address: true,
          area: true,
          state: true,
          country: true,
          propertyType: true,
          settlementAccountId: true,
          splitProfileId: true,
          units: {
            where: {
              status: { in: ['VACANT', 'AVAILABLE'] },
            },
            orderBy: { unitName: 'asc' },
            select: {
              id: true,
              uuid: true,
              unitName: true,
              unitType: true,
              rentAmount: true,
              status: true,
              allianceListings: {
                where: { status: { in: ['PUBLISHED', 'DRAFT'] } },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      }),
    ]);

    const splitProfiles = rawSplits.map((sp: any) => ({
      id: sp.id,
      uuid: sp.uuid,
      name: sp.name,
      isDefault: Boolean(sp.isDefault),
      items: (sp.items || []).map((it: any) => ({
        lineItemName: it.lineItemName || 'Rent',
        percentage: it.percentage,
        accountName: it.manualAccount?.accountName || '',
        bankName: it.manualAccount?.bankName || '',
      })),
    }));

    const properties = rawProperties.map((p: any) => ({
      id: p.id,
      uuid: p.uuid,
      name: p.name,
      address: p.address || '',
      area: p.area || '',
      state: p.state || 'Lagos',
      country: p.country || 'Nigeria',
      propertyType: p.propertyType || 'Apartment',
      settlementAccountId: p.settlementAccountId ?? null,
      splitProfileId: p.splitProfileId ?? null,
      vacantUnits: (p.units || [])
        .filter((u: any) => !u.allianceListings || u.allianceListings.length === 0)
        .map((u: any) => ({
          id: u.id,
          uuid: u.uuid,
          unitName: u.unitName,
          unitType: u.unitType || p.propertyType || 'Apartment',
          rentAmount: u.rentAmount || 0,
          bedrooms: 2,
          bathrooms: 2,
          settlementAccountId: p.settlementAccountId ?? null,
          splitProfileId: p.splitProfileId ?? null,
        })),
    }));

    return {
      policy,
      settlementAccounts,
      splitProfiles,
      properties,
      documentTemplates,
    };
  }
}
