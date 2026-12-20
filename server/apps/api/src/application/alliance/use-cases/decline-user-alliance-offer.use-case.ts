/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';

@Injectable()
export class DeclineUserAllianceOfferUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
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

    return (this.prisma as any).upward_alliance_offer.update({
      where: { id: offer.id },
      data: { status: 'DECLINED' },
      select: { uuid: true, status: true },
    });
  }
}
