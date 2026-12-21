import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UploadTempAllianceMediaDto } from '../dtos/alliance-bulk-listing.dto';

const ALLOWED_VERIFICATION_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

const MAX_VERIFICATION_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

@Injectable()
export class UploadAllianceVerificationDocUseCase {
  constructor(private readonly s3Service: S3Service) {}

  async execute(dto: UploadTempAllianceMediaDto, actor: PmActorContext) {
    const contentType = (dto.contentType || 'application/pdf').trim().toLowerCase();
    if (!ALLOWED_VERIFICATION_MIME_TYPES.includes(contentType as any)) {
      throw new BadRequestException(
        'Invalid file type. Allowed formats: PDF, JPG, PNG, or WEBP.',
      );
    }

    const rawData = dto.base64Data || '';
    const base64Clean = rawData.includes(',') ? rawData.split(',')[1] || '' : rawData;
    const buffer = Buffer.from(base64Clean, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestException('Certificate file data is empty.');
    }

    if (buffer.length > MAX_VERIFICATION_FILE_SIZE_BYTES) {
      throw new BadRequestException('Certificate file must be 10MB or smaller.');
    }

    const extParts = (dto.filename || '').split('.');
    const ext =
      (extParts.length > 1 ? extParts.pop()?.toLowerCase() : contentType.split('/')[1] || 'pdf') ||
      'pdf';
    const docUuid = randomUUID();
    const storageKey = `alliance/verifications/pm-${actor.ownerPmId}/${docUuid}.${ext}`;

    const publicUrl = await this.s3Service.uploadBuffer(buffer, storageKey, contentType);
    let signedUrl = publicUrl;
    try {
      signedUrl = await this.s3Service.getDownloadUrl(storageKey);
    } catch {
      // fallback to publicUrl
    }

    return {
      storageKey,
      publicUrl,
      signedUrl,
      mimeType: contentType,
      fileSize: buffer.length,
    };
  }
}
