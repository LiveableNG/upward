/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UpgradeAllianceAgentToPmDto } from '../dtos/alliance-onboarding.dto';
import {
  AllianceSessionJwtPayload,
  getAllianceJwtSecret,
} from '../../auth/guards/alliance-jwt-auth.guard';

@Injectable()
export class UpgradeAllianceAgentToPmUseCase {
  private readonly jwtService = new JwtService();

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(dto: UpgradeAllianceAgentToPmDto, actor: PmActorContext) {
    const [pm, profile] = await Promise.all([
      this.prisma.upward_property_manager.findUnique({
        where: { id: actor.ownerPmId },
        select: { id: true, uuid: true, pmType: true, passwordHash: true },
      }),
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: actor.ownerPmId },
      }),
    ]);

    if (!pm || !profile) {
      throw new NotFoundException('Alliance account not found');
    }

    if (profile.source === 'GOOD_TENANTS' || pm.pmType === 'ALLIANCE_FEDERATED_GT') {
      throw new BadRequestException(
        'Good Tenants partner accounts cannot be upgraded directly; sign up on Upward PM separately.',
      );
    }

    const hasExistingUpwardPmAccount =
      pm.pmType !== 'ALLIANCE_DIRECT_AGENT' &&
      pm.pmType !== 'ALLIANCE_FEDERATED_GT' &&
      pm.passwordHash !== 'ALLIANCE_DIRECT_OTP' &&
      pm.passwordHash !== 'FEDERATED_GT_SSO';

    if (profile.source === 'UPWARD_PM' && hasExistingUpwardPmAccount) {
      throw new BadRequestException('Your account already has full Upward PM access');
    }

    const now = new Date();
    const trimmedBusinessName = dto.businessName?.trim() || profile.companyName || null;

    let updatedProfile: any;
    if (hasExistingUpwardPmAccount) {
      // Existing Upward PM account who signed into Alliance via OTP:
      // reconnect in place without creating a duplicate PM row or overwriting their password.
      updatedProfile = await (this.prisma as any).upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          source: 'UPWARD_PM',
          selectedWorkspaceMode: 'FULL',
          workspaceModeSelectedAt: now,
          ...(trimmedBusinessName ? { companyName: trimmedBusinessName } : {}),
        },
      });
    } else {
      const rawPassword = dto.password?.trim() || '';
      if (rawPassword.length < 8) {
        throw new BadRequestException('Password must be at least 8 characters');
      }

      const passwordHash = await bcrypt.hash(rawPassword, 10);

      // Upgrade product access ONLY in place.
      // Preserves parentProfileId, subAgentStatus, verificationMethod, and verificationStatus.
      updatedProfile = await this.prisma.$transaction(async (tx: any) => {
        await tx.upward_property_manager.update({
          where: { id: pm.id },
          data: {
            passwordHash,
            pmType: 'PROPERTY_MANAGER',
            termsAcceptedAt: now,
            ...(trimmedBusinessName
              ? { businessName: this.encryption.encrypt(trimmedBusinessName) }
              : {}),
          },
        });

        return tx.upward_alliance_pm_profile.update({
          where: { id: profile.id },
          data: {
            source: 'UPWARD_PM',
            selectedWorkspaceMode: 'FULL',
            workspaceModeSelectedAt: now,
            ...(trimmedBusinessName ? { companyName: trimmedBusinessName } : {}),
          },
        });
      });
    }

    const sessionPayload: AllianceSessionJwtPayload = {
      sub: pm.uuid,
      role: 'ALLIANCE_PM',
      aud: 'upward-alliance',
      ownerPmId: pm.id,
      ownerPmUuid: pm.uuid,
      identitySource: 'UPWARD_PM',
      isEmployee: false,
    };

    const accessToken = this.jwtService.sign(sessionPayload, {
      secret: getAllianceJwtSecret(),
      expiresIn: '12h',
    });

    return {
      accessToken,
      profile: updatedProfile,
      identitySource: 'UPWARD_PM' as const,
      canLinkInventory: true,
      pmAppUrl: process.env.PM_APP_URL || 'http://localhost:3002',
    };
  }
}
