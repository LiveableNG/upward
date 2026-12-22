/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';

@Injectable()
export class ListAdminAllianceVerificationsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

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

    const rows = await (this.prisma as any).upward_alliance_pm_profile.findMany({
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

    if (!this.s3Service) return rows;

    return Promise.all(
      rows.map(async (row: any) => {
        let signedDocUrl: string | null = row.verificationDocUrl || null;
        if (signedDocUrl && signedDocUrl.includes('amazonaws.com/')) {
          const key = signedDocUrl.split('amazonaws.com/')[1];
          if (key) {
            try {
              signedDocUrl = await this.s3Service!.getDownloadUrl(key);
            } catch {
              // keep raw URL as fallback
            }
          }
        }
        return {
          ...row,
          signedVerificationDocUrl: signedDocUrl,
        };
      }),
    );
  }
}
