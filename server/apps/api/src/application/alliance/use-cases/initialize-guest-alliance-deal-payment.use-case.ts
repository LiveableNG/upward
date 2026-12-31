/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository';

@Injectable()
export class InitializeGuestAllianceDealPaymentUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
  ) {}

  async execute(shareToken: string) {
    const token = String(shareToken || '').trim();
    if (!token) throw new NotFoundException('Deal link is invalid');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { shareToken: token },
      include: {
        listing: { select: { title: true, status: true } },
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
    if (!offer) throw new NotFoundException('No Total Package offer found');
    if (offer.status === 'PENDING_APPROVAL') {
      throw new BadRequestException(
        'This offer is awaiting Property Manager approval before signing or payment.',
      );
    }
    if (offer.status === 'PAID') {
      throw new BadRequestException('This Total Package offer has already been paid.');
    }
    if (offer.status === 'DECLINED' || offer.status === 'EXPIRED') {
      throw new BadRequestException('This Total Package offer is no longer active.');
    }
    if (offer.contractContent && offer.status !== 'SIGNED') {
      throw new BadRequestException(
        'Please sign the tenancy agreement before initializing payment.',
      );
    }

    const reference = `ALP-${randomUUID().slice(0, 12).toUpperCase()}`;
    const payerEmail =
      referral.clientNormalizedEmail ||
      referral.clientEmail ||
      `tenant+${referral.id}@upward.ng`;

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
