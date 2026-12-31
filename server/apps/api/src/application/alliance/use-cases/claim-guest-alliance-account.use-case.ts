/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { getGuestClaimSecret } from './pay-guest-alliance-deal.use-case';

export interface ClaimGuestAllianceAccountInput {
  claimToken: string;
  password: string;
}

@Injectable()
export class ClaimGuestAllianceAccountUseCase {
  private readonly jwtService = new JwtService();

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(shareToken: string, dto: ClaimGuestAllianceAccountInput) {
    const token = String(shareToken || '').trim();
    const password = String(dto?.password || '');
    const claimToken = String(dto?.claimToken || '').trim();

    if (!claimToken) {
      throw new UnauthorizedException('Claim token is required.');
    }
    if (password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(claimToken, { secret: getGuestClaimSecret() });
    } catch {
      throw new UnauthorizedException('Claim link has expired. Please sign in or reset your password.');
    }

    if (
      payload?.purpose !== 'ALLIANCE_CLAIM_ACCOUNT' ||
      payload?.token !== token ||
      !payload?.sub
    ) {
      throw new ForbiddenException('Invalid claim token for this deal room.');
    }

    const user = await this.prisma.upward_user.findUnique({
      where: { id: Number(payload.sub) },
      select: { id: true, email: true, passwordHash: true, isFromInvite: true, joinedAt: true },
    });
    if (!user) {
      throw new NotFoundException('Account not found.');
    }

    // Security invariant: never overwrite an already-claimed user account password
    if (user.joinedAt !== null) {
      throw new ForbiddenException('This account has already been claimed. Please sign in.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await this.prisma.upward_user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        joinedAt: new Date(),
      },
    });

    let email = '';
    try {
      email = this.encryption.decrypt(user.email);
    } catch {
      email = user.email;
    }

    return {
      success: true,
      email,
    };
  }
}
