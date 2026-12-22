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
        select: { id: true, uuid: true, pmType: true },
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

    if (profile.source === 'UPWARD_PM' && pm.pmType !== 'ALLIANCE_DIRECT_AGENT') {
      throw new BadRequestException('Your account already has full Upward PM access');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const trimmedBusinessName = dto.businessName?.trim() || profile.companyName || null;

    // Upgrade product access ONLY.
    // Critically preserves parentProfileId, subAgentStatus, verificationMethod, and verificationStatus
    // so a supervised sub-agent remains under their Principal unless explicitly promoted by an Admin.
    const updatedProfile = await this.prisma.$transaction(async (tx: any) => {
      await tx.upward_property_manager.update({
        where: { id: pm.id },
        data: {
          passwordHash,
          pmType: 'PROPERTY_MANAGER',
          termsAcceptedAt: new Date(),
          ...(trimmedBusinessName
            ? { businessName: this.encryption.encrypt(trimmedBusinessName) }
            : {}),
        },
      });

      return tx.upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          source: 'UPWARD_PM',
          ...(trimmedBusinessName ? { companyName: trimmedBusinessName } : {}),
        },
      });
    });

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
