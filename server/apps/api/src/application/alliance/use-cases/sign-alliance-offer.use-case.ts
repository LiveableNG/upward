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
import { SignAllianceOfferDto } from '../dtos/alliance-offer.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class SignAllianceOfferUseCase {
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

  async execute(
    referralUuid: string,
    dto: SignAllianceOfferDto,
    userIdentifier: number | string,
  ) {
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
        listing: { select: { title: true, intent: true, pmId: true, status: true } },
        offers: {
          orderBy: { createdAt: 'desc' },
          take: 1,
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
      throw new ForbiddenException('You do not have permission to sign this offer');
    }

    const offer = referral.offers?.[0];
    if (!offer) {
      throw new NotFoundException('No active Total Package offer found for this property');
    }
    if (referral.listing?.status === 'ARCHIVED') {
      throw new BadRequestException('This listing is no longer available.');
    }
    if (referral.status === 'CLOSED' || referral.status === 'LOST' || referral.stage === 'LOST') {
      throw new BadRequestException('This inquiry has been closed and is no longer active.');
    }
    if (offer.status === 'PENDING_APPROVAL') {
      throw new BadRequestException(
        'This offer is awaiting Property Manager approval before signing or payment.',
      );
    }
    if (offer.status === 'PAID') {
      throw new BadRequestException('This Total Package offer is already paid');
    }
    if (offer.status === 'DECLINED' || offer.status === 'EXPIRED') {
      throw new BadRequestException('This offer is no longer active');
    }
    if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException('This Total Package offer has expired');
    }

    const now = new Date();

    const updated = await (this.prisma as any).upward_alliance_offer.update({
      where: { id: offer.id },
      data: {
        status: 'SIGNED',
        signedByName: dto.signedByName.trim(),
        signedSignatureData: dto.signatureData || null,
        signedAt: now,
      },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
      },
    });

    if (this.allianceNotifications) {
      const listingTitle = referral.listing?.title || 'your listing';
      const intent = referral.listing?.intent || 'RENT';
      const agreementLabel =
        intent === 'SHORTLET'
          ? 'Guest Agreement'
          : intent === 'SALE'
            ? 'Sale Agreement'
            : 'Tenancy Agreement';
      const signerName = dto.signedByName.trim() || referral.clientName || 'The client';
      const totalFormatted = this.allianceNotifications.formatNaira(offer.totalPackageAmount);
      const recipients = Array.from(
        new Set(
          [offer.principalPmId, referral.listing?.pmId, referral.referringPmId].filter(
            Boolean,
          ) as number[],
        ),
      );
      await Promise.all([
        ...recipients.map((recipientPmId) =>
          this.allianceNotifications!.notifyPm(recipientPmId, {
            title: `${agreementLabel} Signed`,
            message: `${signerName} signed the ${agreementLabel.toLowerCase()} (${totalFormatted}) for ${listingTitle}.`,
            type: 'ALLIANCE_OFFER_SIGNED',
            url: '/referrals',
            isPopup: true,
            email: {
              subject: `Agreement Signed: ${listingTitle}`,
              heading: `${agreementLabel} Electronically Signed`,
              bodyHtml: `<p><strong>${signerName}</strong> has signed the ${agreementLabel.toLowerCase()} for <strong>${listingTitle}</strong> (${totalFormatted}).</p><p>They can now complete checkout via Paystack to finalize.</p>`,
              ctaLabel: 'View Deal in Referrals',
              ctaUrl: '/referrals',
            },
          }),
        ),
        this.allianceNotifications.notifyTenant({
          userId: user.id,
          title: 'Agreement Signed - Ready to Pay',
          message: `You signed the agreement for ${listingTitle}. Complete your ${totalFormatted} payment to proceed.`,
          type: 'ALLIANCE_CONTRACT',
          url: '/dashboard/alliance?tab=deals',
          push: false,
          email: {
            subject: `Agreement Signed: ${listingTitle}`,
            heading: `Your ${agreementLabel} Is Signed`,
            bodyHtml: `<p>Hi <strong>${signerName}</strong>,</p><p>Your electronic signature for <strong>${listingTitle}</strong> has been recorded. Your payment of <strong>${totalFormatted}</strong> is ready.</p>`,
            ctaLabel: 'Complete Payment in Upward Pay',
            ctaUrl: '/dashboard/alliance?tab=deals',
          },
        }),
      ]);
    }

    return updated;
  }
}
