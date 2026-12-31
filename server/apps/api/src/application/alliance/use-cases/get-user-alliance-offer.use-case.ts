/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';

@Injectable()
export class GetUserAllianceOfferUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  private isS3DocumentKey(content?: string | null): boolean {
    if (!content) return false;
    const trimmed = content.trim();
    return (
      !trimmed.includes('\n') &&
      !trimmed.startsWith('<') &&
      (trimmed.startsWith('pm-docs/') || /\.(html|pdf)$/i.test(trimmed))
    );
  }

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  async execute(referralUuid: string, userIdentifier: number | string) {
    const userIdNum = Number(userIdentifier);
    const user = await this.prisma.upward_user.findFirst({
      where:
        Number.isInteger(userIdNum) && userIdNum > 0
          ? { id: userIdNum }
          : { uuid: String(userIdentifier) },
      select: { id: true, email: true, phone: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      include: {
        listing: {
          select: {
            uuid: true,
            title: true,
            intent: true,
            shortletConfig: true,
            titleDocumentType: true,
            address: true,
            city: true,
            state: true,
            currency: true,
          },
        },
        offers: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            items: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!referral) throw new NotFoundException('Referral not found');

    const userEmail = this.safeDecrypt(user.email)?.trim().toLowerCase() || null;
    const userPhone = this.safeDecrypt(user.phone)?.trim().replace(/\s+/g, '') || null;
    const isOwner =
      referral.matchedUserId === user.id ||
      (userEmail && referral.clientNormalizedEmail === userEmail) ||
      (userPhone && referral.clientNormalizedPhone === userPhone);

    if (!isOwner) {
      throw new ForbiddenException('You do not have permission to view this offer');
    }

    const rawOffer = referral.offers?.[0] || null;
    let offer = rawOffer;
    if (rawOffer) {
      const hasLegacyCommissionItem = (rawOffer.items || []).some(
        (item: any) =>
          String(item.category || '').toUpperCase() === 'COMMISSION' &&
          Number(item.amount) > 0,
      );
      offer = hasLegacyCommissionItem
        ? { ...rawOffer }
        : { ...rawOffer, commissionAmount: 0 };

      if (this.isS3DocumentKey(rawOffer.contractContent)) {
        const contractPreviewUrl = this.s3Service
          ? await this.s3Service.getDownloadUrl(rawOffer.contractContent).catch(() => null)
          : null;
        offer = {
          ...offer,
          contractPreviewUrl,
          isExternalDocument: true,
        };
      }
    }

    return {
      referralUuid: referral.uuid,
      listing: referral.listing,
      offer,
    };
  }
}
