import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { PresignTempAllianceMediaDto } from '../dtos/alliance-bulk-listing.dto';
import {
  ALLOWED_ALLIANCE_MEDIA_MIME_TYPES,
  MAX_ALLIANCE_MEDIA_SIZE_BYTES,
} from '../dtos/alliance-listing-media.dto';

@Injectable()
export class PresignTempAllianceMediaUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly s3Service: S3Service,
  ) {}

  async execute(dto: PresignTempAllianceMediaDto, actor: PmActorContext) {
    const profile = await this.profileRepo.findByPmId(actor.ownerPmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    if (!ALLOWED_ALLIANCE_MEDIA_MIME_TYPES.includes(dto.mimeType as any)) {
      throw new BadRequestException(
        `Invalid MIME type. Allowed types: ${ALLOWED_ALLIANCE_MEDIA_MIME_TYPES.join(', ')}`,
      );
    }

    if (dto.fileSize > MAX_ALLIANCE_MEDIA_SIZE_BYTES) {
      throw new BadRequestException(
        `File size exceeds maximum limit of ${MAX_ALLIANCE_MEDIA_SIZE_BYTES / (1024 * 1024)}MB`,
      );
    }

    const extParts = dto.filename.split('.');
    const ext = (extParts.length > 1 ? extParts.pop()?.toLowerCase() : 'jpg') || 'jpg';
    const mediaUuid = randomUUID();
    const storageKey = `alliance/bulk-uploads/pm-${actor.ownerPmId}/${mediaUuid}.${ext}`;

    const uploadUrl = await this.s3Service.getUploadUrl(storageKey, dto.mimeType);
    const bucket = process.env['AWS_S3_BUCKET'] || 'upward-stories-storage-2025';
    const region = process.env['AWS_REGION'] || 'us-east-1';
    const publicUrl = `https://${bucket}.s3.${region}.amazonaws.com/${storageKey}`;

    return {
      mediaUuid,
      storageKey,
      uploadUrl,
      publicUrl,
      mimeType: dto.mimeType,
      fileSize: dto.fileSize,
    };
  }
}
