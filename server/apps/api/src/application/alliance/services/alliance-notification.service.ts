/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { EmailService } from '../../../shared/infrastructure/email/email.service';
import { NotificationService } from '../../../shared/infrastructure/common/notification.service';

export interface BrandedEmailContent {
  subject: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}

export interface NotifyAlliancePmPayload {
  title: string;
  message: string;
  /** Automatically prefixed with ALLIANCE_ if not already prefixed */
  type: string;
  url?: string;
  isPopup?: boolean;
  email?: BrandedEmailContent;
}

export interface NotifyTenantPayload {
  userId?: number | null;
  guestEmail?: string | null;
  title: string;
  message: string;
  type: string;
  url?: string;
  /** Default true: sends both in-app + FCM push. Set false for in-app only. */
  push?: boolean;
  /** Set false if another use case (e.g. SyncUnitToUpwardUseCase) already creates the in-app/push alert */
  inApp?: boolean;
  email?: BrandedEmailContent;
}

@Injectable()
export class AllianceNotificationService {
  private readonly logger = new Logger(AllianceNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private get allianceBaseUrl(): string {
    return (
      process.env.ALLIANCE_APP_URL ||
      process.env.ALLIANCE_FRONTEND_URL ||
      process.env.NEXT_PUBLIC_ALLIANCE_URL ||
      'http://localhost:3004'
    )
      .split(',')[0]!
      .trim()
      .replace(/\/+$/, '');
  }

  private get upwardPayBaseUrl(): string {
    return (
      process.env.FRONTEND_URL ||
      process.env.NEXT_PUBLIC_UPWARD_PAY_URL ||
      'http://localhost:3001'
    )
      .split(',')[0]!
      .trim()
      .replace(/\/+$/, '');
  }

  private safeDecrypt(value?: string | null): string {
    if (!value) return '';
    const trimmed = String(value).trim();
    if (!trimmed) return '';
    if (!trimmed.includes(':')) return trimmed;
    try {
      return this.encryption.decrypt(trimmed).trim();
    } catch {
      return trimmed;
    }
  }

  private resolveAbsoluteUrl(base: string, pathOrUrl?: string): string | undefined {
    if (!pathOrUrl) return undefined;
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    return `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  }

  private buildBrandedEmailHtml(
    brand: 'ALLIANCE' | 'UPWARD_PAY',
    content: BrandedEmailContent,
  ): string {
    const isAlliance = brand === 'ALLIANCE';
    const accent = isAlliance ? '#1B4332' : '#D97757';
    const brandTitle = isAlliance ? 'UPWARD ALLIANCE' : 'UPWARD';
    const brandSub = isAlliance ? 'Brokerage & Co-Listing Network' : 'by GoodTenants';
    const baseUrl = isAlliance ? this.allianceBaseUrl : this.upwardPayBaseUrl;
    const ctaHref = this.resolveAbsoluteUrl(baseUrl, content.ctaUrl);

    const ctaBlock =
      content.ctaLabel && ctaHref
        ? `<div style="margin: 28px 0 8px;">
            <a href="${ctaHref}" style="display: inline-block; background-color: ${accent}; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
              ${content.ctaLabel}
            </a>
          </div>`
        : '';

    const footnoteBlock = content.footnote
      ? `<p style="margin: 20px 0 0; font-size: 12px; color: #6B7280; line-height: 1.5;">${content.footnote}</p>`
      : '';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${content.subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8F9FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%">
    <tr>
      <td align="center" style="padding:36px 16px;">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;">
          <tr>
            <td style="height:4px;background-color:${accent};border-radius:14px 14px 0 0;"></td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;padding:36px 32px;border-radius:0 0 14px 14px;border:1px solid #E5E7EB;border-top:none;">
              <div style="margin-bottom:28px;">
                <span style="color:${accent};font-size:13px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;">${brandTitle}</span>
                <div style="color:#6B7280;font-size:12px;margin-top:3px;">${brandSub}</div>
              </div>
              <h2 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#111827;line-height:1.3;">${content.heading}</h2>
              <div style="color:#374151;font-size:15px;line-height:1.65;">
                ${content.bodyHtml}
              </div>
              ${ctaBlock}
              ${footnoteBlock}
              <hr style="border:none;border-top:1px solid #F3F4F6;margin:28px 0 16px;" />
              <div style="font-size:12px;color:#9CA3AF;">
                Sent automatically by ${isAlliance ? 'Upward Alliance' : 'Upward Pay'}. Please do not reply directly to this email.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  private async resolvePmEmail(pmId: number): Promise<string | null> {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId },
      select: { email: true },
    });
    if (profile?.email && String(profile.email).includes('@')) {
      return String(profile.email).trim().toLowerCase();
    }
    const pm = await this.prisma.upward_property_manager.findUnique({
      where: { id: pmId },
      select: { email: true },
    });
    const decrypted = this.safeDecrypt(pm?.email);
    return decrypted.includes('@') ? decrypted.toLowerCase() : null;
  }

  private async resolveUserEmail(userId: number): Promise<string | null> {
    const user = await this.prisma.upward_user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    const decrypted = this.safeDecrypt(user?.email);
    return decrypted.includes('@') ? decrypted.toLowerCase() : null;
  }

  /**
   * Sends an Alliance-scoped in-app notification (+ optional popup & branded Alliance email)
   * to a Principal, GoodTenants PM, Sub-Agent, or External Co-Broker.
   */
  async notifyPm(pmId: number, payload: NotifyAlliancePmPayload): Promise<void> {
    if (!pmId) return;
    const normalizedType = payload.type.startsWith('ALLIANCE_')
      ? payload.type
      : `ALLIANCE_${payload.type}`;

    try {
      await (this.prisma as any).upward_pm_notification.create({
        data: {
          pmId,
          employeeId: null,
          title: payload.title,
          message: payload.message,
          type: normalizedType,
          url: payload.url || '/referrals',
          isPopup: payload.isPopup === true,
          popupSeen: false,
          isRead: false,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to create Alliance PM notification for pmId=${pmId}: ${err?.message}`);
    }

    if (payload.email && this.emailService) {
      try {
        const email = await this.resolvePmEmail(pmId);
        if (email) {
          const html = this.buildBrandedEmailHtml('ALLIANCE', payload.email);
          await this.emailService.sendEmailWithRetry({
            email,
            subject: payload.email.subject,
            html,
            type: normalizedType,
            skipPmLookup: true,
          });
        }
      } catch (err: any) {
        this.logger.warn(`Failed to send Alliance email to pmId=${pmId}: ${err?.message}`);
      }
    }
  }

  /**
   * Sends an Upward Pay tenant notification (in-app + optional FCM push + optional branded Upward Pay email).
   */
  async notifyTenant(payload: NotifyTenantPayload): Promise<void> {
    const shouldInApp = payload.inApp !== false;
    const shouldPush = payload.push !== false;

    if (payload.userId && shouldInApp) {
      try {
        if (shouldPush && this.notificationService) {
          await this.notificationService.notifyUser(payload.userId, {
            title: payload.title,
            message: payload.message,
            type: payload.type,
            url: payload.url,
          });
        } else {
          await (this.prisma as any).upward_notification.create({
            data: {
              userId: payload.userId,
              title: payload.title,
              message: payload.message,
              type: payload.type,
              url: payload.url || '/dashboard/alliance?tab=deals',
              isRead: false,
            },
          });
        }
      } catch (err: any) {
        this.logger.warn(`Failed to notify tenant userId=${payload.userId}: ${err?.message}`);
      }
    }

    if (payload.email && this.emailService) {
      try {
        const email =
          (payload.userId ? await this.resolveUserEmail(payload.userId) : null) ||
          (payload.guestEmail && payload.guestEmail.includes('@')
            ? payload.guestEmail.trim().toLowerCase()
            : null);

        if (email) {
          const html = this.buildBrandedEmailHtml('UPWARD_PAY', payload.email);
          await this.emailService.sendEmailWithRetry({
            userId: payload.userId ? String(payload.userId) : undefined,
            email,
            subject: payload.email.subject,
            html,
            type: payload.type,
            skipPmLookup: true,
          });
        }
      } catch (err: any) {
        this.logger.warn(`Failed to send Upward Pay email: ${err?.message}`);
      }
    }
  }

  /**
   * Notifies all agents tracking a listing when it is archived or rented out
   * so they stop marketing a taken property.
   */
  async notifyListingTrackersArchived(
    listingId: number,
    listingTitle: string,
    reason: 'RENTED' | 'ARCHIVED' = 'ARCHIVED',
  ): Promise<void> {
    if (!listingId) return;
    try {
      const trackers = await (this.prisma as any).upward_alliance_listing_tracker.findMany({
        where: { listingId },
        select: { trackerPmId: true },
      });
      if (!trackers.length) return;

      const title =
        reason === 'RENTED' ? 'Tracked Listing Taken' : 'Tracked Listing Archived';
      const message =
        reason === 'RENTED'
          ? `"${listingTitle}" has been rented and is no longer available on Discover.`
          : `"${listingTitle}" was archived by the listing owner and is no longer active.`;

      await Promise.all(
        trackers.map((t: { trackerPmId: number }) =>
          this.notifyPm(t.trackerPmId, {
            title,
            message,
            type: 'ALLIANCE_TRACKED_LISTING_ARCHIVED',
            url: '/discover',
          }),
        ),
      );
    } catch (err: any) {
      this.logger.warn(
        `Failed to notify trackers for archived listingId=${listingId}: ${err?.message}`,
      );
    }
  }

  formatNaira(amount: number): string {
    return `₦${Math.round(Number(amount || 0)).toLocaleString('en-NG')}`;
  }
}
