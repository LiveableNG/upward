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
  ALLIANCE_COMMISSION_REPOSITORY,
  IAllianceProfileRepository,
  IAllianceReferralRepository,
  IAllianceCommissionRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { ConvertAllianceReferralDto } from '../dtos/alliance-commission.dto';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { NotificationService } from '../../../shared/infrastructure/common/notification.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import {
  getAgencyTeamPmIdsForSubAgent,
  isPrincipalOfListingOwner,
} from '../utils/alliance-actor-policy';

@Injectable()
export class ConvertAllianceReferralUseCase {
  private readonly logger = new Logger(ConvertAllianceReferralUseCase.name);

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Inject(ALLIANCE_COMMISSION_REPOSITORY)
    private readonly commissionRepo: IAllianceCommissionRepository,
    @Optional()
    private readonly activityLogService?: ActivityLogService,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(referralUuid: string, dto: ConvertAllianceReferralDto, actor?: PmActorContext) {
    // 1. Fetch referral
    const referral = await this.referralRepo.findByUuid(referralUuid);
    if (!referral) {
      throw new NotFoundException('Alliance referral not found');
    }

    // 2. Authorization: If actor is provided, verify PM identity and Alliance enablement
    if (actor) {
      const pmId = actor.ownerPmId;
      const profile = await this.profileRepo.findByPmId(pmId);
      if (!profile || !profile.isEnabled) {
        throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
      }

      // Only the listing owner (or their approved Principal) can manually confirm conversion
      const isListingOwner = referral.listing?.pmId === pmId;
      const isPrincipal =
        !isListingOwner && this.prisma && referral.listing?.pmId
          ? await isPrincipalOfListingOwner(this.prisma, pmId, referral.listing.pmId)
          : false;
      if (!isListingOwner && !isPrincipal) {
        throw new ForbiddenException(
          'Only the listing owner or Principal can confirm deal conversion',
        );
      }
    }

    if (referral.status === 'CLOSED' || referral.status === 'LOST') {
      throw new BadRequestException('Cannot convert a closed or lost referral');
    }

    // 3. Idempotency Check:
    // If a commission already exists for this referral + transaction reference, return existing commission
    const txRef = dto.transactionReference || (dto.sourceTransactionId ? `tx_${dto.sourceTransactionId}` : `ref_${referral.uuid}`);
    const existingCommission = await this.commissionRepo.findByReferralAndTxRef(referral.id, txRef);
    if (existingCommission) {
      this.logger.log(`Idempotent conversion hit for referral ${referralUuid} and ref ${txRef}`);
      return {
        referral,
        commission: existingCommission,
        isNew: false,
      };
    }

    // 4. Calculate deterministic one-time commission amount:
    // - If referringPmId is an approved sub-agent in the listing's agency (or a sub-agent who
    //   published the listing themselves), use subAgentCommissionRate.
    // - If referringPmId is the Principal who owns the listing directly (not a sub-agent), fee is 0.
    // - Otherwise (external co-broking agent), use coBrokerCommissionRate.
    let isSubAgentReferrer = false;
    if (this.prisma && referral.referringPmId && referral.listing?.pmId) {
      const agencyTeamPmIds = await getAgencyTeamPmIdsForSubAgent(
        this.prisma,
        referral.referringPmId,
      );
      if (agencyTeamPmIds.includes(referral.listing.pmId)) {
        isSubAgentReferrer = true;
      } else if (referral.referringPmId === referral.listing.pmId && agencyTeamPmIds.length > 0) {
        // Sub-agent published the listing and received an organic/direct lead on their own listing
        isSubAgentReferrer = true;
      }
    }

    const isDirectPrincipalOwner =
      referral.referringPmId === referral.listing?.pmId && !isSubAgentReferrer;

    const commissionType = isSubAgentReferrer
      ? 'FIXED'
      : dto.commissionType || referral.listing?.coBrokerCommissionType || 'FIXED';
    const defaultRate = isDirectPrincipalOwner
      ? 0
      : isSubAgentReferrer
        ? Number((referral.listing as any)?.subAgentCommissionRate ?? 0)
        : Number(referral.listing?.coBrokerCommissionRate ?? (commissionType === 'FIXED' ? 0 : 5.0));
    const rate = dto.commissionRate ?? defaultRate;
    let commissionAmount = 0;

    if (commissionType === 'PERCENTAGE') {
      commissionAmount = Math.round(dto.sourceAmount * (rate / 100) * 100) / 100;
    } else {
      commissionAmount = Math.max(0, Math.round(rate * 100) / 100);
    }

    const now = new Date();

    // 5. Update referral lifecycle to CONVERTED
    const updatedReferral = await this.referralRepo.update(referral.id, {
      status: 'CONVERTED',
      stage: 'CONVERTED',
      convertedAt: now,
    });

    // 6. Create immutable Commission record attributed strictly to the referring PM
    const commission = await this.commissionRepo.create({
      referralId: referral.id,
      referringPmId: referral.referringPmId, // Attribution STRICTLY to referring PM
      listingId: referral.listingId,
      sourceTransactionId: dto.sourceTransactionId ?? null,
      transactionReference: txRef,
      commissionType,
      sourceAmount: dto.sourceAmount,
      commissionRate: rate,
      commissionAmount,
      currency: referral.listing?.currency || 'NGN',
      status: 'EARNED',
      notes: dto.notes?.trim() ?? null,
      earnedAt: now,
    });

    // 6b. Multi-Tier Supervision Override: If referring PM is an APPROVED sub-agent,
    // record Principal override commission using per-listing subAgentCommissionRate (or 20% of sub-agent commission).
    let principalOverrideCommission = null;
    if (this.prisma) {
      try {
        const referringProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
          where: { pmId: referral.referringPmId },
          include: {
            parentProfile: { select: { id: true, pmId: true, displayName: true } },
          },
        });

        if (
          referringProfile?.parentProfileId &&
          referringProfile?.subAgentStatus === 'APPROVED' &&
          referringProfile?.parentProfile?.pmId &&
          referringProfile.parentProfile.pmId !== referral.referringPmId
        ) {
          const overrideTxRef = `${txRef}_principal_override`;
          const existingOverride = await this.commissionRepo.findByReferralAndTxRef(
            referral.id,
            overrideTxRef,
          );
          if (!existingOverride) {
            const listingSubAgentRate = referral.listing?.subAgentCommissionRate;
            const overrideRate =
              listingSubAgentRate && listingSubAgentRate > 0 ? listingSubAgentRate : Math.round(rate * 0.2 * 100) / 100;
            const overrideAmount =
              listingSubAgentRate && listingSubAgentRate > 0
                ? Math.round(dto.sourceAmount * (listingSubAgentRate / 100) * 100) / 100
                : Math.round(commissionAmount * 0.2 * 100) / 100;

            if (overrideAmount > 0) {
              principalOverrideCommission = await this.commissionRepo.create({
                referralId: referral.id,
                referringPmId: referringProfile.parentProfile.pmId,
                listingId: referral.listingId,
                sourceTransactionId: dto.sourceTransactionId ?? null,
                transactionReference: overrideTxRef,
                commissionType: 'PERCENTAGE',
                sourceAmount: dto.sourceAmount,
                commissionRate: overrideRate,
                commissionAmount: overrideAmount,
                currency: referral.listing?.currency || 'NGN',
                status: 'EARNED',
                notes: `Principal supervision override for sub-agent ${referringProfile.displayName || `#${referral.referringPmId}`}`,
                earnedAt: now,
              });
            }
          }
        }
      } catch (err: any) {
        this.logger.warn(`Failed to compute Principal override commission: ${err.message}`);
      }
    }

    // 7. Log Activity
    if (this.activityLogService) {
      try {
        await this.activityLogService.log({
          pmId: referral.referringPmId,
          ownerPmId: referral.referringPmId,
          employeeId: actor?.isEmployee ? actor.employeeId : undefined,
          action: 'ALLIANCE_REFERRAL_CONVERTED',
          entityType: 'ALLIANCE_COMMISSION',
          entityId: String(commission.id),
          description: `Alliance referral converted for client ${referral.clientName}`,
          metadata: {
            referralUuid: referral.uuid,
            listingId: referral.listingId,
            sourceAmount: dto.sourceAmount,
            commissionAmount,
            rate,
          },
        });
      } catch (err: any) {
        this.logger.warn(`Failed to write activity log: ${err.message}`);
      }
    }

    // 8. Notify Matched User / Client if exists
    if (this.notificationService && referral.matchedUserId) {
      try {
        await this.notificationService.notifyUser(referral.matchedUserId, {
          type: 'SYSTEM',
          title: 'Transaction Confirmed!',
          message: `Your transaction on "${referral.listing?.title || 'Alliance Property'}" has been successfully completed and confirmed.`,
          data: {
            referral_uuid: referral.uuid,
            listing_uuid: referral.listing?.uuid || '',
          },
        });
      } catch (err: any) {
        this.logger.warn(`Failed to dispatch user notification: ${err.message}`);
      }
    }

    return {
      referral: updatedReferral,
      commission,
      principalOverrideCommission,
      isNew: true,
    };
  }
}
