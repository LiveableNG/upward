/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { SignAllianceOfferDto } from '../dtos/alliance-offer.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class SignGuestAllianceDealUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(shareToken: string, dto: SignAllianceOfferDto) {
    const token = String(shareToken || '').trim();
    if (!token) throw new NotFoundException('Deal link is invalid');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { shareToken: token },
      include: {
        listing: { select: { title: true, intent: true, pmId: true, status: true } },
        offers: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!referral || !referral.listing) {
      throw new NotFoundException('Deal room not found');
    }
    if (referral.listing.status === 'ARCHIVED') {
      throw new BadRequestException('This listing is no longer available.');
    }
    if (referral.status === 'CLOSED' || referral.status === 'LOST' || referral.stage === 'LOST') {
      throw new BadRequestException('This inquiry has been closed and is no longer active.');
    }

    const offer = referral.offers?.[0];
    if (!offer) {
      throw new NotFoundException('No offer found for this deal room');
    }
    if (offer.status === 'PENDING_APPROVAL') {
      throw new BadRequestException(
        'This offer is awaiting Property Manager approval before signing or payment.',
      );
    }
    if (offer.status === 'PAID') {
      throw new BadRequestException('This Total Package offer is already paid.');
    }
    if (offer.status === 'DECLINED' || offer.status === 'EXPIRED') {
      throw new BadRequestException('This offer is no longer active.');
    }
    if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException('This Total Package offer has expired.');
    }

    const signerName = (dto.signedByName || referral.clientName || 'Tenant').trim();
    const updated = await (this.prisma as any).upward_alliance_offer.update({
      where: { id: offer.id },
      data: {
        status: 'SIGNED',
        signedByName: signerName,
        signedSignatureData: dto.signatureData || null,
        signedAt: new Date(),
      },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    if (this.allianceNotifications) {
      const listingTitle = referral.listing.title || 'your listing';
      const intent = referral.listing.intent || 'RENT';
      const agreementLabel =
        intent === 'SHORTLET'
          ? 'Guest Agreement'
          : intent === 'SALE'
            ? 'Sale Agreement'
            : 'Tenancy Agreement';
      const totalFormatted = this.allianceNotifications.formatNaira(offer.totalPackageAmount);
      const recipients = Array.from(
        new Set(
          [offer.principalPmId, referral.listing.pmId, referral.referringPmId].filter(
            Boolean,
          ) as number[],
        ),
      );
      await Promise.all(
        recipients.map((recipientPmId) =>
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
      );
    }

    return updated;
  }
}
