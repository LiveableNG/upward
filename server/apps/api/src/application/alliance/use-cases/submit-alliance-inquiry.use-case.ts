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
import { SubmitAllianceInquiryDto } from '../dtos/alliance-public-marketplace.dto';
import { NotificationService } from '../../../shared/infrastructure/common/notification.service';
import { EmailService } from '../../../shared/infrastructure/email/email.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ActivityLogService } from '../../../shared/application/activity-log.service';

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
  ): Promise<{ success: boolean; message: string; referralUuid?: string }> {
    let listing = await this.listingRepo.findPublicByUuid(listingUuid);
    if (!listing && dto.referralToken && dto.referralToken.trim().length > 0) {
      const referral = await this.referralRepo.findByShareToken(dto.referralToken.trim());
      if (referral && referral.status === 'ACTIVE' && referral.listing?.uuid === listingUuid) {
        listing = await this.listingRepo.findPublicByUuid(listingUuid, true);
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

    const normalizedEmail = this.normalizeEmail(dto.clientEmail);
    const normalizedPhone = this.normalizePhone(dto.clientPhone);

    let clientIdentityKey: string;
    if (userId) {
      clientIdentityKey = `usr:${userId}`;
    } else if (normalizedEmail) {
      clientIdentityKey = `email:${normalizedEmail}`;
    } else {
      clientIdentityKey = `phone:${normalizedPhone}`;
    }

    let referralUuid: string | undefined;
    let notifiedReferringPmId: number | undefined;

    // Handle referral context if token is provided
    if (dto.referralToken && dto.referralToken.trim().length > 0) {
      const referral = await this.referralRepo.findByShareToken(dto.referralToken.trim());
      if (referral && referral.listingId === listing.id && referral.status === 'ACTIVE') {
        referralUuid = referral.uuid;

        // Progress stage to CONTACTED if currently NEW
        const updateData: any = {};
        if (referral.stage === 'NEW') {
          updateData.stage = 'CONTACTED';
        }
        if (userId && !referral.matchedUserId) {
          updateData.matchedUserId = userId;
        }
        if (dto.message && dto.message.trim().length > 0) {
          const prevNotes = referral.notes ? `${referral.notes}\n\n` : '';
          updateData.notes = `${prevNotes}[Client Inquiry]: ${dto.message.trim()}`;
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
              message: dto.message,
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
            message: dto.message?.trim() ?? null,
            referralUuid: referral.uuid,
          });
        }
      }
    }

    // Direct Marketplace Inquiry (no referral token) -> Create/Update direct lead for listing owner PM
    if (!referralUuid && listing.pmId) {
      const existingReferral = await this.referralRepo.findActiveReferral(listing.id, clientIdentityKey);
      if (existingReferral) {
        referralUuid = existingReferral.uuid;
        const updateData: any = {};
        if (existingReferral.stage === 'NEW') {
          updateData.stage = 'CONTACTED';
        }
        if (userId && !existingReferral.matchedUserId) {
          updateData.matchedUserId = userId;
        }
        if (dto.message && dto.message.trim().length > 0) {
          const prevNotes = existingReferral.notes ? `${existingReferral.notes}\n\n` : '';
          updateData.notes = `${prevNotes}[Marketplace Inquiry]: ${dto.message.trim()}`;
        }
        if (Object.keys(updateData).length > 0) {
          await this.referralRepo.update(existingReferral.id, updateData);
        }
      } else {
        const shareToken = randomUUID();
        const created = await this.referralRepo.create({
          listingId: listing.id,
          referringPmId: listing.pmId,
          matchedUserId: userId ?? null,
          clientIdentityKey,
          clientName: dto.clientName.trim(),
          clientEmail: dto.clientEmail?.trim() ?? null,
          clientPhone: dto.clientPhone?.trim() ?? null,
          clientNormalizedEmail: normalizedEmail,
          clientNormalizedPhone: normalizedPhone,
          shareToken,
          status: 'ACTIVE',
          stage: 'CONTACTED',
          notes: dto.message?.trim() ? `[Direct Inquiry]: ${dto.message.trim()}` : 'Direct Marketplace Inquiry',
        });
        referralUuid = created.uuid;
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

    return {
      success: true,
      message: 'Your inquiry has been successfully sent to the property manager.',
      referralUuid,
    };
  }
}
