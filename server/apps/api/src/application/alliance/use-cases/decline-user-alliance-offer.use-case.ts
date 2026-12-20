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
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class DeclineUserAllianceOfferUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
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
    if (!user) throw new NotFoundException('User not found');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      include: {
        listing: { select: { title: true, pmId: true } },
        offers: { orderBy: { createdAt: 'desc' }, take: 1 },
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
      throw new ForbiddenException('You do not have permission to decline this offer');
    }

    const offer = referral.offers?.[0];
    if (!offer) throw new NotFoundException('No offer found');
    if (offer.status === 'PAID') {
      throw new BadRequestException('A paid offer cannot be declined');
    }

    if (offer.paymentRequestId) {
      await (this.prisma as any).upward_payment_request
        .updateMany({
          where: { id: offer.paymentRequestId, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        })
        .catch(() => undefined);
    }

    const declined = await (this.prisma as any).upward_alliance_offer.update({
      where: { id: offer.id },
      data: { status: 'DECLINED' },
      select: { uuid: true, status: true },
    });

    if (this.allianceNotifications) {
      const listingTitle = referral.listing?.title || 'your listing';
      const clientLabel = referral.clientName || 'The tenant';
      const recipients = Array.from(
        new Set(
          [offer.principalPmId, referral.listing?.pmId, referral.referringPmId].filter(
            Boolean,
          ) as number[],
        ),
      );
      await Promise.all(
        recipients.map((recipientPmId) =>
          this.allianceNotifications!.notifyPm(recipientPmId, {
            title: 'Total Package Offer Declined',
            message: `${clientLabel} declined the Total Package offer for ${listingTitle}.`,
            type: 'ALLIANCE_OFFER_DECLINED',
            url: '/referrals',
            email: {
              subject: `Offer Declined: ${listingTitle}`,
              heading: 'Total Package Offer Declined',
              bodyHtml: `<p><strong>${clientLabel}</strong> declined the Total Package offer for <strong>${listingTitle}</strong>.</p><p>You can revise the terms and send an updated offer from Referrals &amp; Leads.</p>`,
              ctaLabel: 'Review Lead',
              ctaUrl: '/referrals',
            },
          }),
        ),
      );
    }

    return declined;
  }
}
