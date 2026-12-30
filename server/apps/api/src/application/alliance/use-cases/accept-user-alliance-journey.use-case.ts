/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import { autoGenerateStage1OfferIfConfigured } from '../utils/alliance-stage1-offer.util';

@Injectable()
export class AcceptUserAllianceJourneyUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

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

    if (!user) {
      throw new NotFoundException('User account not found');
    }

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      select: {
        id: true,
        uuid: true,
        matchedUserId: true,
        referringPmId: true,
        clientName: true,
        clientNormalizedEmail: true,
        clientNormalizedPhone: true,
        status: true,
        stage: true,
        listing: { select: { title: true, pmId: true } },
      },
    });

    if (!referral) {
      throw new NotFoundException('Property referral not found');
    }

    const userEmail = this.safeDecrypt(user.email)?.trim().toLowerCase() || null;
    const userPhone = this.safeDecrypt(user.phone)?.trim().replace(/\s+/g, '') || null;

    const isOwner =
      referral.matchedUserId === user.id ||
      (userEmail && referral.clientNormalizedEmail === userEmail) ||
      (userPhone && referral.clientNormalizedPhone === userPhone);

    if (!isOwner) {
      throw new ForbiddenException('You do not have permission to update this referral');
    }

    if (referral.status === 'CLOSED' || referral.stage === 'LOST') {
      throw new BadRequestException('This referral is already closed');
    }

    if (referral.stage !== 'NEW') {
      return { uuid: referral.uuid, status: referral.status, stage: referral.stage };
    }

    const updated = await (this.prisma as any).upward_alliance_referral.update({
      where: { id: referral.id },
      data: {
        stage: 'INTERESTED',
        matchedUserId: referral.matchedUserId ?? user.id,
      },
      select: { uuid: true, status: true, stage: true },
    });

    try {
      await autoGenerateStage1OfferIfConfigured(this.prisma, referral.id, this.s3Service);
    } catch {
      // Non-blocking Stage-1 auto-offer generation
    }

    if (this.allianceNotifications) {
      const listingTitle = referral.listing?.title || 'your listing';
      const clientLabel = referral.clientName || 'A prospective tenant';
      const recipients = Array.from(
        new Set([referral.listing?.pmId, referral.referringPmId].filter(Boolean) as number[]),
      );
      await Promise.all(
        recipients.map((recipientPmId) =>
          this.allianceNotifications!.notifyPm(recipientPmId, {
            title: 'Prospect Expressed Interest',
            message: `${clientLabel} accepted the recommendation for ${listingTitle}.`,
            type: 'ALLIANCE_LEAD_INTERESTED',
            url: '/referrals',
            email: {
              subject: `New Interest: ${listingTitle}`,
              heading: 'A Prospect Is Interested in Your Listing',
              bodyHtml: `<p><strong>${clientLabel}</strong> accepted the recommendation for <strong>${listingTitle}</strong> and moved to the <strong>Interested</strong> stage.</p><p>You can now follow up, schedule an inspection, or draft a Total Package offer.</p>`,
              ctaLabel: 'Open Referrals & Leads',
              ctaUrl: '/referrals',
            },
          }),
        ),
      );
    }

    return updated;
  }
}
