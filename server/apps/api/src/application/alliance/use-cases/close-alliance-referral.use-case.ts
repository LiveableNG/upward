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
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { attachReferralShareUrl } from '../utils/alliance-url.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class CloseAllianceReferralUseCase {
  private readonly logger = new Logger(CloseAllianceReferralUseCase.name);

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Optional()
    private readonly activityLogService?: ActivityLogService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(uuid: string, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // Ensure requesting PM has an Alliance profile
    await this.profileRepo.ensureProfile(pmId);

    const referral = await this.referralRepo.findByUuid(uuid);
    if (!referral) {
      throw new NotFoundException('Alliance referral not found');
    }

    // Ownership check: Referring PM, Listing Owner PM, or Principal of a sub-agent listing owner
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
      throw new ForbiddenException('You do not have permission to close this referral');
    }

    if (referral.status === 'CONVERTED' || referral.stage === 'CONVERTED') {
      throw new BadRequestException('A converted deal cannot be marked as lost or closed.');
    }

    // Idempotent: If already closed and lost, return
    if (referral.status === 'CLOSED' && referral.stage === 'LOST') {
      return attachReferralShareUrl(referral);
    }

    const updatedReferral = await this.referralRepo.update(referral.id, {
      status: 'CLOSED',
      stage: 'LOST',
      closedAt: new Date(),
    });

    // Expire any active unpaid offers so closed/lost leads can no longer sign or pay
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
          this.logger.warn('Failed to expire unpaid offers on closed referral', err),
        );
    }

    if (this.activityLogService) {
      try {
        await this.activityLogService.log({
          pmId,
          ownerPmId: pmId,
          employeeId: actor.isEmployee ? actor.employeeId : undefined,
          action: 'CLOSE_ALLIANCE_REFERRAL',
          entityType: 'ALLIANCE_REFERRAL',
          entityId: referral.uuid,
          description: `Closed Alliance referral / marked as lost for client ${referral.clientName}`,
        });
      } catch (err) {
        this.logger.error('Failed to log close alliance referral activity', err);
      }
    }

    // Politely notify the tenant / guest via in-app + email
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
          this.logger.warn('Failed to send closed referral notification to tenant', err),
        );
    }

    return attachReferralShareUrl(updatedReferral);
  }
}
