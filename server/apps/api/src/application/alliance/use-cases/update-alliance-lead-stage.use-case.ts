import {
  Inject,
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceProfileRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UpdateAllianceLeadStageDto } from '../dtos/alliance-referral.dto';
import {
  AllianceLeadStage,
  AllianceReferralStatus,
} from '../../../domains/alliance/alliance.entity';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { NotificationService } from '../../../shared/infrastructure/common/notification.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import {
  attachReferralShareUrl,
  buildAllianceReferralPath,
} from '../utils/alliance-url.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class UpdateAllianceLeadStageUseCase {
  private readonly logger = new Logger(UpdateAllianceLeadStageUseCase.name);

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Optional()
    private readonly activityLogService?: ActivityLogService,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(uuid: string, dto: UpdateAllianceLeadStageDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // 1. Ensure requesting PM has an Alliance profile
    await this.profileRepo.ensureProfile(pmId);

    // 2. Fetch referral
    const referral = await this.referralRepo.findByUuid(uuid);
    if (!referral) {
      throw new NotFoundException('Alliance referral not found');
    }

    // 3. Verify ownership: Referring PM, Listing Owner PM, or Principal of a sub-agent listing owner
    const isReferringPm = referral.referringPmId === pmId;
    const isListingOwnerPm = referral.listing?.pmId === pmId;
    const isPrincipalOwner =
      !isReferringPm &&
      !isListingOwnerPm &&
      this.prisma &&
      referral.listing?.pmId
        ? await isPrincipalOfListingOwner(this.prisma, pmId, referral.listing.pmId)
        : false;
    if (!isReferringPm && !isListingOwnerPm && !isPrincipalOwner) {
      throw new ForbiddenException('You do not have permission to update this referral');
    }

    // 3b. Terminal states are strictly immutable
    if (referral.status === 'CONVERTED' || referral.stage === 'CONVERTED') {
      throw new BadRequestException(
        'A converted deal is finalized and cannot be moved to another stage.',
      );
    }

    if (referral.status === 'CLOSED' || referral.status === 'LOST' || referral.stage === 'LOST') {
      throw new BadRequestException('Cannot update stage of a closed or lost referral.');
    }

    // 4. Idempotency Check: If stage and notes are unchanged, return without creating duplicate logs
    if (referral.stage === dto.stage && (dto.notes === undefined || referral.notes === dto.notes)) {
      return attachReferralShareUrl(referral);
    }

    const previousStage = referral.stage;
    const newStage: AllianceLeadStage = dto.stage;

    // 4b. State machine guards
    if (newStage === 'CONVERTED') {
      throw new BadRequestException(
        'Deals are marked Converted automatically upon verified payment or via Confirm Offline Payment.',
      );
    }

    if (previousStage === 'NEW' && newStage === 'APPLICATION') {
      throw new BadRequestException(
        'Wait for the prospect to express interest before moving this lead to Application.',
      );
    }

    if (this.prisma && newStage !== 'APPLICATION' && newStage !== 'LOST') {
      const signedOffer = await (this.prisma as any).upward_alliance_offer.findFirst({
        where: { referralId: referral.id, status: 'SIGNED' },
        select: { id: true },
      });
      if (signedOffer) {
        throw new BadRequestException(
          'The tenant has already signed the tenancy agreement; the stage cannot be moved backward.',
        );
      }
    }

    // Determine status update
    let newStatus: AllianceReferralStatus = referral.status;
    const convertedAt = referral.convertedAt;
    let closedAt = referral.closedAt;

    if (newStage === 'LOST') {
      newStatus = 'CLOSED';
      closedAt = new Date();
    }

    // 5. Update referral in database
    const updatedReferral = await this.referralRepo.update(referral.id, {
      stage: newStage,
      status: newStatus,
      notes: dto.notes !== undefined ? dto.notes?.trim() ?? null : referral.notes,
      convertedAt,
      closedAt,
    });

    // 5b. When marked LOST, expire active unpaid offers and notify the tenant/guest politely
    if (newStage === 'LOST') {
      if (this.prisma && (this.prisma as any).upward_alliance_offer?.updateMany) {
        await (this.prisma as any).upward_alliance_offer
          .updateMany({
            where: {
              referralId: referral.id,
              status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] },
            },
            data: { status: 'EXPIRED' },
          })
          .catch((err: any) =>
            this.logger.warn('Failed to expire unpaid offers when marking lead lost', err),
          );
      }

      if (this.allianceNotifications && (referral.matchedUserId || referral.clientEmail)) {
        const listingTitle = referral.listing?.title || 'your property inquiry';
        const intent = (referral.listing as any)?.intent || 'RENT';
        const itemNoun = intent === 'SHORTLET' ? 'booking request' : 'inquiry';
        await this.allianceNotifications
          .notifyTenant({
            userId: referral.matchedUserId ?? null,
            guestEmail: referral.clientEmail ?? null,
            title: intent === 'SHORTLET' ? 'Booking Request Closed' : 'Property Inquiry Closed',
            message: `Your ${itemNoun} for "${listingTitle}" has been closed by the property manager. You can browse other available apartments anytime.`,
            type: 'ALLIANCE_DEAL_CLOSED',
            url: '/dashboard/alliance',
            email: {
              subject: `Update on your ${itemNoun}: ${listingTitle}`,
              heading: intent === 'SHORTLET' ? 'Booking Request Closed' : 'Inquiry Closed',
              bodyHtml: `<p>Hi <strong>${referral.clientName || 'there'}</strong>,</p><p>Your ${itemNoun} for <strong>${listingTitle}</strong> has been closed by the host/property manager, and any pending offer for this request is no longer active.</p><p>You can explore other verified apartments and shortlets on Upward Pay anytime.</p>`,
              ctaLabel: 'Browse Apartments',
              ctaUrl: '/alliance',
            },
          })
          .catch((err: any) =>
            this.logger.warn('Failed to send lost-lead notification to tenant', err),
          );
      }
    }

    // 6. Log activity
    if (this.activityLogService) {
      try {
        await this.activityLogService.log({
          pmId,
          ownerPmId: pmId,
          employeeId: actor.isEmployee ? actor.employeeId : undefined,
          action: 'UPDATE_ALLIANCE_LEAD_STAGE',
          entityType: 'ALLIANCE_REFERRAL',
          entityId: referral.uuid,
          description: `Updated lead stage for client ${referral.clientName} from ${previousStage} to ${newStage}`,
          metadata: {
            previousStage,
            newStage,
            status: newStatus,
          },
        });
      } catch (err) {
        this.logger.error('Failed to log lead stage update activity', err);
      }
    }

    // 7. Notify client if matched Upward user on material advancement & notify referring agent in Alliance
    if (
      referral.matchedUserId &&
      this.notificationService &&
      (newStage === 'VIEWING' || newStage === 'APPLICATION')
    ) {
      try {
        await this.notificationService.notifyUser(referral.matchedUserId, {
          title: 'Property Deal Stage Updated',
          message: `Your inquiry for "${referral.listing?.title || 'Alliance Listing'}" is now at stage: ${newStage}`,
          type: 'ALLIANCE_DEAL',
          url: '/dashboard/alliance?tab=deals',
          data: {
            referralUuid: referral.uuid,
            stage: newStage,
            shareUrl: buildAllianceReferralPath(referral.shareToken),
          },
        });
      } catch (err) {
        this.logger.error(`Failed to send stage update notification to user ${referral.matchedUserId}`, err);
      }
    }

    if (
      this.allianceNotifications &&
      referral.referringPmId &&
      referral.referringPmId !== pmId
    ) {
      await this.allianceNotifications.notifyPm(referral.referringPmId, {
        title: 'Lead Stage Updated',
        message: `${referral.clientName || 'Your referred client'} moved to ${newStage} for ${referral.listing?.title || 'the listing'}.`,
        type: 'ALLIANCE_LEAD_STAGE_UPDATED',
        url: '/referrals',
      });
    }

    return attachReferralShareUrl(updatedReferral);
  }
}
