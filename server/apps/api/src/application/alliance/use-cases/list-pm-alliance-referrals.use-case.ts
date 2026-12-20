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

    // Verify requesting PM is enabled for Alliance
    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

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
    let unlockedReferralIds = new Set<number>();
    const teamCache = new Map<number, number[]>();

    if (this.prisma && items.length > 0) {
      const referralIds = items.map((i) => i.id);
      const sentOffers = await (this.prisma as any).upward_alliance_offer.findMany({
        where: {
          referralId: { in: referralIds },
          status: { in: ['SENT', 'SIGNED', 'PAID'] },
        },
        select: { referralId: true },
      });
      unlockedReferralIds = new Set(sentOffers.map((o: any) => o.referralId));
    }

    const sanitizedItems = await Promise.all(
      items.map(async (item) => {
        const withUrl = attachReferralShareUrl(item);
        const isViewerReferrer = item.referringPmId === pmId;
        if (isViewerReferrer || item.stage === 'CONVERTED' || unlockedReferralIds.has(item.id)) {
          return withUrl;
        }

        // Check if referringPmId is a supervised sub-agent under the viewer's agency
        let isSameAgency = false;
        if (this.prisma && item.referringPmId) {
          let teamIds: number[] = teamCache.get(item.referringPmId) ?? [];
          if (!teamCache.has(item.referringPmId)) {
            teamIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, item.referringPmId);
            teamCache.set(item.referringPmId, teamIds);
          }
          isSameAgency = teamIds.includes(pmId);
        }

        if (isSameAgency) {
          return withUrl;
        }

        return {
          ...withUrl,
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

    return {
      items: sanitizedItems,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
