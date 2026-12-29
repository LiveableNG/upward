import { BadRequestException, ForbiddenException, Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UploadTempAllianceMediaDto } from '../dtos/alliance-bulk-listing.dto';
import { MAX_ALLIANCE_MEDIA_SIZE_BYTES } from '../dtos/alliance-listing-media.dto';

@Injectable()
export class UploadTempAllianceMediaUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly s3Service: S3Service,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async execute(dto: UploadTempAllianceMediaDto, actor: PmActorContext) {
    const profile = await this.profileRepo.findByPmId(actor.ownerPmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    const contentType = dto.contentType || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      throw new BadRequestException('Only image files are allowed for alliance listings');
    }

    const rawData = dto.base64Data || '';
    const base64Clean = rawData.includes(',') ? rawData.split(',')[1] || '' : rawData;
    const buffer = Buffer.from(base64Clean, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestException('Image data is empty');
    }

    if (buffer.length > MAX_ALLIANCE_MEDIA_SIZE_BYTES) {
      throw new BadRequestException(
        `File size exceeds maximum limit of ${MAX_ALLIANCE_MEDIA_SIZE_BYTES / (1024 * 1024)}MB`,
      );
    }

    const extParts = dto.filename?.split('.') || [];
    const ext =
      (extParts.length > 1 ? extParts.pop()?.toLowerCase() : contentType.split('/')[1] || 'jpg') ||
      'jpg';
    const mediaUuid = randomUUID();
    const storageKey = `alliance/bulk-uploads/pm-${actor.ownerPmId}/${mediaUuid}.${ext}`;

    const publicUrl = await this.s3Service.uploadBuffer(buffer, storageKey, contentType);
    const shouldSaveToLibrary = dto.saveToLibrary !== false;

    let assetUuid: string | null = null;
    if (
      shouldSaveToLibrary &&
      this.prisma &&
      (this.prisma as any).upward_alliance_media_asset?.create
    ) {
      let propertyId: number | null = null;
      if (dto.propertyUuid && (this.prisma as any).upward_pm_property?.findFirst) {
        const prop = await (this.prisma as any).upward_pm_property
          .findFirst({
            where: { uuid: dto.propertyUuid, pmId: actor.ownerPmId },
            select: { id: true },
          })
          .catch(() => null);
        propertyId = prop?.id ?? null;
      }

      const rawLabel = (dto.label || dto.filename || '').trim();
      await (this.prisma as any).upward_alliance_media_asset.create({
        data: {
          uuid: mediaUuid,
          pmId: actor.ownerPmId,
          propertyId,
          propertyUuid: dto.propertyUuid || null,
          label: rawLabel ? rawLabel.slice(0, 180) : null,
          storageKey,
          publicUrl,
          mimeType: contentType,
          fileSize: buffer.length,
          uploadedByEmployeeId: actor.isEmployee ? actor.employeeId ?? null : null,
        },
      });
      assetUuid = mediaUuid;
    }

    let previewUrl = publicUrl;
    if (typeof this.s3Service.getDownloadUrl === 'function') {
      previewUrl = await this.s3Service.getDownloadUrl(storageKey).catch(() => publicUrl);
    }

    return {
      mediaUuid,
      assetUuid,
      storageKey,
      publicUrl,
      previewUrl: previewUrl || publicUrl,
      mimeType: contentType,
      fileSize: buffer.length,
      propertyUuid: dto.propertyUuid || null,
    };
  }
}
