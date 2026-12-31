import { ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';
import {
  GoodTenantAllianceClient,
  GtAllianceBankAccount,
  resolveGtCompanyId,
} from '../../../shared/infrastructure/goodtenant/goodtenant-alliance.client';

@Injectable()
export class GetAllianceComposerContextUseCase {
  private readonly logger = new Logger(GetAllianceComposerContextUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly gtAllianceClient?: GoodTenantAllianceClient,
  ) {}

  private async loadGoodTenantsProperties(
    gtCompanyId: string | null,
    ownerPmId: number,
  ): Promise<{
    properties: any[];
    bankAccounts: GtAllianceBankAccount[];
    syncWarning: string | null;
  }> {
    if (!gtCompanyId || !this.gtAllianceClient) {
      return { properties: [], bankAccounts: [], syncWarning: null };
    }

    try {
      const [gtData, existingListings] = await Promise.all([
        this.gtAllianceClient.listCompanyProperties(gtCompanyId, {
          include: ['vacant_units', 'bank_accounts'],
          perPage: 100,
        }),
        (this.prisma as any).upward_alliance_listing
          .findMany({
            where: {
              pmId: ownerPmId,
              status: { in: ['PUBLISHED', 'DRAFT'] },
              externalUnitId: { not: null },
            },
            select: { externalUnitId: true },
          })
          .catch(() => []),
      ]);

      const alreadyListedUnitIds = new Set<string>(
        (existingListings || [])
          .map((l: any) => (l.externalUnitId ? String(l.externalUnitId).trim() : ''))
          .filter(Boolean),
      );

      const mappedProperties = (gtData.properties || []).map((p) => {
        const propIdStr = String(p.id);
        const vacantUnits = (p.vacant_units || [])
          .filter((u) => !alreadyListedUnitIds.has(String(u.id)))
          .map((u) => {
            const unitIdStr = String(u.id);
            const parsedRent = Number(u.rent_amount ?? 0);
            return {
              id: Number(u.id) || 0,
              uuid: `gt-unit-${unitIdStr}`,
              externalUnitId: unitIdStr,
              externalPropertyId: propIdStr,
              unitName: u.name || u.label || `Unit ${unitIdStr}`,
              unitType: p.purpose || 'Apartment',
              rentAmount: Number.isFinite(parsedRent) && parsedRent > 0 ? parsedRent : 0,
              bedrooms: typeof u.bedrooms === 'number' ? u.bedrooms : 2,
              bathrooms: typeof u.bathrooms === 'number' ? u.bathrooms : 2,
              description: u.description || '',
              images: Array.isArray(u.images) ? u.images.filter(Boolean) : [],
              settlementAccountId: null,
              splitProfileId: null,
            };
          });

        return {
          id: Number(p.id) || 0,
          uuid: `gt-prop-${propIdStr}`,
          externalSource: 'GOOD_TENANTS' as const,
          externalPropertyId: propIdStr,
          name: p.label || `Property #${propIdStr}`,
          address: p.address || '',
          area: p.location?.area || p.location?.sub_area || '',
          state: p.location?.state || 'Lagos',
          country: p.location?.country || 'Nigeria',
          propertyType: p.purpose || 'Apartment',
          settlementAccountId: null,
          splitProfileId: null,
          vacantUnits,
        };
      });

      return {
        properties: mappedProperties,
        bankAccounts: gtData.bank_accounts || [],
        syncWarning: null,
      };
    } catch (err: any) {
      this.logger.warn(
        `Failed loading Good Tenants properties for company=${gtCompanyId}: ${err?.message || err}`,
      );
      return {
        properties: [],
        bankAccounts: [],
        syncWarning:
          'Could not load Good Tenants properties right now. You can still publish manually.',
      };
    }
  }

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
        externalPmId: true,
        externalCompanyId: true,
        verificationStatus: true,
        parentProfileId: true,
        subAgentStatus: true,
        parentProfile: {
          select: {
            id: true,
            pmId: true,
            source: true,
            externalPmId: true,
            externalCompanyId: true,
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

    const gtCompanyId =
      source === 'GOOD_TENANTS'
        ? resolveGtCompanyId(profile.externalCompanyId, profile.externalPmId)
        : null;
    const principalGtCompanyId =
      hasApprovedParent && principalSource === 'GOOD_TENANTS'
        ? resolveGtCompanyId(
            profile.parentProfile?.externalCompanyId,
            profile.parentProfile?.externalPmId,
          )
        : null;

    const isApprovedHostPm =
      (source === 'UPWARD_PM' || source === 'GOOD_TENANTS') && Boolean(profile.isEnabled);
    // Approving a sub-agent automatically verifies them.
    const isVerifiedPrincipal =
      Boolean(profile.isEnabled) &&
      (isApprovedHostPm || verificationStatus === 'VERIFIED' || hasApprovedParent);
    const canPublish = isVerifiedPrincipal;
    const canLinkInventory =
      canPublish && (source === 'UPWARD_PM' || (source === 'GOOD_TENANTS' && Boolean(gtCompanyId)));
    const canLinkPrincipalInventory =
      canPublish &&
      hasApprovedParent &&
      (principalSource === 'UPWARD_PM' ||
        (principalSource === 'GOOD_TENANTS' && Boolean(principalGtCompanyId)));

    const policy = {
      source,
      verificationStatus: hasApprovedParent ? 'VERIFIED' : verificationStatus,
      isVerifiedPrincipal,
      isSupervisedSubAgent: false,
      isApprovedSubAgent: hasApprovedParent,
      canPublish,
      canLinkInventory,
      canLinkPrincipalInventory,
      canQuickCreateProperty: source === 'UPWARD_PM',
      gtCompanyId,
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

    const [rawSplits, pmProperties, gtOwnResult, principalPmProperties, gtPrincipalResult] =
      await Promise.all([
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
        source === 'GOOD_TENANTS' && gtCompanyId
          ? this.loadGoodTenantsProperties(gtCompanyId, pmId)
          : Promise.resolve({ properties: [], bankAccounts: [], syncWarning: null }),
        canLinkPrincipalInventory && principalSource === 'UPWARD_PM' && principalPmId
          ? this.loadPmProperties(principalPmId, null)
          : Promise.resolve([]),
        canLinkPrincipalInventory &&
        principalSource === 'GOOD_TENANTS' &&
        principalGtCompanyId &&
        principalPmId
          ? this.loadGoodTenantsProperties(principalGtCompanyId, principalPmId)
          : Promise.resolve({ properties: [], bankAccounts: [], syncWarning: null }),
      ]);

    const properties = source === 'GOOD_TENANTS' ? gtOwnResult.properties : pmProperties;
    const principalProperties =
      principalSource === 'GOOD_TENANTS' ? gtPrincipalResult.properties : principalPmProperties;
    const gtBankAccounts =
      source === 'GOOD_TENANTS' ? gtOwnResult.bankAccounts : gtPrincipalResult.bankAccounts;
    const gtSyncWarning = gtOwnResult.syncWarning || gtPrincipalResult.syncWarning || null;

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
      gtBankAccounts,
      gtSyncWarning,
    };
  }
}
