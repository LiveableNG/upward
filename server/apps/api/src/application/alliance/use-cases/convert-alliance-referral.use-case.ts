import {
  Inject,
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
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
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { SyncUnitToUpwardUseCase } from '../../pm/use-cases/units/sync-unit.use-case';
import { InviteTenantUseCase } from '../../pm/use-cases/tenants/invite-tenant.use-case';
import { PASS_PLACEHOLDERS } from '../../../domains/users/user.repository';
import { AllianceNotificationService } from '../services/alliance-notification.service';
import {
  getAgencyTeamPmIdsForSubAgent,
  isPrincipalOfListingOwner,
} from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';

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
    @Optional()
    private readonly encryption?: EncryptionService,
    @Optional()
    private readonly syncUnitToUpwardUseCase?: SyncUnitToUpwardUseCase,
    @Optional()
    private readonly s3Service?: S3Service,
    @Optional()
    private readonly allianceNotifications?: AllianceNotificationService,
    @Optional()
    private readonly inviteTenantUseCase?: InviteTenantUseCase,
  ) {}

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    if (!this.encryption || !String(value).includes(':')) return String(value);
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  private hashLower(value: string): string {
    return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
  }

  private isS3DocumentKey(content?: string | null): boolean {
    if (!content) return false;
    const trimmed = content.trim();
    return (
      !trimmed.includes('\n') &&
      !trimmed.startsWith('<') &&
      (trimmed.startsWith('pm-docs/') || /\.(html|pdf)$/i.test(trimmed))
    );
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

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
          'Only the listing owner can confirm deal conversion',
        );
      }

      if (isListingOwner && referral.listing) {
        await assertEmployeeListingAccess(this.prisma, actor, referral.listing);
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
    const baseCommissionNote = dto.notes?.trim() || 'Offline payment confirmed by manager';
    const commissionNotes =
      commissionAmount > 0 && !isDirectPrincipalOwner
        ? `${baseCommissionNote} - Offline payment: settle commission directly with referring agent`
        : baseCommissionNote;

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
      notes: commissionNotes,
      earnedAt: now,
    });

    // 6c. Canonical Upward PM Onboarding, Manual Receipt, Signed Agreement Archival & Listing Archival
    let handoverStatus = 'MANUAL_ONBOARDING_PENDING';
    let didSyncUnit = false;
    let didRunInviteFlow = false;
    let principalPmId = referral.listing?.pmId ?? actor?.ownerPmId ?? 0;
    const expectedReceiptPrefix = `pm-docs/receipts/pm_${principalPmId}/`;
    const validReceiptUrl =
      dto.receiptUrl && dto.receiptUrl.startsWith(expectedReceiptPrefix)
        ? dto.receiptUrl
        : null;

    if (this.prisma && referral.listingId) {
      try {
        const [listingRecord, latestOffer, matchedUser] = await Promise.all([
          (this.prisma as any).upward_alliance_listing.findUnique({
            where: { id: referral.listingId },
            select: {
              id: true,
              uuid: true,
              pmId: true,
              title: true,
              intent: true,
              price: true,
              currency: true,
              address: true,
              city: true,
              state: true,
              targetUnitId: true,
              targetPropertyId: true,
            },
          }),
          (this.prisma as any).upward_alliance_offer.findFirst({
            where: {
              referralId: referral.id,
              status: { in: ['SENT', 'SIGNED', 'PAID'] },
            },
            orderBy: { createdAt: 'desc' },
            include: { items: { orderBy: { sortOrder: 'asc' } } },
          }),
          referral.matchedUserId
            ? this.prisma.upward_user.findUnique({
                where: { id: referral.matchedUserId },
                select: {
                  id: true,
                  uuid: true,
                  email: true,
                  phone: true,
                  firstName: true,
                  lastName: true,
                },
              })
            : Promise.resolve(null),
        ]);

        if (listingRecord) {
          const listingIntent: string = listingRecord.intent || 'RENT';
          const isShortlet = listingIntent === 'SHORTLET';
          const isSale = listingIntent === 'SALE';
          const isRent = !isShortlet && !isSale;

          principalPmId = latestOffer?.principalPmId ?? listingRecord.pmId;
          const ownerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
            where: { pmId: principalPmId },
            select: {
              source: true,
              verificationStatus: true,
              parentProfile: { select: { pmId: true, source: true } },
            },
          });
          if (
            ownerProfile?.parentProfile?.pmId &&
            ownerProfile?.verificationStatus !== 'VERIFIED' &&
            !latestOffer?.principalPmId
          ) {
            principalPmId = ownerProfile.parentProfile.pmId;
          }
          const isGoodTenants =
            (ownerProfile?.parentProfile?.source || ownerProfile?.source) === 'GOOD_TENANTS';

          const parsedDtoMoveIn = dto.moveInDate ? new Date(dto.moveInDate) : null;
          const validDtoMoveIn =
            parsedDtoMoveIn && !Number.isNaN(parsedDtoMoveIn.getTime()) ? parsedDtoMoveIn : null;
          const rentStartDate =
            validDtoMoveIn || (latestOffer?.moveInDate ? new Date(latestOffer.moveInDate) : now);
          const durationMonths = Number(
            dto.tenancyDurationMonths || latestOffer?.tenancyDurationMonths || 12,
          );
          const rentEndDate = new Date(rentStartDate);
          rentEndDate.setMonth(rentEndDate.getMonth() + durationMonths);
          rentEndDate.setDate(rentEndDate.getDate() - 1);

          const baseRent = Number(
            latestOffer?.baseRent || listingRecord.price || dto.sourceAmount || 0,
          );
          const userEmail =
            this.safeDecrypt(matchedUser?.email)?.trim().toLowerCase() ||
            referral.clientEmail?.trim().toLowerCase() ||
            null;
          const userPhone =
            this.safeDecrypt(matchedUser?.phone)?.trim() || referral.clientPhone?.trim() || null;
          const firstName =
            this.safeDecrypt(matchedUser?.firstName)?.trim() ||
            referral.clientName.split(' ')[0] ||
            'Tenant';
          const lastName =
            this.safeDecrypt(matchedUser?.lastName)?.trim() ||
            referral.clientName.split(' ').slice(1).join(' ') ||
            '';

          // Prepare signed HTML agreement snapshot in S3 if an offer had a contract
          let signedDocS3Key: string | null = null;
          let signedDocFileSize = 0;
          const signedDocTitle =
            latestOffer?.contractTitle || `Tenancy Agreement — ${listingRecord.title}`;
          const signedDocFileName = `${signedDocTitle.replace(/\.html$/i, '')} (Signed).html`;

          if (latestOffer?.contractContent) {
            let baseHtml = latestOffer.contractContent;
            if (this.isS3DocumentKey(latestOffer.contractContent) && this.s3Service) {
              try {
                baseHtml = await this.s3Service.getFileContent(latestOffer.contractContent);
              } catch {
                signedDocS3Key = latestOffer.contractContent;
              }
            }
            if (!signedDocS3Key) {
              const signerDisplay = this.escapeHtml(
                latestOffer.signedByName || `${firstName} ${lastName}`.trim() || 'Tenant',
              );
              const signedTimestamp = (latestOffer.signedAt || now).toLocaleString('en-NG', {
                dateStyle: 'medium',
                timeStyle: 'short',
              });
              const periodLabel = `${rentStartDate.toLocaleDateString('en-NG', { dateStyle: 'medium' })} – ${rentEndDate.toLocaleDateString('en-NG', { dateStyle: 'medium' })}`;
              const sigData =
                typeof latestOffer.signedSignatureData === 'string'
                  ? latestOffer.signedSignatureData
                  : '';
              const signatureVisual = sigData.startsWith('data:image/')
                ? `<img src="${sigData}" alt="Tenant Signature" style="max-height:76px;max-width:260px;object-fit:contain;display:block;margin:8px 0;" />`
                : `<div style="font-family:Georgia,serif;font-style:italic;font-size:24px;color:#111827;margin:8px 0;">${signerDisplay}</div>`;
              const executionBlock = `
<section style="margin-top:32px;padding:20px 24px;border:1px solid #e5e7eb;border-radius:12px;background:#faf9f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2937;">
  <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#15803d;margin-bottom:8px;">Executed via Upward (Offline Payment Confirmed)</div>
  ${signatureVisual}
  <div style="font-size:13px;line-height:1.6;">
    <div><strong>Tenant:</strong> ${signerDisplay}</div>
    <div><strong>Confirmed on:</strong> ${this.escapeHtml(signedTimestamp)}</div>
    <div><strong>Tenancy Period:</strong> ${this.escapeHtml(periodLabel)}</div>
    <div><strong>Payment Reference:</strong> ${this.escapeHtml(txRef)}</div>
  </div>
</section>`;
              const fullHtml = /<\/body>/i.test(baseHtml)
                ? baseHtml.replace(/<\/body>/i, `${executionBlock}</body>`)
                : `<!doctype html><html><head><meta charset="utf-8"><title>${this.escapeHtml(signedDocTitle)}</title></head><body style="max-width:820px;margin:24px auto;padding:0 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.6;">${baseHtml}${executionBlock}</body></html>`;
              const htmlBuffer = Buffer.from(fullHtml, 'utf-8');
              signedDocFileSize = htmlBuffer.length;
              if (this.s3Service) {
                const s3Key = `pm-docs/signed/alliance-offer-${latestOffer.uuid}.html`;
                try {
                  await this.s3Service.uploadBuffer(htmlBuffer, s3Key, 'text/html; charset=utf-8');
                  signedDocS3Key = s3Key;
                } catch (uploadErr: any) {
                  this.logger.warn(
                    `Failed to upload offline signed contract snapshot: ${uploadErr?.message}`,
                  );
                }
              }
            }
          }

          const propertyAddressLabel =
            [listingRecord.address, listingRecord.city, listingRecord.state]
              .filter(Boolean)
              .join(', ') || listingRecord.title;

          const txResult = await (this.prisma as any).$transaction(async (tx: any) => {
            let targetUnitUuid: string | null = null;
            let onboardedTenantId: number | null = null;
            let onboardedTenantUuid: string | null = null;
            let txHandover = isShortlet
              ? 'BOOKING_CONFIRMED'
              : isSale
                ? 'PURCHASE_COMPLETED'
                : isGoodTenants
                  ? 'GT_PENDING'
                  : 'MANUAL_ONBOARDING_PENDING';

            if (isRent && !isGoodTenants && listingRecord.targetUnitId) {
              const emailHash = userEmail ? this.hashLower(userEmail) : null;
              const phoneHash = userPhone ? this.hashLower(userPhone) : null;
              let pmTenant = emailHash
                ? await tx.upward_pm_tenant.findFirst({
                    where: { pmId: principalPmId, emailHash },
                  })
                : phoneHash
                  ? await tx.upward_pm_tenant.findFirst({
                      where: { pmId: principalPmId, phoneHash },
                    })
                  : null;

              if (!pmTenant) {
                pmTenant = await tx.upward_pm_tenant.create({
                  data: {
                    uuid: randomUUID(),
                    pmId: principalPmId,
                    firstNameEncrypted: this.encryption
                      ? this.encryption.encrypt(firstName)
                      : firstName,
                    firstNameSearch: firstName.toLowerCase(),
                    lastNameEncrypted: this.encryption
                      ? this.encryption.encrypt(lastName || 'Tenant')
                      : lastName || 'Tenant',
                    lastNameSearch: (lastName || 'tenant').toLowerCase(),
                    emailEncrypted:
                      userEmail && this.encryption ? this.encryption.encrypt(userEmail) : userEmail,
                    emailHash,
                    phoneEncrypted:
                      userPhone && this.encryption ? this.encryption.encrypt(userPhone) : userPhone,
                    phoneHash,
                    inviteStatus: matchedUser ? 'ON_UPWARD' : 'PENDING',
                  },
                });
              } else if (matchedUser && pmTenant.inviteStatus !== 'ON_UPWARD') {
                pmTenant = await tx.upward_pm_tenant.update({
                  where: { id: pmTenant.id },
                  data: { inviteStatus: 'ON_UPWARD' },
                });
              }
              onboardedTenantId = pmTenant.id;
              onboardedTenantUuid = pmTenant.uuid;

              const updatedUnit = await tx.upward_pm_unit.update({
                where: { id: listingRecord.targetUnitId },
                data: {
                  tenantId: pmTenant.id,
                  userPropertyUuid: null,
                  isSynced: false,
                  status: 'OCCUPIED',
                  rentAmount: baseRent,
                  rentStartDate,
                  rentDueDate: rentEndDate,
                },
                select: { uuid: true },
              });
              targetUnitUuid = updatedUnit.uuid;

              await tx.upward_pm_rent_payment.create({
                data: {
                  uuid: randomUUID(),
                  unitId: listingRecord.targetUnitId,
                  tenantId: pmTenant.id,
                  amount: baseRent,
                  rentAmountAtPayment: baseRent,
                  paymentDate: now,
                  periodStart: rentStartDate,
                  periodEnd: rentEndDate,
                  method: 'Offline / Manual',
                  reference: txRef,
                  status: 'SUCCESS',
                  notes: `Initial payment via Upward Alliance Offline Payment (${txRef})`,
                  ...(validReceiptUrl
                    ? {
                        receiptUrl: validReceiptUrl,
                        receiptFileName: dto.receiptFileName || 'receipt',
                        receiptFileType: dto.receiptFileType || null,
                        receiptFileSize: dto.receiptFileSize ?? null,
                      }
                    : {}),
                },
              });
              txHandover = 'ONBOARDED';
            }

            let sentDocumentId: number | null = null;
            if (latestOffer?.contractContent) {
              const signedDoc = await tx.upward_pm_sent_document.create({
                data: {
                  pmId: principalPmId,
                  tenantId: onboardedTenantId,
                  unitId: listingRecord.targetUnitId ?? null,
                  subject: signedDocFileName,
                  content:
                    signedDocS3Key ||
                    `${latestOffer.contractContent}\n\n---\nConfirmed Offline Payment Reference: ${txRef}`,
                  documentType: 'AGREEMENT',
                  recipientName: `${firstName} ${lastName}`.trim(),
                  recipientEmail: userEmail || 'tenant@upward.ng',
                  status: 'SIGNED',
                  isVaultDocument: true,
                },
                select: { id: true },
              });
              sentDocumentId = signedDoc.id;
            }

            if (latestOffer && latestOffer.status !== 'PAID') {
              await tx.upward_alliance_offer.update({
                where: { id: latestOffer.id },
                data: {
                  status: 'PAID',
                  paymentReference: txRef,
                  paidAt: now,
                  handoverStatus: txHandover,
                  ...(sentDocumentId ? { sentDocumentId } : {}),
                },
              });
            }

            if (isShortlet) {
              const overlapStart = dto.checkInDate
                ? new Date(dto.checkInDate)
                : latestOffer?.checkInDate
                  ? new Date(latestOffer.checkInDate)
                  : null;
              const overlapEnd = dto.checkOutDate
                ? new Date(dto.checkOutDate)
                : latestOffer?.checkOutDate
                  ? new Date(latestOffer.checkOutDate)
                  : null;
              if (overlapStart && overlapEnd) {
                await tx.upward_alliance_offer.updateMany({
                  where: {
                    listingId: listingRecord.id,
                    ...(latestOffer ? { id: { not: latestOffer.id } } : {}),
                    status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] },
                    checkInDate: { lt: overlapEnd },
                    checkOutDate: { gt: overlapStart },
                  },
                  data: { status: 'EXPIRED' },
                });
              }
            } else {
              await tx.upward_alliance_listing.update({
                where: { id: listingRecord.id },
                data: { status: 'ARCHIVED' },
              });

              await tx.upward_alliance_offer.updateMany({
                where: {
                  listingId: listingRecord.id,
                  status: { in: ['PENDING_APPROVAL', 'SENT', 'SIGNED'] },
                },
                data: { status: 'EXPIRED' },
              });
            }

            return { targetUnitUuid, onboardedTenantUuid, handoverStatus: txHandover };
          });

          handoverStatus = txResult.handoverStatus;

          // Post-commit canonical onboarding:
          // 1) If RENT and linked PM unit exists, run the same Upward PM InviteTenantUseCase pipeline
          //    (provisions shadow INVITED user if new, syncs unit/My Home, sends TENANT_INVITE/RECORD_ADDED)
          //    or fall back to SyncUnitToUpwardUseCase for already-matched users.
          let effectiveUserId: number | null = matchedUser?.id ?? null;
          let syncedUserPropertyId: number | null = null;

          if (isRent && !isGoodTenants && txResult.targetUnitUuid) {
            if (txResult.onboardedTenantUuid && this.inviteTenantUseCase && (userEmail || userPhone)) {
              try {
                await this.inviteTenantUseCase.execute(
                  principalPmId,
                  txResult.onboardedTenantUuid,
                  undefined,
                  actor,
                );
                didRunInviteFlow = true;
                didSyncUnit = true;
              } catch (inviteErr: any) {
                this.logger.warn(
                  `InviteTenantUseCase failed after offline conversion (${txRef}), falling back to SyncUnitToUpward: ${inviteErr?.message}`,
                );
              }
            }

            if (!effectiveUserId && (userEmail || userPhone)) {
              const orClauses: any[] = [];
              if (userEmail) orClauses.push({ emailHash: this.hashLower(userEmail) });
              if (userPhone) orClauses.push({ phoneHash: this.hashLower(userPhone) });
              const foundUser = await this.prisma.upward_user.findFirst({
                where: { OR: orClauses },
                orderBy: { id: 'desc' },
                select: { id: true },
              });
              if (foundUser?.id) {
                effectiveUserId = foundUser.id;
              }
            }

            if (!didSyncUnit && effectiveUserId && this.syncUnitToUpwardUseCase) {
              try {
                await this.syncUnitToUpwardUseCase.execute(txResult.targetUnitUuid, principalPmId);
                didSyncUnit = true;
              } catch (syncErr: any) {
                this.logger.error(
                  `SyncUnitToUpwardUseCase failed after offline conversion (${txRef}): ${syncErr?.message}`,
                );
              }
            }

            if (effectiveUserId && listingRecord.targetUnitId) {
              const syncedProp = await this.prisma.upward_user_property.findFirst({
                where: { userId: effectiveUserId, pmUnitId: listingRecord.targetUnitId },
                orderBy: { createdAt: 'desc' },
                select: { id: true },
              });
              syncedUserPropertyId = syncedProp?.id ?? null;
            }
          } else if (!effectiveUserId && (userEmail || userPhone)) {
            // Independent Alliance listing without a linked PM unit: still provision shadow INVITED user
            // so the offline tenant can claim their account via OTP and keep their receipt & score.
            const emailHash = userEmail ? this.hashLower(userEmail) : null;
            const phoneHash = userPhone ? this.hashLower(userPhone) : null;
            const orClauses: any[] = [];
            if (emailHash) orClauses.push({ emailHash });
            if (phoneHash) orClauses.push({ phoneHash });
            let shadowUser = orClauses.length
              ? await this.prisma.upward_user.findFirst({
                  where: { OR: orClauses },
                  orderBy: { id: 'desc' },
                  select: { id: true },
                })
              : null;
            if (!shadowUser && this.encryption) {
              const safeEmail = userEmail || `tenant+${referral.id}@upward.ng`;
              shadowUser = await this.prisma.upward_user.create({
                data: {
                  email: this.encryption.encrypt(safeEmail),
                  emailHash: this.encryption.hash(safeEmail),
                  firstName: this.encryption.encrypt(firstName),
                  firstNameHash: this.encryption.hash(firstName),
                  lastName: this.encryption.encrypt(lastName || 'Resident'),
                  lastNameHash: this.encryption.hash(lastName || 'Resident'),
                  phone: userPhone ? this.encryption.encrypt(userPhone) : null,
                  phoneHash: userPhone ? this.encryption.hash(userPhone) : null,
                  passwordHash: PASS_PLACEHOLDERS.INVITED,
                  isFromInvite: true,
                  joinedAt: null,
                  authProvider: 'email',
                },
                select: { id: true },
              });
            }
            if (shadowUser?.id) {
              effectiveUserId = shadowUser.id;
            }
          }

          if (effectiveUserId && referral.matchedUserId !== effectiveUserId) {
            await (this.prisma as any).upward_alliance_referral
              .update({
                where: { id: referral.id },
                data: { matchedUserId: effectiveUserId },
              })
              .catch(() => undefined);
          }

          // Manual tenant receipt in upward_transaction (isManual: true so hourly cron skips it)
          if (effectiveUserId) {
            const existingTx = await this.prisma.upward_transaction.findUnique({
              where: { reference: txRef },
              select: { id: true },
            });
            if (!existingTx) {
              const offlineType = isShortlet
                ? 'Shortlet Booking (Offline)'
                : isSale
                  ? 'Property Purchase (Offline)'
                  : 'Total Package (Offline)';
              await this.prisma.upward_transaction.create({
                data: {
                  uuid: randomUUID(),
                  userId: effectiveUserId,
                  type: 'RENT',
                  transactionType: 'PAYMENT',
                  status: 'SUCCESS',
                  amount: dto.sourceAmount,
                  currency: listingRecord.currency || 'NGN',
                  reference: txRef,
                  narration: `${offlineType} - ${listingRecord.title}`,
                  paymentType: offlineType,
                  propertyAddress: propertyAddressLabel,
                  lineItems:
                    latestOffer?.items?.length > 0
                      ? latestOffer.items.map((it: any) => ({
                          name: it.label,
                          amount: Number(it.amount),
                          category: it.category,
                        }))
                      : [
                          {
                            name: isShortlet
                              ? 'Shortlet Stay'
                              : isSale
                                ? 'Purchase Price'
                                : 'Base Annual Rent',
                            amount: baseRent,
                            category: 'RENT',
                          },
                        ],
                  rentStartDate,
                  rentEndDate,
                  totalInvoiceAmount: dto.sourceAmount,
                  historicalPaidToDate: dto.sourceAmount,
                  remainingBalance: 0,
                  isPartial: false,
                  isManual: true,
                  settlementStatus: 'SETTLED',
                },
              });
            }
          }

          if (isRent && effectiveUserId && baseRent > 0) {
            await (this.prisma as any).upward_rent_cycle
              .create({
                data: {
                  uuid: randomUUID(),
                  userId: effectiveUserId,
                  userPropertyId: syncedUserPropertyId,
                  source: 'ALLIANCE_OFFLINE',
                  amountOwed: baseRent,
                  amountPaid: baseRent,
                  currency: listingRecord.currency || 'NGN',
                  dueDate: rentStartDate,
                  paidAt: now,
                  status: 'PAID_ON_TIME',
                  description: `Initial Rent (Offline) - ${listingRecord.title} (${txRef})`,
                },
              })
              .catch((cycleErr: any) =>
                this.logger.warn(
                  `Failed to create offline upward_rent_cycle for score calculation (${txRef}): ${cycleErr?.message}`,
                ),
              );
          }

          if (signedDocS3Key && effectiveUserId) {
            await this.prisma.upward_user_contract
              .create({
                data: {
                  uuid: randomUUID(),
                  userId: effectiveUserId,
                  userPropertyId: syncedUserPropertyId,
                  fileName: signedDocFileName,
                  fileUrl: signedDocS3Key,
                  fileType: 'text/html',
                  fileSize: signedDocFileSize || 4096,
                  source: 'PM',
                },
              })
              .catch((docErr: any) =>
                this.logger.warn(
                  `Failed to save offline signed contract to upward_user_contract: ${docErr?.message}`,
                ),
              );
          }
        }
      } catch (onboardErr: any) {
        this.logger.error(
          `Offline conversion onboarding failed for referral ${referralUuid}: ${onboardErr?.message}`,
        );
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
            handoverStatus,
            ...(validReceiptUrl ? { receiptUrl: validReceiptUrl } : {}),
          },
        });
      } catch (err: any) {
        this.logger.warn(`Failed to write activity log: ${err.message}`);
      }
    }

    // 8. Dispatch Branded Notifications (Tenant + Referring Agent)
    const listingTitle = referral.listing?.title || 'Alliance Property';
    if (this.allianceNotifications) {
      const amountFormatted = this.allianceNotifications.formatNaira(dto.sourceAmount);
      const commissionFormatted = this.allianceNotifications.formatNaira(commissionAmount);
      const tasks: Promise<void>[] = [];

      if (!didRunInviteFlow && (referral.matchedUserId || referral.clientEmail)) {
        const claimUrl = referral.clientEmail
          ? `/login?email=${encodeURIComponent(referral.clientEmail)}&redirect=%2Fdashboard%2Fmy-home`
          : '/dashboard/my-home';
        tasks.push(
          this.allianceNotifications.notifyTenant({
            userId: referral.matchedUserId,
            guestEmail: referral.clientEmail,
            title: 'Offline Payment Confirmed',
            message: `Your ${amountFormatted} payment for "${listingTitle}" has been confirmed by the manager.`,
            type: 'PAYMENT',
            url: claimUrl,
            inApp: !didSyncUnit,
            push: !didSyncUnit,
            email: {
              subject: `Payment Confirmed: ${listingTitle}`,
              heading: 'Your Payment Is Confirmed',
              bodyHtml: `<p>Hi <strong>${this.escapeHtml(referral.clientName)}</strong>,</p><p>Your property manager has confirmed receipt of your payment of <strong>${amountFormatted}</strong> for <strong>${this.escapeHtml(listingTitle)}</strong>.</p><p>Your home, rent schedule, and receipt are ready in Upward Pay.</p>`,
              ctaLabel: 'Open My Home',
              ctaUrl: claimUrl,
            },
          }),
        );
      }

      if (referral.referringPmId && referral.referringPmId !== principalPmId) {
        tasks.push(
          this.allianceNotifications.notifyPm(referral.referringPmId, {
            title: 'Deal Converted (Offline Payment)',
            message: `${referral.clientName} closed on "${listingTitle}" (${amountFormatted}). Your ${commissionFormatted} commission is logged in Commissions.`,
            type: 'ALLIANCE_DEAL_CONVERTED',
            url: '/commissions',
            isPopup: true,
            email: {
              subject: `Deal Converted: ${listingTitle}`,
              heading: 'Your Referred Deal Has Converted!',
              bodyHtml: `<p>The Principal has confirmed offline payment of <strong>${amountFormatted}</strong> from <strong>${referral.clientName}</strong> for <strong>${listingTitle}</strong>.</p><p>Your commission of <strong>${commissionFormatted}</strong> has been recorded in your Upward Alliance Commission ledger for direct settlement with the Principal.</p>`,
              ctaLabel: 'View Commission Ledger',
              ctaUrl: '/commissions',
            },
          }),
        );
      }

      const isConvertedShortlet = referral.listing?.intent === 'SHORTLET';
      if (referral.listingId && !isConvertedShortlet) {
        tasks.push(
          this.allianceNotifications.notifyListingTrackersArchived(
            referral.listingId,
            listingTitle,
            'RENTED',
          ),
        );
      }

      await Promise.all(tasks);
    } else if (this.notificationService && referral.matchedUserId) {
      try {
        await this.notificationService.notifyUser(referral.matchedUserId, {
          type: 'PAYMENT',
          title: 'Transaction Confirmed!',
          message: `Your transaction on "${listingTitle}" has been successfully completed and confirmed.`,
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
      handoverStatus,
      isNew: true,
    };
  }
}
