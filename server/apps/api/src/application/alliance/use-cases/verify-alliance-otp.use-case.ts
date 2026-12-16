/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { VerifyAllianceOtpDto } from '../dtos/alliance-onboarding.dto';
import {
  AllianceSessionJwtPayload,
  getAllianceJwtSecret,
} from '../../auth/guards/alliance-jwt-auth.guard';

@Injectable()
export class VerifyAllianceOtpUseCase {
  private readonly jwtService = new JwtService();

  constructor(private readonly prisma: PrismaService) {}

  private hashOtp(email: string, code: string): string {
    return createHash('sha256').update(`${email.trim().toLowerCase()}:${code}`).digest('hex');
  }

  async execute(dto: VerifyAllianceOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const expectedHash = this.hashOtp(normalizedEmail, dto.code.trim());

    const profile = await (this.prisma as any).upward_alliance_pm_profile.findFirst({
      where: { email: normalizedEmail },
      include: {
        pm: { select: { id: true, uuid: true } },
      },
    });

    if (
      !profile ||
      !profile.otpCodeHash ||
      !profile.otpExpiresAt ||
      new Date(profile.otpExpiresAt).getTime() < Date.now() ||
      profile.otpCodeHash !== expectedHash
    ) {
      throw new UnauthorizedException('Invalid or expired sign-in code');
    }

    const updatedProfile = await (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: profile.id },
      data: {
        otpCodeHash: null,
        otpExpiresAt: null,
        isEnabled: true,
        enabledAt: profile.enabledAt ?? new Date(),
      },
    });

    const source = updatedProfile.source || 'ALLIANCE_DIRECT';
    const sessionPayload: AllianceSessionJwtPayload = {
      sub: profile.pm.uuid,
      role: 'ALLIANCE_PM',
      aud: 'upward-alliance',
      ownerPmId: profile.pm.id,
      ownerPmUuid: profile.pm.uuid,
      identitySource: source,
      isEmployee: false,
    };

    const accessToken = this.jwtService.sign(sessionPayload, {
      secret: getAllianceJwtSecret(),
      expiresIn: '12h',
    });

    return {
      accessToken,
      profile: updatedProfile,
      identitySource: source,
      canLinkInventory: source === 'UPWARD_PM',
    };
  }
}
