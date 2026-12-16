import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { PresignTempAllianceMediaDto } from '../dtos/alliance-bulk-listing.dto';

const ALLOWED_VERIFICATION_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

const MAX_VERIFICATION_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

@Injectable()
export class PresignAllianceVerificationDocUseCase {
  constructor(private readonly s3Service: S3Service) {}

  async execute(dto: PresignTempAllianceMediaDto, actor: PmActorContext) {
    if (!ALLOWED_VERIFICATION_MIME_TYPES.includes(dto.mimeType as any)) {
      throw new BadRequestException(
        'Invalid file type. Allowed formats: PDF, JPG, PNG, or WEBP.',
      );
    }

    if (dto.fileSize > MAX_VERIFICATION_FILE_SIZE_BYTES) {
      throw new BadRequestException('Certificate file must be 10MB or smaller.');
    }

    const extParts = dto.filename.split('.');
    const ext = (extParts.length > 1 ? extParts.pop()?.toLowerCase() : 'pdf') || 'pdf';
    const docUuid = randomUUID();
    const storageKey = `alliance/verifications/pm-${actor.ownerPmId}/${docUuid}.${ext}`;

    const uploadUrl = await this.s3Service.getUploadUrl(storageKey, dto.mimeType);
    const bucket = process.env['AWS_S3_BUCKET'] || 'upward-stories-storage-2025';
    const region = process.env['AWS_REGION'] || 'us-east-1';
    const publicUrl = `https://${bucket}.s3.${region}.amazonaws.com/${storageKey}`;

    return {
      storageKey,
      uploadUrl,
      publicUrl,
      mimeType: dto.mimeType,
      fileSize: dto.fileSize,
    };
  }
}
