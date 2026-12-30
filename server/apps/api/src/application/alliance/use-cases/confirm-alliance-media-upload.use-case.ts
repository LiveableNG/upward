import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_LISTING_MEDIA_REPOSITORY,
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceListingRepository,
  IAllianceListingMediaRepository,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';
import {
  ConfirmMediaUploadDto,
  ALLOWED_ALLIANCE_MEDIA_MIME_TYPES,
  MAX_ALLIANCE_MEDIA_SIZE_BYTES,
  MAX_ALLIANCE_MEDIA_PER_LISTING,
} from '../dtos/alliance-listing-media.dto';

@Injectable()
export class ConfirmAllianceMediaUploadUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_LISTING_MEDIA_REPOSITORY)
    private readonly mediaRepo: IAllianceListingMediaRepository,
    private readonly activityLog: ActivityLogService,
    private readonly s3Service: S3Service,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(listingUuid: string, dto: ConfirmMediaUploadDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this Property Manager');
    }

    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }

    const isOwner = listing.pmId === pmId;
    const isPrincipalModerator =
      !isOwner &&
      this.prisma &&
      (await isPrincipalOfListingOwner(this.prisma, pmId, listing.pmId));
    if (!isOwner && !isPrincipalModerator) {
      throw new ForbiddenException('You do not have permission to manage media for this listing');
    }

    if (isOwner) {
      await assertEmployeeListingAccess(this.prisma, actor, listing);
    }

    if (listing.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot add media to an archived listing');
    }

    // Verify storageKey belongs to this listing namespace OR to an existing asset/media owned by this PM
    const expectedPrefix = `alliance/listings/${listing.uuid}/`;
    const isDirectListingKey = dto.storageKey.startsWith(expectedPrefix);
    if (!isDirectListingKey) {
      if (!this.prisma) {
        throw new BadRequestException('Invalid storage key for this listing');
      }
      const [ownedLibraryAsset, ownedListingMedia] = await Promise.all([
        (this.prisma as any).upward_alliance_media_asset?.findFirst
          ? (this.prisma as any).upward_alliance_media_asset.findFirst({
              where: { storageKey: dto.storageKey, pmId: { in: [pmId, listing.pmId] } },
              select: { id: true },
            })
          : Promise.resolve(null),
        (this.prisma as any).upward_alliance_listing_media.findFirst({
          where: {
            storageKey: dto.storageKey,
            listing: { pmId: { in: [pmId, listing.pmId] } },
          },
          select: { id: true },
        }),
      ]);
      if (!ownedLibraryAsset && !ownedListingMedia) {
        throw new BadRequestException('Invalid storage key for this listing');
      }
    }

    // Prevent duplicate attachment of the exact same storageKey to this listing
    if (this.prisma) {
      const duplicate = await (this.prisma as any).upward_alliance_listing_media.findFirst({
        where: { listingId: listing.id, storageKey: dto.storageKey },
      });
      if (duplicate) {
        return {
          ...duplicate,
          publicUrl: await this.s3Service.getDownloadUrl(duplicate.storageKey || duplicate.publicUrl),
        };
      }
    }

    if (!ALLOWED_ALLIANCE_MEDIA_MIME_TYPES.includes(dto.mimeType as any)) {
      throw new BadRequestException(
        `Invalid MIME type. Allowed types: ${ALLOWED_ALLIANCE_MEDIA_MIME_TYPES.join(', ')}`,
      );
    }

    if (dto.fileSize > MAX_ALLIANCE_MEDIA_SIZE_BYTES) {
      throw new BadRequestException('File size exceeds allowed limit');
    }

    const currentMediaCount = await this.mediaRepo.countByListingId(listing.id);
    if (currentMediaCount >= MAX_ALLIANCE_MEDIA_PER_LISTING) {
      throw new BadRequestException(
        `Listing already has maximum allowed images (${MAX_ALLIANCE_MEDIA_PER_LISTING})`,
      );
    }

    const createdMedia = await this.mediaRepo.create({
      listingId: listing.id,
      storageKey: dto.storageKey,
      publicUrl: dto.publicUrl,
      mimeType: dto.mimeType,
      fileSize: dto.fileSize,
      sortOrder: currentMediaCount,
    });

    await this.activityLog.log({
      pmId: actor.ownerPmId,
      ownerPmId: pmId,
      employeeId: actor.isEmployee ? actor.employeeId : undefined,
      action: 'ALLIANCE_LISTING_MEDIA_UPLOADED',
      entityType: 'ALLIANCE_LISTING_MEDIA',
      entityId: createdMedia.uuid,
      description: `Uploaded media image for Alliance listing "${listing.title}"`,
      metadata: {
        listingId: listing.id,
        listingUuid: listing.uuid,
        mediaId: createdMedia.id,
        mediaUuid: createdMedia.uuid,
        storageKey: createdMedia.storageKey,
        sortOrder: createdMedia.sortOrder,
      },
    });

    return {
      ...createdMedia,
      publicUrl: await this.s3Service.getDownloadUrl(createdMedia.storageKey || createdMedia.publicUrl),
    };
  }
}
