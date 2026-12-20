/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PayAllianceOfferDto } from '../dtos/alliance-offer.dto';

@Injectable()
export class PayAllianceOfferUseCase {
  private readonly logger = new Logger(PayAllianceOfferUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  private hashLower(value: string): string {
    return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
  }

  /**
   * Completes Total Package payment for an Alliance Offer (idempotent):
   * 1. Marks offer PAID & referral CONVERTED.
   * 2. Creates immutable upward_alliance_commission (EARNED) strictly for referringPmId.
   * 3. For Upward PM listings with a canonical targetUnitId: auto-onboards tenant into
   *    upward_pm_tenant + upward_pm_unit (setting pure baseRent, status: OCCUPIED) and
   *    archives signed contract into upward_pm_sent_document vault.
   * 4. For GoodTenants listings: sets handoverStatus = 'GT_PENDING'.
   * 5. Auto-unpublishes/closes the filled Alliance listing.
   */
  async execute(
    referralUuid: string,
    dto: PayAllianceOfferDto,
    userIdentifier: number | string,
  ) {
    const userIdNum = Number(userIdentifier);
    const user = await this.prisma.upward_user.findFirst({
      where:
        Number.isInteger(userIdNum) && userIdNum > 0
          ? { id: userIdNum }
          : { uuid: String(userIdentifier) },
      select: {
        id: true,
        uuid: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      include: {
        listing: {
          select: {
            id: true,
            uuid: true,
            pmId: true,
            title: true,
            currency: true,
            targetUnitId: true,
            targetPropertyId: true,
            settlementAccountId: true,
            splitProfileId: true,
          },
        },
        offers: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
    if (!referral || !referral.listing) {
      throw new NotFoundException('Referral not found');
    }

    const userEmail = this.safeDecrypt(user.email)?.trim().toLowerCase() || null;
    const userPhone = this.safeDecrypt(user.phone)?.trim().replace(/\s+/g, '') || null;
    const isOwner =
      referral.matchedUserId === user.id ||
      (userEmail && referral.clientNormalizedEmail === userEmail) ||
      (userPhone && referral.clientNormalizedPhone === userPhone);

    if (!isOwner) {
      throw new ForbiddenException('You do not have permission to pay for this offer');
    }

    const offer = referral.offers?.[0];
    if (!offer) {
      throw new NotFoundException('No Total Package offer found for this referral');
    }
    if (offer.status === 'PAID') {
      return {
        offer,
        alreadyPaid: true,
      };
    }
    if (offer.status === 'DECLINED' || offer.status === 'EXPIRED') {
      throw new BadRequestException('This Total Package offer is no longer active');
    }
    if (offer.contractContent && offer.status !== 'SIGNED') {
      throw new BadRequestException(
        'Please review and sign the tenancy agreement before paying the Total Package.',
      );
    }

    const principalProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: offer.principalPmId },
      select: { source: true },
    });
    const isGoodTenants = principalProfile?.source === 'GOOD_TENANTS';
    const paymentReference = dto.paymentReference?.trim() || `ALP-${randomUUID().slice(0, 12).toUpperCase()}`;
    const now = new Date();
    const rentDueDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    const firstName = this.safeDecrypt(user.firstName) || referral.clientName.split(' ')[0] || 'Tenant';
    const lastName =
      this.safeDecrypt(user.lastName) ||
      referral.clientName.split(' ').slice(1).join(' ') ||
      '';

    const result = await this.prisma.$transaction(async (tx: any) => {
      let onboardedTenantId: number | null = null;
      let sentDocumentId: number | null = null;
      let handoverStatus: string = isGoodTenants ? 'GT_PENDING' : 'ONBOARDED';

      // Auto-onboard into Upward PM canonical unit if linked (using pure baseRent!)
      if (!isGoodTenants && referral.listing.targetUnitId) {
        const emailHash = userEmail ? this.hashLower(userEmail) : null;
        let pmTenant = emailHash
          ? await tx.upward_pm_tenant.findFirst({
              where: { pmId: offer.principalPmId, emailHash },
              select: { id: true },
            })
          : null;

        if (!pmTenant) {
          pmTenant = await tx.upward_pm_tenant.create({
            data: {
              pmId: offer.principalPmId,
              firstNameEncrypted: this.encryption.encrypt(firstName),
              firstNameSearch: firstName.toLowerCase(),
              lastNameEncrypted: this.encryption.encrypt(lastName || 'Tenant'),
              lastNameSearch: (lastName || 'tenant').toLowerCase(),
              emailEncrypted: userEmail ? this.encryption.encrypt(userEmail) : null,
              emailHash,
              phoneEncrypted: userPhone ? this.encryption.encrypt(userPhone) : null,
              phoneHash: userPhone ? this.hashLower(userPhone) : null,
              inviteStatus: 'ACCEPTED',
              inviteAcceptedAt: now,
            },
            select: { id: true },
          });
        }
        onboardedTenantId = pmTenant.id;

        // Attach tenant to canonical unit with PURE baseRent (never polluted with one-time fees)
        await tx.upward_pm_unit.update({
          where: { id: referral.listing.targetUnitId },
          data: {
            tenantId: pmTenant.id,
            status: 'OCCUPIED',
            rentAmount: offer.baseRent,
            rentStartDate: now,
            rentDueDate,
          },
        });
      } else if (!isGoodTenants) {
        handoverStatus = 'MANUAL_ONBOARDING_PENDING';
      }

      // Archive signed tenancy agreement into Upward PM document vault
      if (offer.contractContent) {
        const signedDoc = await tx.upward_pm_sent_document.create({
          data: {
            pmId: offer.principalPmId,
            tenantId: onboardedTenantId,
            unitId: referral.listing.targetUnitId ?? null,
            subject: offer.contractTitle || `Signed Tenancy Agreement — ${referral.listing.title}`,
            content: `${offer.contractContent}\n\n---\nElectronically signed by: ${offer.signedByName || `${firstName} ${lastName}`.trim()}\nSigned at: ${(offer.signedAt || now).toISOString()}\nPayment Reference: ${paymentReference}`,
            documentType: 'AGREEMENT',
            recipientName: `${firstName} ${lastName}`.trim(),
            recipientEmail: userEmail || referral.clientEmail || 'tenant@upward.ng',
            status: 'SIGNED',
            isVaultDocument: true,
          },
          select: { id: true },
        });
        sentDocumentId = signedDoc.id;
      }

      // Update offer to PAID
      const updatedOffer = await tx.upward_alliance_offer.update({
        where: { id: offer.id },
        data: {
          status: 'PAID',
          paidAt: now,
          paymentReference,
          sentDocumentId,
          handoverStatus,
        },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      });

      // Mark referral CONVERTED
      await tx.upward_alliance_referral.update({
        where: { id: referral.id },
        data: {
          status: 'CONVERTED',
          stage: 'CONVERTED',
          convertedAt: now,
          matchedUserId: referral.matchedUserId ?? user.id,
        },
      });

      // Create immutable Commission record strictly for referringPmId (if commission > 0)
      let commission = null;
      if (offer.commissionAmount > 0 && referral.referringPmId) {
        commission = await tx.upward_alliance_commission.create({
          data: {
            referralId: referral.id,
            referringPmId: referral.referringPmId,
            listingId: referral.listing.id,
            transactionReference: paymentReference,
            commissionType: 'FIXED',
            sourceAmount: offer.baseRent,
            commissionRate: offer.commissionAmount,
            commissionAmount: offer.commissionAmount,
            currency: offer.currency || 'NGN',
            status: 'EARNED',
            notes: `Auto-settled from Total Package payment (${paymentReference})`,
            earnedAt: now,
          },
        });
      }

      // Auto-unpublish/close the filled Alliance listing
      await tx.upward_alliance_listing.update({
        where: { id: referral.listing.id },
        data: {
          status: 'ARCHIVED',
        },
      });

      return { offer: updatedOffer, commission, handoverStatus };
    });

    this.logger.log(
      `Total Package paid (${paymentReference}) for referral=${referralUuid}, handover=${result.handoverStatus}`,
    );

    return {
      ...result,
      alreadyPaid: false,
    };
  }
}
