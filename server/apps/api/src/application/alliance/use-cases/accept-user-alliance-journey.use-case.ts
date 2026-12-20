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
export class AcceptUserAllianceJourneyUseCase {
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

    return updated;
  }
}
