import {
  Inject,
  Injectable,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_RATING_REPOSITORY,
  IAllianceListingRepository,
  IAllianceProfileRepository,
  IAllianceRatingRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';

@Injectable()
export class GetDiscoveredAllianceListingDetailUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_RATING_REPOSITORY)
    private readonly ratingRepo: IAllianceRatingRepository,
    private readonly s3Service: S3Service,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(listingUuid: string, actor: PmActorContext, shareToken?: string) {
    const pmId = actor.ownerPmId;

    // Verify requesting actor's PM has Alliance access enabled
    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    // Check if viewer is an approved sub-agent under a Principal so they can view all
    // agency listings (both Principal's and sibling sub-agents', including PRIVATE ones).
    const agencyTeamPmIds = this.prisma
      ? await getAgencyTeamPmIdsForSubAgent(this.prisma, pmId)
      : [];

    let listing = await this.listingRepo.findDiscoverableByUuid(
      listingUuid,
      pmId,
      agencyTeamPmIds.length > 0 ? agencyTeamPmIds : undefined,
    );

    // If not publicly discoverable (e.g. PRIVATE listing) but accessed via a valid active shareToken
    // that includes this listing, allow viewing it.
    if (!listing && shareToken && this.prisma) {
      const sharedItem = await (this.prisma as any).upward_alliance_share_collection_item.findFirst({
        where: {
          listing: { uuid: listingUuid, status: 'PUBLISHED', isSourceDeleted: false },
          collection: {
            token: shareToken,
            isActive: true,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
        },
        select: { listing: { select: { uuid: true, pmId: true } } },
      });
      if (sharedItem?.listing?.pmId) {
        listing = await this.listingRepo.findDiscoverableByUuid(
          listingUuid,
          pmId,
          [sharedItem.listing.pmId],
        );
      }
    }

    if (!listing) {
      throw new NotFoundException('Alliance listing not found or is no longer discoverable');
    }

    const isAgencyTeamListing = agencyTeamPmIds.includes(listing.pmId);

    let ratingSummary = { averageScore: 0, totalRatings: 0 };
    if (listing.pmId) {
      try {
        const sum = await this.ratingRepo.getRatingSummaryForSubject('PM', listing.pmId);
        ratingSummary = { averageScore: sum.averageScore, totalRatings: sum.totalRatings };
      } catch {
        ratingSummary = { averageScore: 0, totalRatings: 0 };
      }
    }

    let media = listing.media || [];
    if (media.length > 0) {
      media = await Promise.all(
        media.map(async (m) => ({
          ...m,
          publicUrl: await this.s3Service.getDownloadUrl(m.storageKey || m.publicUrl),
        })),
      );
    }

    const sortedMedia = [...media].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const primary = sortedMedia[0] || null;
    const primaryMedia = primary
      ? {
          uuid: primary.uuid,
          publicUrl: primary.publicUrl,
          mimeType: primary.mimeType,
          sortOrder: primary.sortOrder ?? 0,
        }
      : null;

    return {
      ...listing,
      viewerRoleForListing: isAgencyTeamListing ? ('SUB_AGENT' as const) : ('EXTERNAL_AGENT' as const),
      primaryMedia,
      mediaCount: sortedMedia.length,
      media: sortedMedia,
      pm: listing.pm
        ? {
            ...listing.pm,
            ratingSummary,
          }
        : listing.pm,
      ratingSummary,
    };
  }
}
