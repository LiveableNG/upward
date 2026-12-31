/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository';

@Injectable()
export class InitializeAllianceOfferPaymentUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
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
        listing: { select: { title: true, status: true } },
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
      throw new ForbiddenException('You do not have permission to pay for this offer');
    }

    const offer = referral.offers?.[0];
    if (!offer) throw new NotFoundException('No Total Package offer found');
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
      throw new BadRequestException('This Total Package offer has already been paid');
    }
    if (offer.status === 'DECLINED' || offer.status === 'EXPIRED') {
      throw new BadRequestException('This Total Package offer is no longer active');
    }
    if (offer.contractContent && offer.status !== 'SIGNED') {
      throw new BadRequestException(
        'Please sign the tenancy agreement before initializing payment.',
      );
    }

    const reference = `ALP-${randomUUID().slice(0, 12).toUpperCase()}`;
    const payerEmail = userEmail || referral.clientEmail || `tenant+${user.id}@upward.ng`;

    const init = await this.paymentGateway.initializeTransaction({
      email: payerEmail,
      amount: Math.round(Number(offer.totalPackageAmount)),
      reference,
      channels: ['bank_transfer'],
      metadata: {
        type: 'ALLIANCE_TOTAL_PACKAGE',
        offerUuid: offer.uuid,
        referralUuid: referral.uuid,
      },
    });

    return {
      accessCode: init.accessCode,
      authorizationUrl: init.authorizationUrl,
      reference: init.reference || reference,
      amount: offer.totalPackageAmount,
      currency: offer.currency || 'NGN',
    };
  }
}
