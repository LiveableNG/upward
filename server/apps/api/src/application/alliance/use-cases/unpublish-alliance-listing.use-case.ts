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

@Injectable()
export class UnpublishAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    private readonly activityLog: ActivityLogService,
    @Optional()
    private readonly prisma?: PrismaService,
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

    if (listing.status === 'UNPUBLISHED') {
      return listing; // Idempotent
    }

    if (listing.status !== 'PUBLISHED') {
      throw new BadRequestException(`Cannot unpublish a listing with status "${listing.status}"`);
    }

    const updated = await this.listingRepo.update(listing.id, {
      status: 'UNPUBLISHED',
      unpublishedAt: new Date(),
    });

    await this.activityLog.log({
      pmId: actor.ownerPmId,
      employeeId: actor.isEmployee ? actor.employeeId : undefined,
      ownerPmId: actor.ownerPmId,
      action: 'UNPUBLISH_ALLIANCE_LISTING',
      entityType: 'ALLIANCE_LISTING',
      entityId: listing.uuid,
      description: `Unpublished Alliance listing "${updated.title}"`,
      metadata: { previousStatus: listing.status },
    });

    return updated;
  }
}
