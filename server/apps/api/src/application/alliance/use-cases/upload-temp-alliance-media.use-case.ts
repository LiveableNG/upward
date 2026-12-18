import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UploadTempAllianceMediaDto } from '../dtos/alliance-bulk-listing.dto';
import { MAX_ALLIANCE_MEDIA_SIZE_BYTES } from '../dtos/alliance-listing-media.dto';

@Injectable()
export class UploadTempAllianceMediaUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly s3Service: S3Service,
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

    return {
      mediaUuid,
      storageKey,
      publicUrl,
      mimeType: contentType,
      fileSize: buffer.length,
    };
  }
}
