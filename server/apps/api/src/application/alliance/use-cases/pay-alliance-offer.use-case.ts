/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository';
import { PayAllianceOfferDto } from '../dtos/alliance-offer.dto';

@Injectable()
export class PayAllianceOfferUseCase {
  private readonly logger = new Logger(PayAllianceOfferUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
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
   * Verifies real Paystack Total Package payment and atomically executes full Upward PM onboarding:
   * 1. Verifies Paystack transaction reference (`status === 'success'` and amount >= totalPackageAmount).
   * 2. Creates upward_user_property (so home appears in tenant's `My Home` & enables future permanent DVA).
   * 3. Creates/links upward_pm_tenant & flips upward_pm_unit VACANT -> OCCUPIED with pure baseRent + moveInDate.
   * 4. Marks upward_payment_request PAID, upward_alliance_offer PAID, upward_alliance_referral CONVERTED.
   * 5. Archives signed contract into upward_pm_sent_document vault & credits immutable EARNED commission.
   * 6. Auto-archives the filled Alliance listing.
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

    const paymentReference = dto.paymentReference?.trim();
    if (!paymentReference) {
      throw new BadRequestException(
        'Payment reference is required. Complete Paystack checkout first.',
      );
    }

    // Verify real payment with Paystack gateway (never mock!)
    const verification = await this.paymentGateway.verifyTransaction(paymentReference);
    if (!verification || !verification.status) {
      throw new BadRequestException(
        'Payment has not been confirmed by Paystack yet. Please complete transfer or try again.',
      );
    }
    if (Number(verification.amount || 0) + 1 < Number(offer.totalPackageAmount)) {
      throw new BadRequestException(
        `Verified payment amount (${verification.amount}) is less than the Total Package (${offer.totalPackageAmount}). Partial payments are not allowed.`,
      );
    }

    const principalProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: offer.principalPmId },
      select: { source: true },
    });
    const isGoodTenants = principalProfile?.source === 'GOOD_TENANTS';
    const now = new Date();
    const rentStartDate = offer.moveInDate ? new Date(offer.moveInDate) : now;
    const durationMonths = Number(offer.tenancyDurationMonths || 12);
    const rentEndDate = new Date(rentStartDate);
    rentEndDate.setMonth(rentEndDate.getMonth() + durationMonths);
    rentEndDate.setDate(rentEndDate.getDate() - 1);

    const firstName =
      this.safeDecrypt(user.firstName) || referral.clientName.split(' ')[0] || 'Tenant';
    const lastName =
      this.safeDecrypt(user.lastName) ||
      referral.clientName.split(' ').slice(1).join(' ') ||
      '';

    const result = await this.prisma.$transaction(async (tx: any) => {
      let onboardedTenantId: number | null = null;
      let userPropertyId: number | null = null;
      let sentDocumentId: number | null = null;
      let handoverStatus: string = isGoodTenants ? 'GT_PENDING' : 'ONBOARDED';

      // Full Upward PM Auto-Onboarding: upward_user_property + upward_pm_tenant + upward_pm_unit
      if (!isGoodTenants && referral.listing.targetUnitId) {
        // 1. Create upward_user_property so home immediately appears in tenant's `My Home`
        const userProp = await tx.upward_user_property.create({
          data: {
            userId: user.id,
            pmId: offer.principalPmId,
            pmUnitId: referral.listing.targetUnitId,
            rentAmount: offer.baseRent,
            currency: offer.currency || 'NGN',
            rentStartDate,
            rentEndDate,
            isVerified: true,
            verificationStatus: 'VERIFIED',
            amountPaid: offer.baseRent,
            amountRemaining: 0,
            isFirstRent: true,
            initialAmountPaid: offer.baseRent,
            leaseYears: Math.max(1, Math.round(durationMonths / 12)),
            rentType: durationMonths === 6 ? 'Biannually' : 'Annually',
          },
          select: { id: true, uuid: true },
        });
        userPropertyId = userProp.id;

        // 2. Create or find upward_pm_tenant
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

        // 3. Flip upward_pm_unit VACANT -> OCCUPIED with pure baseRent + synced userPropertyUuid
        await tx.upward_pm_unit.update({
          where: { id: referral.listing.targetUnitId },
          data: {
            tenantId: pmTenant.id,
            userPropertyUuid: userProp.uuid,
            isSynced: true,
            status: 'OCCUPIED',
            rentAmount: offer.baseRent,
            rentStartDate,
            rentDueDate: rentEndDate,
          },
        });
      } else if (!isGoodTenants) {
        handoverStatus = 'MANUAL_ONBOARDING_PENDING';
      }

      // 4. Mark linked upward_payment_request PAID (syncs Activity Center)
      if (offer.paymentRequestId) {
        await tx.upward_payment_request.update({
          where: { id: offer.paymentRequestId },
          data: {
            status: 'PAID',
            amountPaid: offer.totalPackageAmount,
            paidAt: now,
            reference: paymentReference,
            ...(userPropertyId ? { userPropertyId } : {}),
          },
        });
      }

      // 5. Archive signed tenancy agreement into Upward PM document vault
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

      // 6. Update offer to PAID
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

      // 7. Mark referral CONVERTED
      await tx.upward_alliance_referral.update({
        where: { id: referral.id },
        data: {
          status: 'CONVERTED',
          stage: 'CONVERTED',
          convertedAt: now,
          matchedUserId: referral.matchedUserId ?? user.id,
        },
      });

      // 8. Create immutable Commission record strictly for referringPmId (if commission > 0)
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
            notes: `Auto-settled from Paystack Total Package payment (${paymentReference})`,
            earnedAt: now,
          },
        });
      }

      // 9. Auto-archive the filled Alliance listing
      await tx.upward_alliance_listing.update({
        where: { id: referral.listing.id },
        data: {
          status: 'ARCHIVED',
        },
      });

      return { offer: updatedOffer, commission, handoverStatus, userPropertyId };
    });

    this.logger.log(
      `Verified Paystack Total Package (${paymentReference}) for referral=${referralUuid}, handover=${result.handoverStatus}`,
    );

    return {
      ...result,
      alreadyPaid: false,
    };
  }
}
