/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { SignAllianceOfferDto } from '../dtos/alliance-offer.dto';

@Injectable()
export class SignAllianceOfferUseCase {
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
        listing: { select: { title: true } },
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
    const rentStartDate = offer.moveInDate ? new Date(offer.moveInDate) : now;
    const durationMonths = Number(offer.tenancyDurationMonths || 12);
    const rentEndDate = new Date(rentStartDate);
    rentEndDate.setMonth(rentEndDate.getMonth() + durationMonths);

    const updated = await this.prisma.$transaction(async (tx: any) => {
      // Create a real core upward_payment_request (allowPartial: false, userPropertyId: null)
      // so the pending Total Package immediately appears in Upward Pay's Activity Center!
      let paymentRequestId = offer.paymentRequestId ?? null;
      if (!paymentRequestId) {
        const ref = `ALP-${randomUUID().slice(0, 12).toUpperCase()}`;
        const pr = await tx.upward_payment_request.create({
          data: {
            userId: user.id,
            userPropertyId: null,
            amount: offer.totalPackageAmount,
            currency: offer.currency || 'NGN',
            description: `Total Package — ${referral.listing?.title || 'Alliance Home'}`,
            dueDate: offer.expiresAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            status: 'PENDING',
            reference: ref,
            allowPartial: false,
            amountPaid: 0,
            rentStartDate,
            rentEndDate,
            rentType: durationMonths === 6 ? 'Biannually' : 'Annually',
          },
          select: { id: true },
        });
        paymentRequestId = pr.id;
      }

      return tx.upward_alliance_offer.update({
        where: { id: offer.id },
        data: {
          status: 'SIGNED',
          signedByName: dto.signedByName.trim(),
          signedSignatureData: dto.signatureData || null,
          signedAt: now,
          paymentRequestId,
        },
        include: {
          items: { orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return updated;
  }
}
