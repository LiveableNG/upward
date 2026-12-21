/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ReviewCompanyMemberDto } from '../dtos/alliance-onboarding.dto';

@Injectable()
export class ReviewAllianceCompanyMemberUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    companyUuid: string,
    memberProfileUuid: string,
    dto: ReviewCompanyMemberDto,
    actor: PmActorContext,
  ) {
    const [reviewerProfile, company, memberProfile] = await Promise.all([
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: actor.ownerPmId },
      }),
      (this.prisma as any).upward_alliance_company.findUnique({
        where: { uuid: companyUuid },
      }),
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { uuid: memberProfileUuid },
      }),
    ]);

    if (!company) {
      throw new NotFoundException('Company not found');
    }
    if (!reviewerProfile || company.adminProfileId !== reviewerProfile.id) {
      throw new ForbiddenException('Only the company admin can review membership requests');
    }
    if (!memberProfile || memberProfile.companyId !== company.id) {
      throw new NotFoundException('Member request not found for this company');
    }

    const isApproved = dto.decision === 'APPROVED';

    return (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: memberProfile.id },
      data: {
        companyMembershipStatus: dto.decision,
        verificationStatus: isApproved ? 'VERIFIED' : 'REJECTED',
        verificationMethod: isApproved ? 'COMPANY_DIRECTORY' : memberProfile.verificationMethod,
        verifiedAt: isApproved ? new Date() : null,
        isEnabled: isApproved ? true : memberProfile.isEnabled,
      },
    });
  }
}
