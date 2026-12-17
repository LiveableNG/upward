/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { RequestJoinPrincipalDto } from '../dtos/alliance-sub-agent.dto';

@Injectable()
export class RequestJoinPrincipalUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: RequestJoinPrincipalDto, actor: PmActorContext) {
    const [requester, principal] = await Promise.all([
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: actor.ownerPmId },
        include: { subAgents: { select: { id: true } } },
      }),
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { principalSlug: dto.principalSlug.trim() },
      }),
    ]);

    if (!requester) {
      throw new NotFoundException('Alliance profile not found');
    }
    if (!principal) {
      throw new NotFoundException('Principal agent invite link not found');
    }
    if (principal.id === requester.id) {
      throw new BadRequestException('You cannot register as a sub-agent under yourself');
    }

    // Enforce strictly 1-level-deep hierarchy
    if (principal.parentProfileId) {
      throw new ForbiddenException(
        'Sub-agents cannot recruit other sub-agents. Please register under a Verified Principal Agent.',
      );
    }
    if (requester.subAgents && requester.subAgents.length > 0) {
      throw new BadRequestException(
        'Accounts with existing sub-agents cannot register as a sub-agent under another Principal',
      );
    }

    const principalEligible =
      principal.verificationStatus === 'VERIFIED' ||
      principal.source === 'UPWARD_PM' ||
      principal.source === 'GOOD_TENANTS';

    if (!principalEligible) {
      throw new ForbiddenException('Target agent is not a Verified Principal');
    }

    return (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: requester.id },
      data: {
        parentProfileId: principal.id,
        subAgentStatus: 'PENDING',
        verificationMethod: 'PRINCIPAL_SUPERVISION',
        verificationStatus: 'PENDING_VERIFICATION',
      },
      include: {
        parentProfile: {
          select: {
            uuid: true,
            displayName: true,
            companyName: true,
            principalSlug: true,
          },
        },
      },
    });
  }
}
