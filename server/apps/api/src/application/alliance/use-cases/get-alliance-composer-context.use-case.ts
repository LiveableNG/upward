import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';

@Injectable()
export class GetAllianceComposerContextUseCase {
  constructor(private readonly prisma: PrismaService) {}

  private async loadPmProperties(ownerPmId: number, allowedPropertyIds: number[] | null) {
    const rawProperties = await (this.prisma as any).upward_pm_property.findMany({
      where: {
        pmId: ownerPmId,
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
    });

    return rawProperties.map((p: any) => ({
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
  }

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
    const principalPmId: number | null = hasApprovedParent
      ? (profile.parentProfile.pmId as number)
      : null;
    const principalSource = hasApprovedParent
      ? ((profile.parentProfile.source || 'UPWARD_PM') as
          | 'UPWARD_PM'
          | 'GOOD_TENANTS'
          | 'ALLIANCE_DIRECT')
      : null;

    const isApprovedHostPm =
      (source === 'UPWARD_PM' || source === 'GOOD_TENANTS') && Boolean(profile.isEnabled);
    // Approving a sub-agent automatically verifies them.
    const isVerifiedPrincipal =
      Boolean(profile.isEnabled) &&
      (isApprovedHostPm || verificationStatus === 'VERIFIED' || hasApprovedParent);
    const canPublish = isVerifiedPrincipal;
    const canLinkInventory = canPublish && source === 'UPWARD_PM';
    const canLinkPrincipalInventory =
      canPublish && hasApprovedParent && principalSource === 'UPWARD_PM';

    const policy = {
      source,
      verificationStatus: hasApprovedParent ? 'VERIFIED' : verificationStatus,
      isVerifiedPrincipal,
      isSupervisedSubAgent: false,
      isApprovedSubAgent: hasApprovedParent,
      canPublish,
      canLinkInventory,
      canLinkPrincipalInventory,
      isEmployee: Boolean(actor.isEmployee),
      accessLevel: actor.accessLevel || 'ALL',
      principalDisplayName: hasApprovedParent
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
        principalDocumentTemplates: [],
        principalProperties: [],
      };
    }

    const [rawAccounts, documentTemplates, principalDocumentTemplates] = await Promise.all([
      (this.prisma as any).upward_settlement_account.findMany({
        where: { pmId },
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
          where: { pmId },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, uuid: true, name: true, type: true },
        })
        .catch(() => []),
      principalPmId
        ? (this.prisma as any).upward_pm_document_template
            .findMany({
              where: { pmId: principalPmId },
              orderBy: { updatedAt: 'desc' },
              select: { id: true, uuid: true, name: true, type: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const settlementAccounts = rawAccounts.map((acc: any) => ({
      id: acc.id,
      uuid: acc.uuid,
      title: acc.title || acc.manualAccount?.bankName || 'Settlement Account',
      origin: acc.origin || source,
      isPrimary: Boolean(acc.isPrimary),
      bankName: acc.manualAccount?.bankName || '',
      bankCode: acc.manualAccount?.bankCode || null,
      accountNumber: acc.manualAccount?.accountNumber || '',
      accountName: acc.manualAccount?.accountName || '',
    }));

    const allowedPropertyIds =
      source === 'UPWARD_PM' ? await resolveEmployeeAllowedPropertyIds(this.prisma, actor) : null;

    const [rawSplits, properties, principalProperties] = await Promise.all([
      source === 'UPWARD_PM'
        ? (this.prisma as any).upward_pm_split_profile.findMany({
            where: { pmId },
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
          })
        : Promise.resolve([]),
      source === 'UPWARD_PM'
        ? this.loadPmProperties(pmId, allowedPropertyIds)
        : Promise.resolve([]),
      canLinkPrincipalInventory && principalPmId
        ? this.loadPmProperties(principalPmId, null)
        : Promise.resolve([]),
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

    return {
      policy,
      settlementAccounts,
      splitProfiles,
      properties,
      documentTemplates,
      principalDocumentTemplates,
      principalProperties,
    };
  }
}
