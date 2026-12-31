import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceListingRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository';
import { SubmitAllianceInquiryDto } from '../dtos/alliance-public-marketplace.dto';
import { NotificationService } from '../../../shared/infrastructure/common/notification.service';
import { EmailService } from '../../../shared/infrastructure/email/email.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';
import { autoGenerateStage1OfferIfConfigured } from '../utils/alliance-stage1-offer.util';
import {
  assertNoShortletOverlap,
  formatShortletDateLabel,
  parseShortletDates,
  sanitizeShortletConfig,
} from '../utils/alliance-shortlet.util';
import { buildAllianceDealPath } from '../utils/alliance-url.util';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class SubmitAllianceInquiryUseCase {
  private readonly logger = new Logger(SubmitAllianceInquiryUseCase.name);

  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly activityLogService?: ActivityLogService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly encryption?: EncryptionService,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly userRepo?: UserRepository,
    @Optional()
    private readonly s3Service?: S3Service,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private maskEmail(email?: string | null): string | null {
    if (!email || !email.includes('@')) return null;
    const [local, domain] = email.split('@');
    if (!local || !domain) return '***';
    return `${local.slice(0, 2)}***@${domain}`;
  }

  private maskPhone(phone?: string | null): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\s+/g, '');
    if (digits.length <= 4) return '****';
    return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
  }

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    if (!this.encryption) return value;
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  private async notifyPmOfInquiry(params: {
    pmId: number;
    role: 'LISTING_OWNER' | 'REFERRING_PM';
    listingTitle: string;
    clientName: string;
    clientEmail?: string | null;
    clientPhone?: string | null;
    message?: string | null;
    referralUuid?: string;
  }): Promise<void> {
    const title =
      params.role === 'REFERRING_PM'
        ? 'New Inquiry on Your Referral'
        : 'New Alliance Listing Inquiry';

    const notificationMessage =
      params.role === 'REFERRING_PM'
        ? `${params.clientName} sent an inquiry on your referred listing "${params.listingTitle}".`
        : `${params.clientName} expressed interest in your listing "${params.listingTitle}".`;

    // 1. In-app PM notification
    if (this.prisma) {
      try {
        await (this.prisma as any).upward_pm_notification.create({
          data: {
            pmId: params.pmId,
            title,
            message: notificationMessage,
            type: 'ALLIANCE_INQUIRY',
            isPopup: false,
            url: '/referrals',
          },
        });
      } catch (err) {
        this.logger.warn(`Failed to create PM in-app notification for PM ${params.pmId}`, err);
      }
    }

    // 2. Email notification to PM (prefer Alliance profile email for federated GT accounts)
    if (this.prisma && this.emailService) {
      try {
        const [allianceProfile, pm] = await Promise.all([
          (this.prisma as any).upward_alliance_pm_profile.findUnique({
            where: { pmId: params.pmId },
            select: { email: true, displayName: true, companyName: true },
          }),
          this.prisma.upward_property_manager.findUnique({
            where: { id: params.pmId },
            select: { email: true, firstName: true, lastName: true, businessName: true },
          }),
        ]);
        const pmEmail = allianceProfile?.email || this.safeDecrypt(pm?.email);
        if (pmEmail && pmEmail.includes('@')) {
          const pmName =
            allianceProfile?.companyName ||
            allianceProfile?.displayName ||
            this.safeDecrypt(pm?.businessName) ||
            `${this.safeDecrypt(pm?.firstName) ?? ''} ${this.safeDecrypt(pm?.lastName) ?? ''}`.trim() ||
            'Property Manager';

          const safePmName = this.escapeHtml(pmName);
          const safeClientName = this.escapeHtml(params.clientName);
          const safeListingTitle = this.escapeHtml(params.listingTitle);
          const safeMessage = params.message ? this.escapeHtml(params.message) : null;
          const contactParts = [params.clientEmail, params.clientPhone].filter(Boolean);
          const safeContact = this.escapeHtml(contactParts.join(' • ') || 'Not provided');

          await this.emailService.sendEmailWithRetry({
            email: pmEmail,
            subject: `${title}: ${params.listingTitle}`,
            html: `
              <div style="font-family: Arial, sans-serif; color: #1e293b; padding: 20px; max-width: 600px;">
                <h2 style="color: #0f172a; margin-bottom: 8px;">Hello ${safePmName},</h2>
                <p>${this.escapeHtml(notificationMessage)}</p>
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 16px 0;">
                  <p style="margin: 4px 0;"><strong>Listing:</strong> ${safeListingTitle}</p>
                  <p style="margin: 4px 0;"><strong>Prospect:</strong> ${safeClientName}</p>
                  <p style="margin: 4px 0;"><strong>Contact:</strong> ${safeContact}</p>
                  ${safeMessage ? `<p style="margin: 12px 0 4px;"><strong>Message:</strong><br/>${safeMessage}</p>` : ''}
                </div>
                <p style="font-size: 13px; color: #64748b;">
                  Log in to your Upward Alliance dashboard to follow up and update the lead stage.
                </p>
              </div>
            `,
            text: `Hello ${pmName},\n\n${notificationMessage}\n\nListing: ${params.listingTitle}\nProspect: ${params.clientName}\nContact: ${contactParts.join(' / ') || 'Not provided'}${params.message ? `\nMessage: ${params.message}` : ''}`,
            type: 'SYSTEM_ALERT',
          });
        }
      } catch (err) {
        this.logger.warn(`Failed to send Alliance inquiry email to PM ${params.pmId}`, err);
      }
    }
  }

  private normalizeEmail(email?: string): string | null {
    if (!email) return null;
    const trimmed = email.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : null;
  }

  private normalizePhone(phone?: string): string | null {
    if (!phone) return null;
    let cleaned = phone.trim().replace(/\s+/g, '');
    if (!cleaned) return null;

    if (!cleaned.startsWith('+')) {
      if (cleaned.startsWith('0') && cleaned.length === 11) {
        cleaned = '+234' + cleaned.substring(1);
      } else if (cleaned.length === 10) {
        cleaned = '+234' + cleaned;
      }
    }
    return cleaned;
  }

  async execute(
    listingUuid: string,
    dto: SubmitAllianceInquiryDto,
    userId?: number,
  ): Promise<{
    success: boolean;
    message: string;
    referralUuid?: string;
    offerGenerated?: boolean;
    instantBook?: boolean;
    emailLinkSent?: boolean;
    dealToken?: string | null;
    dealUrl?: string | null;
  }> {
    const rawToken = dto.referralToken?.trim() || '';
    const isOpenAgentToken = rawToken.startsWith('agt_');
    let openAgentProfile: { id: number; pmId: number } | null = null;

    if (isOpenAgentToken && this.prisma) {
      const agentProfileUuid = rawToken.slice(4).trim();
      if (agentProfileUuid) {
        openAgentProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
          where: { uuid: agentProfileUuid },
          select: { id: true, pmId: true },
        });
      }
    }

    let listing = await this.listingRepo.findPublicByUuid(listingUuid);
    if (!listing && rawToken.length > 0) {
      if (isOpenAgentToken && openAgentProfile && this.prisma) {
        const candidate = await this.listingRepo.findPublicByUuid(listingUuid, true);
        if (candidate) {
          let eligible = candidate.pmId === openAgentProfile.pmId;
          if (!eligible) {
            const teamIds = await getAgencyTeamPmIdsForSubAgent(
              this.prisma,
              openAgentProfile.pmId,
            );
            eligible = teamIds.includes(candidate.pmId);
          }
          if (!eligible) {
            const sharedAccess = await (this.prisma as any).upward_alliance_share_collection_item.findFirst({
              where: {
                listingId: candidate.id,
                collection: {
                  audience: 'PM',
                  isActive: true,
                  OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                  events: { some: { viewerProfileId: openAgentProfile.id } },
                },
              },
              select: { id: true },
            });
            eligible = Boolean(sharedAccess);
          }
          if (eligible) {
            listing = candidate;
          }
        }
      } else if (!isOpenAgentToken) {
        const referral = await this.referralRepo.findByShareToken(rawToken);
        if (referral && referral.status === 'ACTIVE' && referral.listing?.uuid === listingUuid) {
          listing = await this.listingRepo.findPublicByUuid(listingUuid, true);
        }
      }
    }
    if (!listing) {
      throw new NotFoundException('Alliance listing not found or is no longer available');
    }

    if (!dto.clientName || dto.clientName.trim().length === 0) {
      throw new BadRequestException('Client name is required');
    }

    if (!dto.clientEmail && !dto.clientPhone) {
      throw new BadRequestException('Please provide a contact email or phone number');
    }

    const isShortlet = listing.intent === 'SHORTLET';
    const isSale = listing.intent === 'SALE';
    let bookingOptions:
      | { checkInDate: Date; checkOutDate: Date; nightsCount: number; guestsCount: number }
      | undefined;

    if (isShortlet) {
      const parsed = parseShortletDates(dto.checkInDate, dto.checkOutDate);
      const shortletCfg = sanitizeShortletConfig(listing.shortletConfig);
      if (parsed.nightsCount < shortletCfg.minNights) {
        throw new BadRequestException(
          `Minimum stay for this shortlet is ${shortletCfg.minNights} night${shortletCfg.minNights > 1 ? 's' : ''}.`,
        );
      }
      const guestsCount = Math.max(1, Number(dto.guestsCount || 1));
      if (guestsCount > shortletCfg.maxGuests) {
        throw new BadRequestException(
          `Maximum ${shortletCfg.maxGuests} guest${shortletCfg.maxGuests > 1 ? 's' : ''} allowed for this shortlet.`,
        );
      }
      if (this.prisma) {
        await assertNoShortletOverlap(
          this.prisma,
          listing.id,
          parsed.checkInDate,
          parsed.checkOutDate,
          undefined,
          listing.shortletConfig,
        );
      }
      bookingOptions = {
        checkInDate: parsed.checkInDate,
        checkOutDate: parsed.checkOutDate,
        nightsCount: parsed.nightsCount,
        guestsCount,
      };
    }

    const defaultMsg = isShortlet
      ? `Shortlet booking request (${formatShortletDateLabel(bookingOptions!.checkInDate)} to ${formatShortletDateLabel(bookingOptions!.checkOutDate)}, ${bookingOptions!.nightsCount} night${bookingOptions!.nightsCount > 1 ? 's' : ''}, ${bookingOptions!.guestsCount} guest${bookingOptions!.guestsCount > 1 ? 's' : ''}).`
      : isSale
        ? 'I am interested in purchasing this property and would like to arrange an inspection.'
        : 'I am interested in this apartment and would like to proceed.';
    const staySuffix =
      isShortlet && bookingOptions
        ? `\nCheck-in: ${formatShortletDateLabel(bookingOptions.checkInDate)} | Check-out: ${formatShortletDateLabel(bookingOptions.checkOutDate)} | ${bookingOptions.nightsCount} night${bookingOptions.nightsCount > 1 ? 's' : ''} | ${bookingOptions.guestsCount} guest${bookingOptions.guestsCount > 1 ? 's' : ''}`
        : '';
    const inquiryMessage = dto.message?.trim()
      ? `${dto.message.trim()}${staySuffix}`
      : defaultMsg;
    const normalizedEmail = this.normalizeEmail(dto.clientEmail);
    const normalizedPhone = this.normalizePhone(dto.clientPhone);

    // Resolve existing Upward user when guest submits email or phone so attribution & identity key stay canonical
    let resolvedUserId: number | undefined = userId;
    if (!resolvedUserId && this.userRepo) {
      try {
        let matchedUser = normalizedEmail
          ? await this.userRepo.findByEmail(normalizedEmail)
          : null;
        if (!matchedUser && normalizedPhone) {
          matchedUser = await this.userRepo.findByPhone(normalizedPhone);
        }
        if (matchedUser && !matchedUser.email?.endsWith('@upward.com')) {
          resolvedUserId = matchedUser.id;
        }
      } catch (err) {
        this.logger.warn('Failed to match existing Upward user for inquiry', err);
      }
    }

    let clientIdentityKey: string;
    if (resolvedUserId) {
      clientIdentityKey = `usr:${resolvedUserId}`;
    } else if (normalizedEmail) {
      clientIdentityKey = `email:${normalizedEmail}`;
    } else {
      clientIdentityKey = `phone:${normalizedPhone}`;
    }

    let referralIdForOffer: number | undefined;
    let referralUuid: string | undefined;
    let dealToken: string | undefined;
    let notifiedReferringPmId: number | undefined;

    // Handle 1-click open agent referral token (`agt_<agentProfileUuid>`)
    if (isOpenAgentToken && openAgentProfile?.pmId) {
      const existingReferral = await this.referralRepo.findActiveReferral(
        listing.id,
        clientIdentityKey,
      );
      if (existingReferral) {
        // First-click exclusivity: keep original referring agent and advance stage
        referralIdForOffer = existingReferral.id;
        referralUuid = existingReferral.uuid;
        dealToken = existingReferral.shareToken;
        notifiedReferringPmId = existingReferral.referringPmId;
        const updateData: any = {};
        if (existingReferral.stage === 'NEW' || existingReferral.stage === 'CONTACTED') {
          updateData.stage = 'INTERESTED';
        }
        if (resolvedUserId && !existingReferral.matchedUserId) {
          updateData.matchedUserId = resolvedUserId;
        }
        const prevNotes = existingReferral.notes ? `${existingReferral.notes}\n\n` : '';
        updateData.notes = `${prevNotes}[Client Inquiry]: ${inquiryMessage}`;
        await this.referralRepo.update(existingReferral.id, updateData);
      } else {
        const newShareToken = randomUUID();
        const created = await this.referralRepo.create({
          listingId: listing.id,
          referringPmId: openAgentProfile.pmId,
          matchedUserId: resolvedUserId ?? null,
          clientIdentityKey,
          clientName: dto.clientName.trim(),
          clientEmail: dto.clientEmail?.trim() ?? null,
          clientPhone: dto.clientPhone?.trim() ?? null,
          clientNormalizedEmail: normalizedEmail,
          clientNormalizedPhone: normalizedPhone,
          shareToken: newShareToken,
          status: 'ACTIVE',
          stage: 'INTERESTED',
          notes: `[Referral Link Inquiry]: ${inquiryMessage}`,
        });
        referralIdForOffer = created.id;
        referralUuid = created.uuid;
        dealToken = created.shareToken || newShareToken;
        notifiedReferringPmId = openAgentProfile.pmId;

        if (this.activityLogService) {
          await this.activityLogService
            .log({
              pmId: openAgentProfile.pmId,
              ownerPmId: openAgentProfile.pmId,
              action: 'ALLIANCE_REFERRAL_INQUIRY_RECEIVED',
              entityType: 'ALLIANCE_REFERRAL',
              entityId: String(created.id),
              description: `Prospect ${dto.clientName.trim()} expressed interest via referral link for "${listing.title}"`,
              metadata: {
                listingUuid: listing.uuid,
                clientName: dto.clientName.trim(),
                referralToken: rawToken,
              },
            })
            .catch((err: any) =>
              this.logger.warn('Failed to log open referral link inquiry activity', err),
            );
        }
      }

      if (notifiedReferringPmId) {
        await this.notifyPmOfInquiry({
          pmId: notifiedReferringPmId,
          role: notifiedReferringPmId === listing.pmId ? 'LISTING_OWNER' : 'REFERRING_PM',
          listingTitle: listing.title,
          clientName: dto.clientName.trim(),
          clientEmail: dto.clientEmail?.trim() ?? null,
          clientPhone: dto.clientPhone?.trim() ?? null,
          message: inquiryMessage,
          referralUuid,
        });
      }
    }

    // Handle pre-registered referral context if token is provided
    if (!referralUuid && !isOpenAgentToken && rawToken.length > 0) {
      const referral = await this.referralRepo.findByShareToken(rawToken);
      if (referral && referral.listingId === listing.id && referral.status === 'ACTIVE') {
        referralIdForOffer = referral.id;
        referralUuid = referral.uuid;
        dealToken = referral.shareToken;

        // Progress stage to INTERESTED if currently NEW or CONTACTED
        const updateData: any = {};
        if (referral.stage === 'NEW' || referral.stage === 'CONTACTED') {
          updateData.stage = 'INTERESTED';
        }
        if (resolvedUserId && !referral.matchedUserId) {
          updateData.matchedUserId = resolvedUserId;
        }
        if (inquiryMessage) {
          const prevNotes = referral.notes ? `${referral.notes}\n\n` : '';
          updateData.notes = `${prevNotes}[Client Inquiry]: ${inquiryMessage}`;
        }
        if (Object.keys(updateData).length > 0) {
          await this.referralRepo.update(referral.id, updateData);
        }

        // Audit log
        if (this.activityLogService && referral.referringPmId) {
          await this.activityLogService.log({
            pmId: referral.referringPmId,
            ownerPmId: referral.referringPmId,
            action: 'ALLIANCE_REFERRAL_INQUIRY_RECEIVED',
            entityType: 'ALLIANCE_REFERRAL',
            entityId: String(referral.id),
            description: `Client ${dto.clientName} sent an inquiry for listing "${listing.title}"`,
            metadata: {
              listingUuid: listing.uuid,
              clientName: dto.clientName,
              clientEmail: dto.clientEmail,
              message: inquiryMessage,
            },
          }).catch((err: any) => this.logger.warn('Failed to log referral inquiry activity', err));
        }

        // Notify referring PM (if distinct from listing owner, owner is notified below; if same, notified once here)
        if (referral.referringPmId) {
          notifiedReferringPmId = referral.referringPmId;
          await this.notifyPmOfInquiry({
            pmId: referral.referringPmId,
            role: referral.referringPmId === listing.pmId ? 'LISTING_OWNER' : 'REFERRING_PM',
            listingTitle: listing.title,
            clientName: dto.clientName.trim(),
            clientEmail: dto.clientEmail?.trim() ?? null,
            clientPhone: dto.clientPhone?.trim() ?? null,
            message: inquiryMessage,
            referralUuid: referral.uuid,
          });
        }
      }
    }

    // Direct Marketplace Inquiry (no referral token) -> Create/Update direct lead for listing owner PM
    if (!referralUuid && listing.pmId) {
      const existingReferral = await this.referralRepo.findActiveReferral(listing.id, clientIdentityKey);
      if (existingReferral) {
        referralIdForOffer = existingReferral.id;
        referralUuid = existingReferral.uuid;
        dealToken = existingReferral.shareToken;
        const updateData: any = {};
        if (existingReferral.stage === 'NEW' || existingReferral.stage === 'CONTACTED') {
          updateData.stage = 'INTERESTED';
        }
        if (resolvedUserId && !existingReferral.matchedUserId) {
          updateData.matchedUserId = resolvedUserId;
        }
        if (inquiryMessage) {
          const prevNotes = existingReferral.notes ? `${existingReferral.notes}\n\n` : '';
          updateData.notes = `${prevNotes}[Marketplace Inquiry]: ${inquiryMessage}`;
        }
        if (Object.keys(updateData).length > 0) {
          await this.referralRepo.update(existingReferral.id, updateData);
        }
      } else {
        const shareToken = randomUUID();
        const created = await this.referralRepo.create({
          listingId: listing.id,
          referringPmId: listing.pmId,
          matchedUserId: resolvedUserId ?? null,
          clientIdentityKey,
          clientName: dto.clientName.trim(),
          clientEmail: dto.clientEmail?.trim() ?? null,
          clientPhone: dto.clientPhone?.trim() ?? null,
          clientNormalizedEmail: normalizedEmail,
          clientNormalizedPhone: normalizedPhone,
          shareToken,
          status: 'ACTIVE',
          stage: 'INTERESTED',
          notes: `[Direct Inquiry]: ${inquiryMessage}`,
        });
        referralIdForOffer = created.id;
        referralUuid = created.uuid;
        dealToken = created.shareToken || shareToken;
      }
    }

    // Stage-1 auto-offer generation when the listing defines upfront Total Package fees or contract template
    let offerGenerated = false;
    let instantBook = false;
    if (referralIdForOffer && this.prisma) {
      try {
        const autoOffer = await autoGenerateStage1OfferIfConfigured(
          this.prisma,
          referralIdForOffer,
          this.s3Service,
          bookingOptions,
        );
        offerGenerated = Boolean(autoOffer);
        instantBook = Boolean(autoOffer?.instantBook);
      } catch (err: any) {
        this.logger.warn(
          `Stage-1 auto offer generation skipped for referral ${referralUuid}: ${err?.message}`,
        );
      }
    }

    // Notify listing owner PM (and Principal if the listing was published by an approved sub-agent)
    if (listing.pmId) {
      const isExternalCoBrokerInquiry =
        Boolean(notifiedReferringPmId) && notifiedReferringPmId !== listing.pmId;

      // Anti-circumvention: mask raw prospect contact details in owner notifications for external co-broker leads
      let shouldMaskForOwner = false;
      let principalPmIdToNotify: number | null = null;

      if (this.prisma) {
        const ownerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
          where: { pmId: listing.pmId },
          select: {
            parentProfileId: true,
            subAgentStatus: true,
            parentProfile: { select: { pmId: true } },
          },
        });
        if (
          ownerProfile?.parentProfileId &&
          ownerProfile?.subAgentStatus === 'APPROVED' &&
          ownerProfile?.parentProfile?.pmId &&
          ownerProfile.parentProfile.pmId !== listing.pmId
        ) {
          principalPmIdToNotify = ownerProfile.parentProfile.pmId;
        }

        if (isExternalCoBrokerInquiry) {
          const refProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
            where: { pmId: notifiedReferringPmId },
            select: {
              parentProfileId: true,
              subAgentStatus: true,
              parentProfile: { select: { pmId: true } },
            },
          });
          const isSubAgentOfOwner =
            refProfile?.parentProfileId &&
            refProfile?.subAgentStatus === 'APPROVED' &&
            (refProfile.parentProfile?.pmId === listing.pmId ||
              (principalPmIdToNotify && refProfile.parentProfile?.pmId === principalPmIdToNotify));
          shouldMaskForOwner = !isSubAgentOfOwner;
        }
      }

      const ownerClientEmail = shouldMaskForOwner
        ? this.maskEmail(dto.clientEmail?.trim())
        : dto.clientEmail?.trim() ?? null;
      const ownerClientPhone = shouldMaskForOwner
        ? this.maskPhone(dto.clientPhone?.trim())
        : dto.clientPhone?.trim() ?? null;

      if (notifiedReferringPmId !== listing.pmId) {
        await this.notifyPmOfInquiry({
          pmId: listing.pmId,
          role: 'LISTING_OWNER',
          listingTitle: listing.title,
          clientName: dto.clientName.trim(),
          clientEmail: ownerClientEmail,
          clientPhone: ownerClientPhone,
          message: dto.message?.trim() ?? null,
          referralUuid,
        });
      }

      if (
        principalPmIdToNotify &&
        principalPmIdToNotify !== notifiedReferringPmId &&
        principalPmIdToNotify !== listing.pmId
      ) {
        await this.notifyPmOfInquiry({
          pmId: principalPmIdToNotify,
          role: 'LISTING_OWNER',
          listingTitle: listing.title,
          clientName: dto.clientName.trim(),
          clientEmail: ownerClientEmail,
          clientPhone: ownerClientPhone,
          message: dto.message?.trim() ?? null,
          referralUuid,
        });
      }
      if (this.activityLogService) {
        await this.activityLogService.log({
          pmId: listing.pmId,
          ownerPmId: listing.pmId,
          action: 'ALLIANCE_LISTING_INQUIRY_RECEIVED',
          entityType: 'ALLIANCE_LISTING',
          entityId: String(listing.id),
          description: `Received client inquiry for listing "${listing.title}" from ${dto.clientName}`,
          metadata: {
            clientName: dto.clientName,
            clientEmail: dto.clientEmail,
            clientPhone: dto.clientPhone,
            message: dto.message,
            referralUuid,
          },
        }).catch((err: any) => this.logger.warn('Failed to log listing inquiry activity', err));
      }
    }

    // Send branded Upward Pay confirmation email with Deal Room link
    if (normalizedEmail && dealToken && this.allianceNotifications) {
      try {
        const dealPath = buildAllianceDealPath(dealToken);
        const safeName = this.escapeHtml(dto.clientName.trim());
        const safeTitle = this.escapeHtml(listing.title);
        const bodyHtml = isShortlet && bookingOptions
          ? instantBook
            ? `<p>Hi <strong>${safeName}</strong>,</p><p>Great news — <strong>${safeTitle}</strong> is available for <strong>${formatShortletDateLabel(bookingOptions.checkInDate)} to ${formatShortletDateLabel(bookingOptions.checkOutDate)}</strong> (${bookingOptions.nightsCount} night${bookingOptions.nightsCount > 1 ? 's' : ''}). Review the stay breakdown and complete payment in your Booking Room to confirm your stay immediately.</p>`
            : `<p>Hi <strong>${safeName}</strong>,</p><p>Thanks for your booking request for <strong>${safeTitle}</strong> (${formatShortletDateLabel(bookingOptions.checkInDate)} to ${formatShortletDateLabel(bookingOptions.checkOutDate)}, ${bookingOptions.nightsCount} night${bookingOptions.nightsCount > 1 ? 's' : ''}). Your stay summary is ready in your Booking Room. We will notify you as soon as the host confirms availability.</p>`
          : isSale
            ? `<p>Hi <strong>${safeName}</strong>,</p><p>Thanks for your interest in purchasing <strong>${safeTitle}</strong>. ${offerGenerated ? 'Your offer breakdown and agreement preview are ready in your Deal Room.' : 'The property manager has received your details and will follow up shortly.'}</p>`
            : offerGenerated
              ? `<p>Hi <strong>${safeName}</strong>,</p><p>Thanks for your interest in <strong>${safeTitle}</strong>. Your Total Package breakdown and tenancy agreement preview are ready in your Deal Room. We will notify you as soon as the property manager approves your application.</p>`
              : `<p>Hi <strong>${safeName}</strong>,</p><p>Thanks for your interest in <strong>${safeTitle}</strong>. The property manager has received your details and will follow up shortly.</p>`;
        const emailTitle = isShortlet
          ? instantBook
            ? 'Complete Your Shortlet Booking'
            : 'Booking Request Received'
          : 'Interest Received';
        const ctaLabel = isShortlet
          ? instantBook
            ? 'Complete Booking & Pay'
            : 'Open Booking Room'
          : 'Open Deal Room';
        await this.allianceNotifications.notifyTenant({
          userId: resolvedUserId ?? null,
          guestEmail: normalizedEmail,
          title: emailTitle,
          message: `Your inquiry for "${listing.title}" has been received.`,
          type: 'ALLIANCE_INQUIRY_CONFIRMATION',
          url: dealPath,
          inApp: false,
          push: false,
          email: {
            subject: isShortlet
              ? instantBook
                ? `Complete your stay at ${listing.title}`
                : `Booking request for ${listing.title}`
              : `Your inquiry for ${listing.title}`,
            heading: emailTitle,
            bodyHtml,
            ctaLabel,
            ctaUrl: dealPath,
          },
        });
      } catch (err) {
        this.logger.warn('Failed to send guest deal room confirmation email', err);
      }
    }

    // Only expose direct dealToken/dealUrl in the HTTP response to authenticated sessions.
    // Public/guest visitors MUST open the private link sent to their email inbox to verify email ownership.
    const isAuthenticatedCaller = Boolean(userId);
    const emailLinkSent = Boolean(normalizedEmail && dealToken);

    return {
      success: true,
      message: isAuthenticatedCaller
        ? instantBook
          ? 'Dates are available! Open your Booking Room to complete payment and lock your stay.'
          : 'Your inquiry has been successfully sent to the property manager.'
        : isShortlet
          ? 'We have sent your private Booking Room link to your email address.'
          : 'We have sent your private Deal Room link to your email address.',
      referralUuid,
      offerGenerated,
      instantBook,
      emailLinkSent,
      dealToken: isAuthenticatedCaller ? (dealToken ?? null) : null,
      dealUrl: isAuthenticatedCaller && dealToken ? buildAllianceDealPath(dealToken) : null,
    };
  }
}
