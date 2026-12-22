/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ReviewSubAgentDto } from '../dtos/alliance-sub-agent.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import { ActivityLogService } from '../../../shared/application/activity-log.service';

@Injectable()
export class ReviewSubAgentUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
    @Optional() private readonly activityLogService?: ActivityLogService,
  ) {}

  async execute(subAgentProfileUuid: string, dto: ReviewSubAgentDto, actor: PmActorContext) {
    if (actor.isEmployee && actor.accessLevel === 'CUSTOM') {
      throw new ForbiddenException(
        'Only the account owner or Admin team members can review sub-agent requests.',
      );
    }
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
    const updated = await (this.prisma as any).upward_alliance_pm_profile.update({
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

    if (this.allianceNotifications && subAgent.pmId) {
      const principalName = principal.companyName || principal.displayName || 'your Principal';
      await this.allianceNotifications.notifyPm(subAgent.pmId, {
        title: isApproved ? 'Sub-Agent Membership Approved' : 'Sub-Agent Request Declined',
        message: isApproved
          ? `${principalName} approved your sub-agent request. You can now market team listings and earn commissions.`
          : `${principalName} declined your request to join their team.`,
        type: isApproved ? 'ALLIANCE_SUB_AGENT_APPROVED' : 'ALLIANCE_SUB_AGENT_REJECTED',
        url: isApproved ? '/discover' : '/verify',
        isPopup: isApproved,
        email: {
          subject: isApproved
            ? `Approved: You're Now on ${principalName}'s Team`
            : `Update on Your Sub-Agent Request`,
          heading: isApproved ? 'Welcome to the Team!' : 'Sub-Agent Request Update',
          bodyHtml: isApproved
            ? `<p><strong>${principalName}</strong> has approved your request to join as a supervised sub-agent on Upward Alliance.</p><p>You can now share their listings, refer tenants, and earn commissions automatically.</p>`
            : `<p><strong>${principalName}</strong> was unable to approve your sub-agent request at this time. You can still browse Discover or submit independent verification.</p>`,
          ctaLabel: isApproved ? 'Explore Listings' : 'View Verification Options',
          ctaUrl: isApproved ? '/discover' : '/verify',
        },
      });
    }

    if (this.activityLogService) {
      await this.activityLogService
        .log({
          pmId: actor.ownerPmId,
          ownerPmId: actor.ownerPmId,
          employeeId: actor.isEmployee ? actor.employeeId : undefined,
          action: isApproved ? 'APPROVE_ALLIANCE_SUB_AGENT' : 'REJECT_ALLIANCE_SUB_AGENT',
          entityType: 'ALLIANCE_SUB_AGENT',
          entityId: subAgent.uuid,
          description: `${isApproved ? 'Approved' : 'Updated'} sub-agent ${subAgent.displayName || subAgent.email || subAgent.uuid} (${dto.decision})`,
          metadata: { decision: dto.decision, subAgentProfileUuid },
        })
        .catch(() => undefined);
    }

    return updated;
  }
}
