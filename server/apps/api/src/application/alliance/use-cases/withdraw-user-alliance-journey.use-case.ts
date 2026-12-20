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
export class WithdrawUserAllianceJourneyUseCase {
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
      where: Number.isInteger(userIdNum) && userIdNum > 0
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
        clientNormalizedEmail: true,
        clientNormalizedPhone: true,
        status: true,
        stage: true,
        notes: true,
      },
    });

    if (!referral) {
      throw new NotFoundException('Property inquiry not found');
    }

    const userEmail = this.safeDecrypt(user.email)?.trim().toLowerCase() || null;
    const userPhone = this.safeDecrypt(user.phone)?.trim().replace(/\s+/g, '') || null;

    const isOwner =
      referral.matchedUserId === user.id ||
      (userEmail && referral.clientNormalizedEmail === userEmail) ||
      (userPhone && referral.clientNormalizedPhone === userPhone);

    if (!isOwner) {
      throw new ForbiddenException('You do not have permission to update this inquiry');
    }

    if (referral.stage === 'CONVERTED' || referral.status === 'CONVERTED') {
      throw new BadRequestException('A completed deal cannot be withdrawn');
    }

    if (referral.status === 'CLOSED' || referral.stage === 'LOST') {
      return { uuid: referral.uuid, status: referral.status, stage: referral.stage };
    }

    const updated = await (this.prisma as any).upward_alliance_referral.update({
      where: { id: referral.id },
      data: {
        status: 'CLOSED',
        stage: 'LOST',
        closedAt: new Date(),
      },
      select: { uuid: true, status: true, stage: true },
    });

    return updated;
  }
}
