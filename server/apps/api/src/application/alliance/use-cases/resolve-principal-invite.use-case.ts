/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class ResolvePrincipalInviteUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(slug: string) {
    const principal = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { principalSlug: slug.trim() },
      select: {
        uuid: true,
        pmId: true,
        displayName: true,
        companyName: true,
        pmTitle: true,
        bio: true,
        principalSlug: true,
        verificationStatus: true,
        parentProfileId: true,
      },
    });

    if (!principal || principal.parentProfileId) {
      throw new NotFoundException('Principal agent invite not found');
    }

    const activeListingsCount = await (this.prisma as any).upward_alliance_listing.count({
      where: {
        pmId: principal.pmId,
        status: 'PUBLISHED',
        isSourceDeleted: false,
      },
    });

    return {
      uuid: principal.uuid,
      displayName: principal.displayName || principal.companyName || 'Verified Principal Agent',
      companyName: principal.companyName,
      pmTitle: principal.pmTitle,
      bio: principal.bio,
      principalSlug: principal.principalSlug,
      activeListingsCount,
    };
  }
}
