/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CompleteAllianceProfileDto } from '../dtos/alliance-onboarding.dto';

@Injectable()
export class CompleteAllianceProfileUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private splitName(fullName: string): { firstName: string; lastName: string } {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: 'Alliance', lastName: 'Agent' };
    if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
    return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
  }

  async execute(dto: CompleteAllianceProfileDto, actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
    });
    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    const fullName = dto.fullName.trim();
    const phone = dto.phone.trim();
    const { firstName, lastName } = this.splitName(fullName);

    return this.prisma.$transaction(async (tx: any) => {
      await tx.upward_property_manager.update({
        where: { id: actor.ownerPmId },
        data: {
          firstName: this.encryption.encrypt(firstName),
          lastName: this.encryption.encrypt(lastName || 'Agent'),
          phone: this.encryption.encrypt(phone),
        },
      });

      return tx.upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          displayName: fullName,
          phone,
        },
      });
    });
  }
}
