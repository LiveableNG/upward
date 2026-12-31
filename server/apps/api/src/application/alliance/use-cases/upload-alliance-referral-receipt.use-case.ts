import {
  Inject,
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as path from 'path';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceProfileRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';

export interface UploadAllianceReferralReceiptFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_RECEIPT_FILE_SIZE = 10 * 1024 * 1024; // 10MB

@Injectable()
export class UploadAllianceReferralReceiptUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    private readonly s3Service: S3Service,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(
    referralUuid: string,
    file: UploadAllianceReferralReceiptFile,
    actor: PmActorContext,
  ) {
    const pmId = actor.ownerPmId;

    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    const referral = await this.referralRepo.findByUuid(referralUuid);
    if (!referral) {
      throw new NotFoundException('Alliance referral not found');
    }

    const isListingOwner = referral.listing?.pmId === pmId;
    if (!isListingOwner) {
      throw new ForbiddenException(
        'Only the listing owner can upload an offline payment receipt',
      );
    }

    if (referral.listing) {
      await assertEmployeeListingAccess(this.prisma, actor, referral.listing);
    }

    if (!ALLOWED_MIME_TYPES.includes(file.mimeType)) {
      throw new BadRequestException('Only PDF, JPG, PNG, or WEBP files are allowed as receipts');
    }

    if (file.fileSize > MAX_RECEIPT_FILE_SIZE || file.buffer.length > MAX_RECEIPT_FILE_SIZE) {
      throw new BadRequestException('Receipt file size must not exceed 10MB');
    }

    const safeFileName = path.basename(file.fileName || 'receipt');
    const ext =
      file.mimeType === 'application/pdf'
        ? 'pdf'
        : file.mimeType === 'image/png'
          ? 'png'
          : file.mimeType === 'image/webp'
            ? 'webp'
            : 'jpg';
    const s3Key = `pm-docs/receipts/pm_${pmId}/${randomUUID()}.${ext}`;

    await this.s3Service.uploadBuffer(file.buffer, s3Key, file.mimeType);

    return {
      receiptUrl: s3Key,
      receiptFileName: safeFileName,
      receiptFileType: file.mimeType,
      receiptFileSize: file.buffer.length,
    };
  }
}
