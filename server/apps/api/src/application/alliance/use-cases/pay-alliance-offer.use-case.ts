/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository';
import { SyncUnitToUpwardUseCase } from '../../pm/use-cases/units/sync-unit.use-case';
import { buildAllianceTotalPackageSplits } from '../utils/alliance-settlement-splits.util';
import { PayAllianceOfferDto } from '../dtos/alliance-offer.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import {
  assertNoShortletOverlap,
  formatShortletDateLabel,
} from '../utils/alliance-shortlet.util';
import { OnboardAllianceTenantToGtUseCase } from './onboard-alliance-tenant-to-gt.use-case';

@Injectable()
export class PayAllianceOfferUseCase {
  private readonly logger = new Logger(PayAllianceOfferUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
    private readonly syncUnitToUpwardUseCase: SyncUnitToUpwardUseCase,
    @Optional()
    private readonly s3Service?: S3Service,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
    @Optional()
    private readonly onboardAllianceTenantToGtUseCase?: OnboardAllianceTenantToGtUseCase,
  ) {}

  private isS3DocumentKey(content?: string | null): boolean {
    if (!content) return false;
    const trimmed = content.trim();
    return (
      !trimmed.includes('\n') &&
      !trimmed.startsWith('<') &&
      (trimmed.startsWith('pm-docs/') || /\.(html|pdf)$/i.test(trimmed))
    );
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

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
            intent: true,
            shortletConfig: true,
            titleDocumentType: true,
            status: true,
            currency: true,
            targetUnitId: true,
            targetPropertyId: true,
            settlementAccountId: true,
            splitProfileId: true,
            address: true,
            city: true,
            state: true,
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
    if (referral.listing.status === 'ARCHIVED') {
      throw new BadRequestException('This listing is no longer available.');
    }
    if (referral.status === 'CLOSED' || referral.status === 'LOST' || referral.stage === 'LOST') {
      throw new BadRequestException('This inquiry has been closed and is no longer active.');
    }
    if (offer.status === 'PENDING_APPROVAL') {
      throw new BadRequestException(
        'This offer is awaiting Property Manager approval before signing or payment.',
      );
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

    const listingIntent: string = referral.listing.intent || 'RENT';
    const isShortlet = listingIntent === 'SHORTLET';
    const isSale = listingIntent === 'SALE';
    const isRent = !isShortlet && !isSale;

    if (isShortlet && offer.checkInDate && offer.checkOutDate) {
      await assertNoShortletOverlap(
        this.prisma,
        referral.listing.id,
        new Date(offer.checkInDate),
        new Date(offer.checkOutDate),
        offer.id,
        referral.listing.shortletConfig,
      );
    }

    const principalProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: offer.principalPmId },
      select: {
        source: true,
        externalPmId: true,
        externalCompanyId: true,
        companyName: true,
        displayName: true,
      },
    });
    const isGoodTenants = principalProfile?.source === 'GOOD_TENANTS';
    const now = new Date();
    const rentStartDate =
      isShortlet && offer.checkInDate
        ? new Date(offer.checkInDate)
        : offer.moveInDate
          ? new Date(offer.moveInDate)
          : now;
    const durationMonths = Number(offer.tenancyDurationMonths || 12);
    const rentEndDate =
      isShortlet && offer.checkOutDate
        ? new Date(offer.checkOutDate)
        : (() => {
            const end = new Date(rentStartDate);
            end.setMonth(end.getMonth() + durationMonths);
            end.setDate(end.getDate() - 1);
            return end;
          })();

    const firstName =
      this.safeDecrypt(user.firstName) || referral.clientName.split(' ')[0] || 'Tenant';
    const lastName =
      this.safeDecrypt(user.lastName) ||
      referral.clientName.split(' ').slice(1).join(' ') ||
      '';

    // Prepare a clean signed HTML snapshot in S3 so BOTH Upward PM Vault & Upward Pay Documents can preview/download it
    let signedDocS3Key: string | null = null;
    let signedDocFileSize = 0;
    const signedDocTitle =
      offer.contractTitle || `Tenancy Agreement — ${referral.listing.title}`;
    const signedDocFileName = `${signedDocTitle.replace(/\.html$/i, '')} (Signed).html`;

    if (offer.contractContent) {
      let baseHtml = offer.contractContent;
      if (this.isS3DocumentKey(offer.contractContent) && this.s3Service) {
        try {
          baseHtml = await this.s3Service.getFileContent(offer.contractContent);
        } catch (err: any) {
          this.logger.warn(
            `Could not read contract template from S3 (${offer.contractContent}): ${err?.message}`,
          );
          signedDocS3Key = offer.contractContent;
        }
      }

      if (!signedDocS3Key) {
        const signerDisplay = this.escapeHtml(
          offer.signedByName || `${firstName} ${lastName}`.trim() || 'Tenant',
        );
        const signedTimestamp = (offer.signedAt || now).toLocaleString('en-NG', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        const periodLabel = `${rentStartDate.toLocaleDateString('en-NG', { dateStyle: 'medium' })} – ${rentEndDate.toLocaleDateString('en-NG', { dateStyle: 'medium' })}`;
        const sigData = typeof offer.signedSignatureData === 'string' ? offer.signedSignatureData : '';
        const signatureVisual = sigData.startsWith('data:image/')
          ? `<img src="${sigData}" alt="Tenant Signature" style="max-height:76px;max-width:260px;object-fit:contain;display:block;margin:8px 0;" />`
          : `<div style="font-family:Georgia,serif;font-style:italic;font-size:24px;color:#111827;margin:8px 0;">${signerDisplay}</div>`;

        const executionBlock = `
<section style="margin-top:32px;padding:20px 24px;border:1px solid #e5e7eb;border-radius:12px;background:#faf9f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2937;">
  <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#15803d;margin-bottom:8px;">Electronically Executed via Upward</div>
  ${signatureVisual}
  <div style="font-size:13px;line-height:1.6;">
    <div><strong>Signed by:</strong> ${signerDisplay}</div>
    <div><strong>Signed on:</strong> ${this.escapeHtml(signedTimestamp)}</div>
    <div><strong>Tenancy Period:</strong> ${this.escapeHtml(periodLabel)}</div>
    <div><strong>Payment Reference:</strong> ${this.escapeHtml(paymentReference)}</div>
  </div>
</section>`;

        const fullHtml = /<\/body>/i.test(baseHtml)
          ? baseHtml.replace(/<\/body>/i, `${executionBlock}</body>`)
          : `<!doctype html><html><head><meta charset="utf-8"><title>${this.escapeHtml(signedDocTitle)}</title></head><body style="max-width:820px;margin:24px auto;padding:0 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.6;">${baseHtml}${executionBlock}</body></html>`;

        const htmlBuffer = Buffer.from(fullHtml, 'utf-8');
        signedDocFileSize = htmlBuffer.length;
        if (this.s3Service) {
          const s3Key = `pm-docs/signed/alliance-offer-${offer.uuid}.html`;
          try {
            await this.s3Service.uploadBuffer(htmlBuffer, s3Key, 'text/html; charset=utf-8');
            signedDocS3Key = s3Key;
          } catch (uploadErr: any) {
            this.logger.warn(`Failed to upload signed agreement HTML to S3: ${uploadErr?.message}`);
          }
        }
      }
    }

    const result = await this.prisma.$transaction(async (tx: any) => {
      let onboardedTenantId: number | null = null;
      let targetUnitUuid: string | null = null;
      let propertyAddressLabel =
        [referral.listing.address, referral.listing.city, referral.listing.state]
          .filter(Boolean)
          .join(', ') || referral.listing.title;
      let sourceRentPaymentId: number | null = null;
      let sentDocumentId: number | null = null;
      let handoverStatus: string = isShortlet
        ? 'BOOKING_CONFIRMED'
        : isSale
          ? offer.isDepositOnly
            ? 'DEPOSIT_PAID'
            : 'PURCHASE_COMPLETED'
          : isGoodTenants
            ? 'GT_PENDING'
            : 'ONBOARDED';

      // 1. Upward PM Onboarding (RENT only): create/link upward_pm_tenant, flip upward_pm_unit VACANT -> OCCUPIED,
      //    and record the initial rent payment so SyncUnitToUpwardUseCase builds location/company/manager/subaccount/DVA.
      if (isRent && !isGoodTenants && referral.listing.targetUnitId) {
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
              inviteStatus: 'ON_UPWARD',
              inviteAcceptedAt: now,
            },
            select: { id: true },
          });
        } else {
          await tx.upward_pm_tenant.update({
            where: { id: pmTenant.id },
            data: {
              inviteStatus: 'ON_UPWARD',
              inviteAcceptedAt: now,
            },
          });
        }
        onboardedTenantId = pmTenant.id;

        const updatedUnit = await tx.upward_pm_unit.update({
          where: { id: referral.listing.targetUnitId },
          data: {
            tenantId: pmTenant.id,
            userPropertyUuid: null,
            isSynced: false,
            status: 'OCCUPIED',
            rentAmount: offer.baseRent,
            rentStartDate,
            rentDueDate: rentEndDate,
            rentType: durationMonths === 6 ? 'Biannually' : 'Annually',
          },
          select: {
            uuid: true,
            property: {
              select: {
                name: true,
                address: true,
                area: true,
                state: true,
              },
            },
          },
        });
        targetUnitUuid = updatedUnit.uuid;
        propertyAddressLabel =
          [
            updatedUnit.property?.address || updatedUnit.property?.name,
            updatedUnit.property?.area,
            updatedUnit.property?.state,
          ]
            .filter(Boolean)
            .join(', ') || referral.listing.title;

        // Record first rent payment on PM rent ledger (SyncUnitToUpwardUseCase sums this to set amountPaid = baseRent, amountRemaining = 0)
        const rentPayment = await tx.upward_pm_rent_payment.create({
          data: {
            uuid: randomUUID(),
            unitId: referral.listing.targetUnitId,
            tenantId: pmTenant.id,
            amount: offer.baseRent,
            rentAmountAtPayment: offer.baseRent,
            paymentDate: now,
            periodStart: rentStartDate,
            periodEnd: rentEndDate,
            method: 'Paystack Checkout',
            reference: paymentReference,
            status: 'SUCCESS',
            notes: `Initial rent via Upward Alliance Total Package (${paymentReference})`,
          },
          select: { id: true },
        });
        sourceRentPaymentId = rentPayment.id;
      } else if (isRent && !isGoodTenants) {
        handoverStatus = 'MANUAL_ONBOARDING_PENDING';
      }

      // 2. Build transparent Alliance settlement splits (Base Rent -> split config, Custom Fees -> Principal, Commission -> Agent)
      const splitResult = await buildAllianceTotalPackageSplits(tx, this.encryption, {
        principalPmId: offer.principalPmId,
        referringPmId: referral.referringPmId,
        listingSettlementAccountId: referral.listing.settlementAccountId ?? null,
        listingSplitProfileId: referral.listing.splitProfileId ?? null,
        targetPropertyId: referral.listing.targetPropertyId ?? null,
        totalPackageAmount: offer.totalPackageAmount,
        baseRent: offer.baseRent,
        commissionAmount: offer.commissionAmount,
        offerItems: (offer.items || []).map((item: any) => ({
          label: item.label,
          amount: Number(item.amount),
          category: item.category,
        })),
      });

      // 2b. Create tenant-facing transaction receipt in upward_transaction (VERIFIED so hourly settlement cron disburses splits)
      const existingTx = await tx.upward_transaction.findUnique({
        where: { reference: paymentReference },
        select: { id: true },
      });
      const txPaymentType = isShortlet
        ? 'Shortlet Booking'
        : isSale
          ? offer.isDepositOnly
            ? 'Property Reservation Deposit'
            : 'Property Purchase'
          : 'Total Package';
      const txNarration = isShortlet
        ? `Shortlet Booking - ${referral.listing.title} (${offer.nightsCount || 1} night${(offer.nightsCount || 1) > 1 ? 's' : ''})`
        : isSale
          ? `${txPaymentType} - ${referral.listing.title}`
          : `Total Package - ${referral.listing.title}`;

      const sourceTx =
        existingTx ??
        (await tx.upward_transaction.create({
          data: {
            uuid: randomUUID(),
            userId: user.id,
            type: 'RENT',
            transactionType: 'PAYMENT',
            status: 'SUCCESS',
            amount: offer.totalPackageAmount,
            currency: offer.currency || 'NGN',
            reference: paymentReference,
            narration: txNarration,
            paymentType: txPaymentType,
            propertyAddress: propertyAddressLabel,
            lineItems: (offer.items || []).map((item: any) => ({
              name: item.label,
              amount: Number(item.amount),
              category: item.category,
            })),
            rentStartDate,
            rentEndDate,
            totalInvoiceAmount: offer.totalPackageAmount,
            historicalPaidToDate: offer.totalPackageAmount,
            remainingBalance: 0,
            isPartial: false,
            settlementStatus: splitResult.splits.length > 0 ? 'VERIFIED' : 'PENDING',
          },
          select: { id: true },
        }));

      // 2c. Persist upward_transaction_settlement_split rows for the hourly settlement cron & Admin Settlements dashboard
      if (!existingTx && splitResult.splits.length > 0) {
        await tx.upward_transaction_settlement_split.createMany({
          data: splitResult.splits.map((s) => ({
            ...s,
            transactionId: sourceTx.id,
          })),
        });
      }

      // 3. Archive signed tenancy agreement into Upward PM document vault
      if (offer.contractContent) {
        const signedDoc = await tx.upward_pm_sent_document.create({
          data: {
            pmId: offer.principalPmId,
            tenantId: onboardedTenantId,
            unitId: referral.listing.targetUnitId ?? null,
            subject: signedDocFileName,
            content:
              signedDocS3Key ||
              `${offer.contractContent}\n\n---\nElectronically signed by: ${offer.signedByName || `${firstName} ${lastName}`.trim()}\nSigned at: ${(offer.signedAt || now).toISOString()}\nPayment Reference: ${paymentReference}`,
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

      // 4. Update offer to PAID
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

      // 5. Mark referral CONVERTED
      await tx.upward_alliance_referral.update({
        where: { id: referral.id },
        data: {
          status: 'CONVERTED',
          stage: 'CONVERTED',
          convertedAt: now,
          matchedUserId: referral.matchedUserId ?? user.id,
        },
      });

      // 6. Create immutable Commission record strictly for referringPmId (if commission > 0)
      let commission = null;
      if (offer.commissionAmount > 0 && referral.referringPmId) {
        commission = await tx.upward_alliance_commission.create({
          data: {
            referralId: referral.id,
            referringPmId: referral.referringPmId,
            listingId: referral.listing.id,
            sourceTransactionId: sourceTx.id,
            sourceRentPaymentId,
            transactionReference: paymentReference,
            commissionType: 'FIXED',
            sourceAmount: offer.baseRent,
            commissionRate: offer.commissionAmount,
            commissionAmount: offer.commissionAmount,
            currency: offer.currency || 'NGN',
            status: 'EARNED',
            notes: splitResult.agentPayoutMissing
              ? `Earned from Total Package (${paymentReference}) — awaiting agent payout bank account setup`
              : `Queued for hourly settlement from Total Package (${paymentReference})`,
            earnedAt: now,
          },
        });
      }

      // 7. For RENT & SALE: auto-archive the filled listing and expire competing open offers.
      //    For SHORTLET: keep listing PUBLISHED for other dates and only expire overlapping open offers.
      if (isShortlet) {
        if (offer.checkInDate && offer.checkOutDate) {
          await tx.upward_alliance_offer.updateMany({
            where: {
              listingId: referral.listing.id,
              id: { not: offer.id },
              status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] },
              checkInDate: { lt: offer.checkOutDate },
              checkOutDate: { gt: offer.checkInDate },
            },
            data: {
              status: 'EXPIRED',
            },
          });
        }
      } else {
        await tx.upward_alliance_listing.update({
          where: { id: referral.listing.id },
          data: {
            status: 'ARCHIVED',
          },
        });

        await tx.upward_alliance_offer.updateMany({
          where: {
            listingId: referral.listing.id,
            id: { not: offer.id },
            status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] },
          },
          data: {
            status: 'EXPIRED',
          },
        });
      }

      return {
        offer: updatedOffer,
        commission,
        handoverStatus,
        targetUnitUuid,
        transactionId: sourceTx.id,
        agentPayoutMissing: splitResult.agentPayoutMissing,
      };
    });

    // 8. Run canonical Upward PM SyncUnitToUpwardUseCase (RENT only) OR Good Tenants auto-onboarding
    let syncedUserPropertyId: number | null = null;
    if (isRent && !isGoodTenants && result.targetUnitUuid) {
      try {
        await this.syncUnitToUpwardUseCase.execute(result.targetUnitUuid, offer.principalPmId);
        const syncedProp = await this.prisma.upward_user_property.findFirst({
          where: { userId: user.id, pmUnitId: referral.listing.targetUnitId },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        syncedUserPropertyId = syncedProp?.id ?? null;
      } catch (syncErr: any) {
        this.logger.error(
          `SyncUnitToUpwardUseCase failed after verified payment (${paymentReference}) for unit ${result.targetUnitUuid}: ${syncErr?.message}`,
        );
      }
    } else if (isRent && isGoodTenants && this.onboardAllianceTenantToGtUseCase) {
      try {
        const gtOnboard = await this.onboardAllianceTenantToGtUseCase.execute({
          offerUuid: offer.uuid,
          listing: {
            title: referral.listing.title,
            address: referral.listing.address,
            city: referral.listing.city,
            state: referral.listing.state,
            country: referral.listing.country,
            externalPropertyId: referral.listing.externalPropertyId,
            externalUnitId: referral.listing.externalUnitId,
            externalPropertyLabel: referral.listing.externalPropertyLabel,
            externalUnitName: referral.listing.externalUnitName,
          },
          principalProfile: {
            externalPmId: principalProfile?.externalPmId ?? null,
            externalCompanyId: principalProfile?.externalCompanyId ?? null,
            companyName: principalProfile?.companyName ?? null,
            displayName: principalProfile?.displayName ?? null,
          },
          user: { id: user.id, uuid: user.uuid },
          tenant: {
            firstName,
            lastName,
            email: userEmail || referral.clientEmail || null,
            phone: userPhone || referral.clientPhone || null,
          },
          tenancy: {
            baseRent: offer.baseRent,
            currency: offer.currency || 'NGN',
            durationMonths,
            rentStartDate,
            rentEndDate,
          },
          payment: {
            totalAmountPaid: offer.totalPackageAmount,
            paymentReference,
            paymentDate: now,
            breakdown: (offer.items || []).map((it: any) => ({
              label: it.label,
              amount: Number(it.amount) || 0,
            })),
          },
          contract: signedDocS3Key
            ? {
                title: signedDocTitle,
                s3Key: signedDocS3Key,
                signedAt: offer.signedAt || now,
              }
            : null,
        });
        syncedUserPropertyId = gtOnboard.userPropertyId ?? null;
        if (gtOnboard.status === 'synced') {
          result.handoverStatus = 'GT_SYNCED';
        }
      } catch (gtErr: any) {
        this.logger.error(
          `OnboardAllianceTenantToGtUseCase failed after verified payment (${paymentReference}): ${gtErr?.message}`,
        );
      }
    }

    // 8b. Record a verified PAID_ON_TIME upward_rent_cycle so the tenant's Upward Score updates immediately (RENT only)
    if (isRent && offer.baseRent > 0) {
      try {
        await (this.prisma as any).upward_rent_cycle.create({
          data: {
            uuid: randomUUID(),
            userId: user.id,
            userPropertyId: syncedUserPropertyId,
            source: 'ALLIANCE_TOTAL_PACKAGE',
            amountOwed: offer.baseRent,
            amountPaid: offer.baseRent,
            currency: offer.currency || 'NGN',
            dueDate: rentStartDate,
            paidAt: now,
            status: 'PAID_ON_TIME',
            description: `Initial Rent — ${referral.listing.title} (${paymentReference})`,
          },
        });
      } catch (cycleErr: any) {
        this.logger.warn(
          `Failed to create upward_rent_cycle for score calculation (${paymentReference}): ${cycleErr?.message}`,
        );
      }
    }

    // 9. Save signed tenancy agreement into tenant's Upward Pay Documents vault (`upward_user_contract`)
    if (signedDocS3Key) {
      try {
        await this.prisma.upward_user_contract.create({
          data: {
            uuid: randomUUID(),
            userId: user.id,
            userPropertyId: syncedUserPropertyId,
            fileName: signedDocFileName,
            fileUrl: signedDocS3Key,
            fileType: 'text/html',
            fileSize: signedDocFileSize || 4096,
            source: 'PM',
          },
        });
      } catch (docErr: any) {
        this.logger.warn(
          `Failed to save signed agreement to tenant upward_user_contract vault: ${docErr?.message}`,
        );
      }
    }

    // 10. Dispatch branded notifications to Principal, Referring Agent, and Tenant
    if (this.allianceNotifications) {
      const listingTitle = referral.listing.title || 'your listing';
      const tenantDisplay = `${firstName} ${lastName}`.trim() || referral.clientName || 'Tenant';
      const totalFormatted = this.allianceNotifications.formatNaira(offer.totalPackageAmount);
      const commissionFormatted = this.allianceNotifications.formatNaira(offer.commissionAmount);
      const didSyncUnit = Boolean(isRent && !isGoodTenants && result.targetUnitUuid);
      const stayNote =
        isShortlet && offer.checkInDate && offer.checkOutDate
          ? ` (${formatShortletDateLabel(offer.checkInDate)} to ${formatShortletDateLabel(offer.checkOutDate)}, ${offer.nightsCount || 1} night${(offer.nightsCount || 1) > 1 ? 's' : ''})`
          : '';
      const tenantCtaUrl = isRent ? '/dashboard/my-home' : `/alliance/deal/${referral.shareToken}`;
      const tenantHeading = isShortlet
        ? 'Booking Confirmed!'
        : isSale
          ? offer.isDepositOnly
            ? 'Reservation Deposit Confirmed'
            : 'Purchase Confirmed'
          : 'Payment Confirmed - Welcome Home!';
      const tenantBodyHtml = isShortlet
        ? `<p>Hi <strong>${tenantDisplay}</strong>,</p><p>Your shortlet booking for <strong>${listingTitle}</strong>${stayNote} is confirmed (${totalFormatted}, Ref: <code>${paymentReference}</code>).</p><p>View your Booking Pass for check-in details, house rules, and host contact.</p>`
        : isSale
          ? `<p>Hi <strong>${tenantDisplay}</strong>,</p><p>We received your ${offer.isDepositOnly ? 'reservation deposit' : 'purchase payment'} of <strong>${totalFormatted}</strong> for <strong>${listingTitle}</strong> (Ref: <code>${paymentReference}</code>).</p><p>View your receipt and agreement in your Deal Room.</p>`
          : `<p>Hi <strong>${tenantDisplay}</strong>,</p><p>We have received your Total Package payment of <strong>${totalFormatted}</strong> for <strong>${listingTitle}</strong> (Ref: <code>${paymentReference}</code>).</p><p>Your signed tenancy agreement is saved in your Upward Pay Documents vault and your new home is ready in <strong>My Home</strong>.</p>`;

      const tasks: Promise<void>[] = [
        this.allianceNotifications.notifyPm(offer.principalPmId, {
          title: isShortlet ? 'Shortlet Booking Confirmed' : 'Total Package Paid & Deal Converted',
          message: `${tenantDisplay} paid ${totalFormatted} for ${listingTitle}${stayNote}. Settlement is queued for the next hourly payout.`,
          type: 'ALLIANCE_DEAL_CONVERTED',
          url: '/referrals',
          isPopup: true,
          email: {
            subject: `Payment Confirmed: ${listingTitle} (${totalFormatted})`,
            heading: isShortlet ? 'Shortlet Booking Payment Received' : 'Total Package Payment Received',
            bodyHtml: `<p><strong>${tenantDisplay}</strong> has completed payment of <strong>${totalFormatted}</strong> for <strong>${listingTitle}</strong>${stayNote} (Ref: <code>${paymentReference}</code>).</p><p>Your settlement has been queued for the next automated payout run.</p>`,
            ctaLabel: 'View Converted Deal',
            ctaUrl: '/referrals',
          },
        }),
        this.allianceNotifications.notifyTenant({
          userId: user.id,
          title: tenantHeading,
          message: `Your ${totalFormatted} payment for ${listingTitle}${stayNote} is confirmed.`,
          type: 'PAYMENT',
          url: tenantCtaUrl,
          // SyncUnitToUpwardUseCase already sends an in-app + push alert when unit sync runs
          inApp: !didSyncUnit,
          push: !didSyncUnit,
          email: {
            subject: `${tenantHeading}: ${listingTitle}`,
            heading: tenantHeading,
            bodyHtml: tenantBodyHtml,
            ctaLabel: isShortlet ? 'View Booking Pass' : isSale ? 'Open Deal Room' : 'Open My Home',
            ctaUrl: tenantCtaUrl,
          },
        }),
      ];

      if (referral.referringPmId && referral.referringPmId !== offer.principalPmId) {
        tasks.push(
          this.allianceNotifications.notifyPm(referral.referringPmId, {
            title: result.agentPayoutMissing
              ? 'Commission Earned — Add Payout Bank Account'
              : 'Commission Earned & Queued for Payout',
            message: result.agentPayoutMissing
              ? `You earned ${commissionFormatted} on ${listingTitle}! Add your bank account in Settings to receive your payout.`
              : `You earned ${commissionFormatted} on ${listingTitle}! Payout is queued for the next hourly settlement run.`,
            type: result.agentPayoutMissing
              ? 'ALLIANCE_COMMISSION_MISSING_PAYOUT'
              : 'ALLIANCE_COMMISSION_EARNED',
            url: result.agentPayoutMissing ? '/settings' : '/commissions',
            isPopup: true,
            email: {
              subject: result.agentPayoutMissing
                ? `Action Required: Claim Your ${commissionFormatted} Commission`
                : `Commission Earned: ${commissionFormatted} (${listingTitle})`,
              heading: result.agentPayoutMissing
                ? 'Add Your Payout Account to Claim Commission'
                : 'You Earned a Commission!',
              bodyHtml: result.agentPayoutMissing
                ? `<p>Congratulations! <strong>${tenantDisplay}</strong> completed payment for <strong>${listingTitle}</strong>, earning you <strong>${commissionFormatted}</strong>.</p><p>Please add a verified bank account in Alliance Settings so our automated payout engine can remit your commission immediately.</p>`
                : `<p>Congratulations! <strong>${tenantDisplay}</strong> completed payment for <strong>${listingTitle}</strong>, earning you <strong>${commissionFormatted}</strong>.</p><p>Your payout has been queued for the next hourly settlement run.</p>`,
              ctaLabel: result.agentPayoutMissing ? 'Add Payout Bank Account' : 'View Commissions',
              ctaUrl: result.agentPayoutMissing ? '/settings' : '/commissions',
            },
          }),
        );
      }

      if (!isShortlet) {
        tasks.push(
          this.allianceNotifications.notifyListingTrackersArchived(
            referral.listing.id,
            listingTitle,
            'RENTED',
          ),
        );
      }

      await Promise.all(tasks);
    }

    this.logger.log(
      `Verified Paystack Total Package (${paymentReference}) for referral=${referralUuid}, handover=${result.handoverStatus}`,
    );

    return {
      offer: result.offer,
      commission: result.commission,
      handoverStatus: result.handoverStatus,
      transactionId: result.transactionId,
      alreadyPaid: false,
    };
  }
}
