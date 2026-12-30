/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PayAllianceOfferDto } from '../dtos/alliance-offer.dto';
import { PayAllianceOfferUseCase } from './pay-alliance-offer.use-case';

export function getGuestClaimSecret(): string {
  return `${process.env.JWT_SECRET || 'super-secret-key'}:alliance-claim`;
}

@Injectable()
export class PayGuestAllianceDealUseCase {
  private readonly jwtService = new JwtService();

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly payOfferUseCase: PayAllianceOfferUseCase,
  ) {}

  async execute(shareToken: string, dto: PayAllianceOfferDto) {
    const token = String(shareToken || '').trim();
    if (!token) throw new NotFoundException('Deal link is invalid');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { shareToken: token },
      include: {
        listing: { select: { status: true } },
        offers: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!referral || !referral.listing) {
      throw new NotFoundException('Deal room not found');
    }
    if (referral.listing.status === 'ARCHIVED') {
      const latestOffer = referral.offers?.[0];
      if (latestOffer?.status !== 'PAID') {
        throw new BadRequestException('This listing is no longer available.');
      }
    }

    let user: any = null;
    if (referral.matchedUserId) {
      user = await this.prisma.upward_user.findUnique({
        where: { id: referral.matchedUserId },
        select: { id: true, isFromInvite: true, joinedAt: true },
      });
    }

    const emailRaw = String(referral.clientNormalizedEmail || referral.clientEmail || '')
      .trim()
      .toLowerCase();
    const phoneRaw = String(referral.clientNormalizedPhone || referral.clientPhone || '')
      .trim()
      .replace(/\s+/g, '');

    if (!user && emailRaw) {
      user = await this.prisma.upward_user.findFirst({
        where: { emailHash: this.encryption.hash(emailRaw) },
        select: { id: true, isFromInvite: true, joinedAt: true },
      });
    }
    if (!user && phoneRaw) {
      user = await this.prisma.upward_user.findFirst({
        where: { phoneHash: this.encryption.hash(phoneRaw) },
        select: { id: true, isFromInvite: true, joinedAt: true },
      });
    }

    let accountProvisioned = false;
    if (!user) {
      const safeEmail = emailRaw || `tenant+${referral.id}@upward.ng`;
      const nameParts = String(referral.clientName || 'Tenant')
        .trim()
        .split(/\s+/);
      const firstName = nameParts[0] || 'Tenant';
      const lastName = nameParts.slice(1).join(' ') || 'Resident';
      const passwordHash = await bcrypt.hash(randomUUID(), 10);

      user = await this.prisma.upward_user.create({
        data: {
          email: this.encryption.encrypt(safeEmail),
          emailHash: this.encryption.hash(safeEmail),
          firstName: this.encryption.encrypt(firstName),
          firstNameHash: this.encryption.hash(firstName),
          lastName: this.encryption.encrypt(lastName),
          lastNameHash: this.encryption.hash(lastName),
          phone: phoneRaw ? this.encryption.encrypt(phoneRaw) : null,
          phoneHash: phoneRaw ? this.encryption.hash(phoneRaw) : null,
          passwordHash,
          isFromInvite: true,
          joinedAt: null,
          authProvider: 'email',
        },
        select: { id: true, isFromInvite: true, joinedAt: true },
      });
      accountProvisioned = true;
    }

    if (referral.matchedUserId !== user.id) {
      await (this.prisma as any).upward_alliance_referral.update({
        where: { id: referral.id },
        data: { matchedUserId: user.id },
      });
    }

    const payResult = await this.payOfferUseCase.execute(referral.uuid, dto, user.id);

    const canClaimPassword = Boolean(user.isFromInvite && !user.joinedAt);
    const claimToken = canClaimPassword
      ? this.jwtService.sign(
          { sub: user.id, token, purpose: 'ALLIANCE_CLAIM_ACCOUNT' },
          { secret: getGuestClaimSecret(), expiresIn: '7d' },
        )
      : null;

    return {
      ...payResult,
      accountProvisioned,
      canClaimPassword,
      claimToken,
      email: emailRaw || null,
    };
  }
}
