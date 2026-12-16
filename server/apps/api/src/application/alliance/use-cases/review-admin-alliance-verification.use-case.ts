/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ReviewAdminAllianceVerificationDto } from '../dtos/alliance-onboarding.dto';

@Injectable()
export class ReviewAdminAllianceVerificationUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(profileUuid: string, dto: ReviewAdminAllianceVerificationDto) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { uuid: profileUuid },
      include: { company: true },
    });

    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    const isApproved = dto.decision === 'VERIFIED';

    return this.prisma.$transaction(async (tx: any) => {
      // If verifying a company-directory submission, approve company & membership too
      if (profile.companyId && profile.verificationMethod === 'COMPANY_DIRECTORY') {
        if (isApproved && profile.company?.status === 'PENDING') {
          await tx.upward_alliance_company.update({
            where: { id: profile.companyId },
            data: { status: 'APPROVED' },
          });
        }
      }

      return tx.upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          verificationStatus: dto.decision,
          verifiedAt: isApproved ? new Date() : null,
          isEnabled: isApproved ? true : profile.isEnabled,
          ...(profile.companyId
            ? { companyMembershipStatus: isApproved ? 'APPROVED' : 'REJECTED' }
            : {}),
        },
        include: { company: true },
      });
    });
  }
}
