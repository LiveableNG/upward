/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger, Optional } from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { EmailService } from '../../../shared/infrastructure/email/email.service';
import { RequestAllianceOtpDto } from '../dtos/alliance-onboarding.dto';

@Injectable()
export class RequestAllianceOtpUseCase {
  private readonly logger = new Logger(RequestAllianceOtpUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional()
    private readonly emailService?: EmailService,
  ) {}

  private hashLower(value: string): string {
    return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
  }

  private hashOtp(email: string, code: string): string {
    return createHash('sha256').update(`${email.trim().toLowerCase()}:${code}`).digest('hex');
  }

  private splitName(fullName?: string): { firstName: string; lastName: string } {
    const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: 'Alliance', lastName: 'Agent' };
    if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
    return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
  }

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  async execute(dto: RequestAllianceOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const displayName = dto.name?.trim() || undefined;
    const phone = dto.phone?.trim() || undefined;

    const code = String(randomInt(100000, 999999));
    const otpCodeHash = this.hashOtp(normalizedEmail, code);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const rawEmailHash = this.hashLower(normalizedEmail);
    const existingPm = await this.prisma.upward_property_manager.findUnique({
      where: { emailHash: rawEmailHash },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        businessName: true,
        profilePic: true,
        pmType: true,
      },
    });

    // Find existing Alliance profile by email or linked pmId
    let profile = await (this.prisma as any).upward_alliance_pm_profile.findFirst({
      where: existingPm
        ? { OR: [{ email: normalizedEmail }, { pmId: existingPm.id }] }
        : { email: normalizedEmail },
    });

    const pmFirstName = this.safeDecrypt(existingPm?.firstName) || '';
    const pmLastName = this.safeDecrypt(existingPm?.lastName) || '';
    const pmFullName = `${pmFirstName} ${pmLastName}`.trim() || undefined;
    const pmPhone = this.safeDecrypt(existingPm?.phone) || undefined;
    const pmCompanyName = this.safeDecrypt(existingPm?.businessName) || undefined;

    if (!profile) {
      let pmId: number;
      if (existingPm) {
        pmId = existingPm.id;
      } else {
        const { firstName, lastName } = this.splitName(displayName || normalizedEmail.split('@')[0]);
        const createdPm = await this.prisma.upward_property_manager.create({
          data: {
            email: this.encryption.encrypt(normalizedEmail),
            emailHash: rawEmailHash,
            passwordHash: 'ALLIANCE_DIRECT_OTP',
            firstName: this.encryption.encrypt(firstName),
            lastName: this.encryption.encrypt(lastName || 'Agent'),
            phone: phone ? this.encryption.encrypt(phone) : null,
            pmType: 'ALLIANCE_DIRECT_AGENT',
            isVerified: false,
          },
          select: { id: true },
        });
        pmId = createdPm.id;
      }

      // Unapproved Upward PMs signing in via web OTP start as ALLIANCE_DIRECT (UNVERIFIED)
      // so they can view shared listings & refer without bypassing admin Alliance approval.
      // Their existing PM name/phone/company are prefilled so they aren't asked again.
      profile = await (this.prisma as any).upward_alliance_pm_profile.upsert({
        where: { pmId },
        create: {
          pmId,
          source: 'ALLIANCE_DIRECT',
          displayName: displayName || pmFullName || null,
          email: normalizedEmail,
          phone: phone || pmPhone || null,
          companyName: pmCompanyName || null,
          avatarUrl: existingPm?.profilePic || null,
          isEnabled: true,
          enabledAt: new Date(),
          verificationStatus: 'UNVERIFIED',
          otpCodeHash,
          otpExpiresAt,
        },
        update: {
          email: normalizedEmail,
          ...(displayName || pmFullName ? { displayName: displayName || pmFullName } : {}),
          ...(phone || pmPhone ? { phone: phone || pmPhone } : {}),
          ...(pmCompanyName ? { companyName: pmCompanyName } : {}),
          otpCodeHash,
          otpExpiresAt,
        },
      });
    } else {
      await (this.prisma as any).upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          ...(!profile.email ? { email: normalizedEmail } : {}),
          ...(!profile.displayName && (displayName || pmFullName)
            ? { displayName: displayName || pmFullName }
            : {}),
          ...(!profile.phone && (phone || pmPhone) ? { phone: phone || pmPhone } : {}),
          ...(!profile.companyName && pmCompanyName ? { companyName: pmCompanyName } : {}),
          otpCodeHash,
          otpExpiresAt,
        },
      });
    }

    if (this.emailService) {
      try {
        await this.emailService.sendEmailWithRetry({
          email: normalizedEmail,
          subject: `${code} is your Upward Alliance sign-in code`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #0f172a; padding: 20px; max-width: 520px;">
              <h2>Sign in to Upward Alliance</h2>
              <p>Use the 6-digit code below to access shared listings and the Alliance network. This code expires in 10 minutes.</p>
              <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; padding: 16px 24px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; text-align: center; margin: 20px 0;">
                ${code}
              </div>
              <p style="font-size: 12px; color: #64748b;">If you did not request this code, you can safely ignore this email.</p>
            </div>
          `,
          text: `Your Upward Alliance sign-in code is: ${code}. It expires in 10 minutes.`,
          type: 'SYSTEM_ALERT',
        });
      } catch (err) {
        this.logger.warn(`Failed to send Alliance OTP email to ${normalizedEmail}`, err);
      }
    }

    const isDev = process.env.NODE_ENV !== 'production';
    if (isDev) {
      this.logger.log(`[DEV] Alliance OTP for ${normalizedEmail}: ${code}`);
    }

    return {
      sent: true,
      expiresInSeconds: 600,
      ...(isDev ? { devCode: code } : {}),
    };
  }
}
