import {
  Inject,
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_LISTING_TRACKER_REPOSITORY,
  IAllianceListingRepository,
  IAllianceProfileRepository,
  IAllianceListingTrackerRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

@Injectable()
export class UntrackAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_LISTING_TRACKER_REPOSITORY)
    private readonly trackerRepo: IAllianceListingTrackerRepository,
  ) {}

  async execute(listingUuid: string, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // 1. Ensure requesting PM has an Alliance profile
    await this.profileRepo.ensureProfile(pmId);

    // 2. Fetch the listing
    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }

    // 3. Untrack (idempotent)
    await this.trackerRepo.untrack(listing.id, pmId);

    return {
      success: true,
      isTracked: false,
    };
  }
}
