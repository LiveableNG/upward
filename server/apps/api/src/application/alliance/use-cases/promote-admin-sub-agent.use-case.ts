/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class PromoteAdminSubAgentUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(profileUuid: string) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { uuid: profileUuid },
    });

    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    // Explicitly detach sub-agent from their supervising Principal and promote to Verified Principal
    return (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: profile.id },
      data: {
        parentProfileId: null,
        subAgentStatus: null,
        verificationStatus: 'VERIFIED',
        verificationMethod: 'ADMIN_OVERRIDE',
        verifiedAt: new Date(),
        isEnabled: true,
      },
    });
  }
}
