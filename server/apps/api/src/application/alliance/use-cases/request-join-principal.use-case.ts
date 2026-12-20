/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { RequestJoinPrincipalDto } from '../dtos/alliance-sub-agent.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class RequestJoinPrincipalUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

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

    const updated = await (this.prisma as any).upward_alliance_pm_profile.update({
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

    if (this.allianceNotifications && principal.pmId) {
      const agentName = requester.displayName || requester.email || 'An agent';
      await this.allianceNotifications.notifyPm(principal.pmId, {
        title: 'New Sub-Agent Request',
        message: `${agentName} requested to join your team as a supervised sub-agent.`,
        type: 'ALLIANCE_SUB_AGENT_REQUEST',
        url: '/team',
        email: {
          subject: `New Sub-Agent Join Request: ${agentName}`,
          heading: 'New Sub-Agent Request for Your Review',
          bodyHtml: `<p><strong>${agentName}</strong> has requested to join your agency team on Upward Alliance under your supervision.</p><p>Review and approve or decline their request from your Team page.</p>`,
          ctaLabel: 'Review Team Requests',
          ctaUrl: '/team',
        },
      });
    }

    return updated;
  }
}
