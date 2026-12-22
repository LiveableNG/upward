import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  IAllianceListingRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class ArchiveAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    private readonly activityLog: ActivityLogService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(listingUuid: string, actor: PmActorContext) {
    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }
    const isOwner = listing.pmId === actor.ownerPmId;
    const isPrincipalModerator =
      !isOwner &&
      this.prisma &&
      (await isPrincipalOfListingOwner(this.prisma, actor.ownerPmId, listing.pmId));
    if (!isOwner && !isPrincipalModerator) {
      throw new NotFoundException('Alliance listing not found');
    }

    if (isOwner) {
      await assertEmployeeListingAccess(this.prisma, actor, listing);
    }

    if (listing.status === 'ARCHIVED') {
      return listing; // Idempotent
    }

    const updated = await this.listingRepo.update(listing.id, {
      status: 'ARCHIVED',
      archivedAt: new Date(),
    });

    await this.activityLog.log({
      pmId: actor.ownerPmId,
      employeeId: actor.isEmployee ? actor.employeeId : undefined,
      ownerPmId: actor.ownerPmId,
      action: 'ARCHIVE_ALLIANCE_LISTING',
      entityType: 'ALLIANCE_LISTING',
      entityId: listing.uuid,
      description: `Archived Alliance listing "${updated.title}"`,
      metadata: { previousStatus: listing.status },
    });

    if (this.allianceNotifications) {
      await this.allianceNotifications.notifyListingTrackersArchived(
        listing.id,
        updated.title,
        'ARCHIVED',
      );
    }

    return updated;
  }
}
