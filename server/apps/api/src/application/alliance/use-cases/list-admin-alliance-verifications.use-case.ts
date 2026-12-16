/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class ListAdminAllianceVerificationsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(status?: string) {
    const where: any = {};
    if (
      status &&
      ['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'].includes(status)
    ) {
      where.verificationStatus = status;
    } else {
      where.verificationStatus = { in: ['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'] };
    }

    return (this.prisma as any).upward_alliance_pm_profile.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        company: {
          select: {
            uuid: true,
            name: true,
            rcNumber: true,
            status: true,
            isPreVetted: true,
          },
        },
      },
    });
  }
}
