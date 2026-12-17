/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ReviewSubAgentDto } from '../dtos/alliance-sub-agent.dto';

@Injectable()
export class ReviewSubAgentUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(subAgentProfileUuid: string, dto: ReviewSubAgentDto, actor: PmActorContext) {
    const [principal, subAgent] = await Promise.all([
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: actor.ownerPmId },
      }),
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { uuid: subAgentProfileUuid },
      }),
    ]);

    if (!principal || !subAgent) {
      throw new NotFoundException('Profile not found');
    }
    if (subAgent.parentProfileId !== principal.id) {
      throw new ForbiddenException('You can only review sub-agents registered under your supervision');
    }

    const isApproved = dto.decision === 'APPROVED';

    // PRD rule: Approving a sub-agent automatically verifies them under the Principal's supervision
    return (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: subAgent.id },
      data: {
        subAgentStatus: dto.decision,
        isEnabled: isApproved ? true : subAgent.isEnabled,
        verificationMethod: isApproved ? 'PRINCIPAL_SUPERVISION' : subAgent.verificationMethod,
        verificationStatus: isApproved
          ? 'VERIFIED'
          : subAgent.verificationMethod === 'PRINCIPAL_SUPERVISION'
            ? 'UNVERIFIED'
            : subAgent.verificationStatus,
        verifiedAt: isApproved ? new Date() : null,
      },
    });
  }
}
