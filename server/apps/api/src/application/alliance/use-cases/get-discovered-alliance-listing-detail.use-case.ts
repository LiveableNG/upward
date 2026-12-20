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

  async execute(listingUuid: string, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // Verify requesting actor's PM has Alliance access enabled
    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    // Check if viewer is an approved sub-agent under a Principal so they can also view
    // their Principal's PRIVATE listings and see their dedicated sub-agent fee breakdown.
    let principalPmId: number | undefined;
    if (this.prisma) {
      const viewerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId },
        select: {
          parentProfileId: true,
          subAgentStatus: true,
          parentProfile: { select: { pmId: true } },
        },
      });
      if (
        viewerProfile?.parentProfileId &&
        viewerProfile?.subAgentStatus === 'APPROVED' &&
        viewerProfile?.parentProfile?.pmId
      ) {
        principalPmId = viewerProfile.parentProfile.pmId;
      }
    }

    const listing = await this.listingRepo.findDiscoverableByUuid(
      listingUuid,
      pmId,
      principalPmId,
    );
    if (!listing) {
      throw new NotFoundException('Alliance listing not found or is no longer discoverable');
    }

    const isPrincipalListing = Boolean(principalPmId && listing.pmId === principalPmId);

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
      viewerRoleForListing: isPrincipalListing ? ('SUB_AGENT' as const) : ('EXTERNAL_AGENT' as const),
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
