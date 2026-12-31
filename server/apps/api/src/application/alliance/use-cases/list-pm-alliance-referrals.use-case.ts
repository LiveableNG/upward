import {
  Inject,
  Injectable,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceProfileRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ListAllianceReferralsQueryDto } from '../dtos/alliance-referral.dto';
import { attachReferralShareUrl } from '../utils/alliance-url.util';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';

function maskEmailAddress(email?: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskPhoneNumber(phone?: string | null): string | null {
  if (!phone) return null;
  const clean = phone.trim();
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

@Injectable()
export class ListPmAllianceReferralsUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(query: ListAllianceReferralsQueryDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // Ensure requesting PM has an Alliance profile
    await this.profileRepo.ensureProfile(pmId);

    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const skip = (page - 1) * limit;

    const { items, total } = await this.referralRepo.findPmReferrals(pmId, {
      role: query.role,
      stage: query.stage,
      status: query.status,
      listingUuid: query.listingUuid,
      search: query.search,
      skip,
      take: limit,
    });

    // Anti-circumvention: when a Principal views leads referred by an EXTERNAL co-broker,
    // mask the client's direct email/phone until an offer has been sent or the deal is converted.
    // Also batch-resolve referral source/owner attribution (Owner, Admin, Team Member, Sub-Agent,
    // External Co-Broker, or Direct Inquiry) so multi-actor teams can see who owns each lead.
    let unlockedReferralIds = new Set<number>();
    const latestOfferByReferralId = new Map<
      number,
      {
        uuid: string;
        status: string;
        totalPackageAmount: number;
        checkInDate: Date | null;
        checkOutDate: Date | null;
        nightsCount: number | null;
        guestsCount: number | null;
        isDepositOnly: boolean;
      }
    >();
    const teamCache = new Map<number, number[]>();
    const profileByPmId = new Map<
      number,
      { displayName: string | null; companyName: string | null; email: string | null }
    >();
    const creatorLogByReferralUuid = new Map<string, number | null>();
    const employeeById = new Map<
      number,
      { name: string; email: string | null; accessLevel: string | null }
    >();

    if (this.prisma && items.length > 0) {
      const referralIds = items.map((i) => i.id);
      const referralUuids = items.map((i) => i.uuid).filter(Boolean);
      const distinctPmIds = Array.from(
        new Set<number>([pmId, ...items.map((i) => i.referringPmId).filter(Boolean)]),
      );

      const [allOffers, profiles, creationLogs] = await Promise.all([
        (this.prisma as any).upward_alliance_offer.findMany({
          where: {
            referralId: { in: referralIds },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            referralId: true,
            uuid: true,
            status: true,
            totalPackageAmount: true,
            checkInDate: true,
            checkOutDate: true,
            nightsCount: true,
            guestsCount: true,
            isDepositOnly: true,
          },
        }),
        (this.prisma as any).upward_alliance_pm_profile.findMany({
          where: { pmId: { in: distinctPmIds } },
          select: { pmId: true, displayName: true, companyName: true, email: true },
        }),
        referralUuids.length > 0
          ? (this.prisma as any).upward_pm_activity_log.findMany({
              where: {
                action: 'CREATE_ALLIANCE_REFERRAL',
                entityType: 'ALLIANCE_REFERRAL',
                entityId: { in: referralUuids },
              },
              orderBy: { createdAt: 'asc' },
              select: { entityId: true, employeeId: true },
            })
          : Promise.resolve([]),
      ]);

      for (const o of allOffers) {
        if (['SENT', 'SIGNED', 'PAID'].includes(o.status)) {
          unlockedReferralIds.add(o.referralId);
        }
        if (!latestOfferByReferralId.has(o.referralId)) {
          latestOfferByReferralId.set(o.referralId, {
            uuid: o.uuid,
            status: o.status,
            totalPackageAmount: Number(o.totalPackageAmount || 0),
            checkInDate: o.checkInDate ?? null,
            checkOutDate: o.checkOutDate ?? null,
            nightsCount: o.nightsCount ?? null,
            guestsCount: o.guestsCount ?? null,
            isDepositOnly: Boolean(o.isDepositOnly),
          });
        }
      }
      for (const p of profiles) {
        profileByPmId.set(p.pmId, {
          displayName: p.displayName || null,
          companyName: p.companyName || null,
          email: p.email || null,
        });
      }

      const employeeIds: number[] = [];
      for (const log of creationLogs) {
        if (log.entityId && !creatorLogByReferralUuid.has(log.entityId)) {
          creatorLogByReferralUuid.set(log.entityId, log.employeeId ?? null);
          if (typeof log.employeeId === 'number') {
            employeeIds.push(log.employeeId);
          }
        }
      }

      if (employeeIds.length > 0) {
        const employees = await (this.prisma as any).upward_pm_employee.findMany({
          where: { id: { in: Array.from(new Set(employeeIds)) } },
          select: { id: true, firstName: true, lastName: true, email: true, accessLevel: true },
        });
        for (const emp of employees) {
          const fullName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
          employeeById.set(emp.id, {
            name: fullName || emp.email || 'Team Member',
            email: emp.email || null,
            accessLevel: emp.accessLevel || null,
          });
        }
      }
    }

    const sanitizedItems = await Promise.all(
      items.map(async (item) => {
        const withUrl = attachReferralShareUrl(item);
        const isViewerReferrer = item.referringPmId === pmId;

        // Check if referringPmId is a supervised sub-agent under the viewer's agency
        let isSameAgency = false;
        if (!isViewerReferrer && this.prisma && item.referringPmId) {
          let teamIds: number[] = teamCache.get(item.referringPmId) ?? [];
          if (!teamCache.has(item.referringPmId)) {
            teamIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, item.referringPmId);
            teamCache.set(item.referringPmId, teamIds);
          }
          isSameAgency = teamIds.includes(pmId);
        }

        // Resolve referral source attribution (who brought / owns this lead + their role)
        const refProfile = profileByPmId.get(item.referringPmId);
        const refDisplayName =
          refProfile?.displayName || refProfile?.companyName || refProfile?.email || 'Partner Agent';

        let referralSource: {
          name: string;
          companyName: string | null;
          role: 'OWNER' | 'ADMIN' | 'TEAM_MEMBER' | 'SUB_AGENT' | 'EXTERNAL_AGENT' | 'DIRECT_INQUIRY';
          roleLabel: string;
        };

        if (!isViewerReferrer) {
          if (isSameAgency) {
            referralSource = {
              name: refDisplayName,
              companyName: refProfile?.companyName || null,
              role: 'SUB_AGENT',
              roleLabel: 'Sub-Agent',
            };
          } else {
            referralSource = {
              name: refDisplayName,
              companyName: refProfile?.companyName || null,
              role: 'EXTERNAL_AGENT',
              roleLabel: 'External Co-Broker',
            };
          }
        } else {
          const hasLog = creatorLogByReferralUuid.has(item.uuid);
          const empId = creatorLogByReferralUuid.get(item.uuid) ?? null;
          if (empId && employeeById.has(empId)) {
            const emp = employeeById.get(empId)!;
            const isAdmin = emp.accessLevel === 'ALL';
            referralSource = {
              name: emp.name,
              companyName: refProfile?.companyName || null,
              role: isAdmin ? 'ADMIN' : 'TEAM_MEMBER',
              roleLabel: isAdmin ? 'Admin' : 'Team Member',
            };
          } else if (hasLog) {
            referralSource = {
              name: refDisplayName,
              companyName: refProfile?.companyName || null,
              role: 'OWNER',
              roleLabel: 'Owner',
            };
          } else if (
            (item.notes && /inquir|interest/i.test(item.notes)) ||
            ((item as any).listing?.pmId === pmId && !hasLog)
          ) {
            referralSource = {
              name: 'Direct from Tenant',
              companyName: null,
              role: 'DIRECT_INQUIRY',
              roleLabel: 'Direct Inquiry',
            };
          } else {
            referralSource = {
              name: refDisplayName,
              companyName: refProfile?.companyName || null,
              role: 'OWNER',
              roleLabel: 'Owner',
            };
          }
        }

        const enriched = {
          ...withUrl,
          referralSource,
          isListingOwner: (item as any).listing?.pmId === pmId,
          latestOffer: latestOfferByReferralId.get(item.id) ?? null,
        };

        if (
          isViewerReferrer ||
          isSameAgency ||
          item.stage === 'CONVERTED' ||
          unlockedReferralIds.has(item.id)
        ) {
          return enriched;
        }

        return {
          ...enriched,
          clientEmail: maskEmailAddress(withUrl.clientEmail),
          clientPhone: maskPhoneNumber(withUrl.clientPhone),
          matchedUser: withUrl.matchedUser
            ? {
                ...withUrl.matchedUser,
                email: maskEmailAddress(withUrl.matchedUser.email) ?? '***',
                phone: maskPhoneNumber(withUrl.matchedUser.phone),
              }
            : null,
        };
      }),
    );

    const allowedPropertyIds = await resolveEmployeeAllowedPropertyIds(this.prisma, actor);
    const allowedPropSet = allowedPropertyIds !== null ? new Set(allowedPropertyIds) : null;

    const scopedItems =
      allowedPropSet !== null
        ? sanitizedItems.filter((item: any) => {
            // Always allow referrals to external partner listings (Discover co-brokering)
            if (item.listing?.pmId && item.listing.pmId !== pmId) return true;
            const propId = item.listing?.targetPropertyId ?? null;
            return propId !== null && allowedPropSet.has(propId);
          })
        : sanitizedItems;

    return {
      items: scopedItems,
      meta: {
        page,
        limit,
        total: allowedPropSet !== null ? scopedItems.length : total,
        totalPages: Math.ceil((allowedPropSet !== null ? scopedItems.length : total) / limit) || 1,
      },
    };
  }
}
