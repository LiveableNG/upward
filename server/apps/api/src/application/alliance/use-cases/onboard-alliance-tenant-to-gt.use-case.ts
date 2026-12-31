import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import {
  GoodTenantAllianceClient,
  GtAllianceOnboardTenantPayload,
  resolveGtCompanyId,
} from '../../../shared/infrastructure/goodtenant/goodtenant-alliance.client';
import { GtOutboundProcessorService } from '../../../infrastructure/queues/gt-webhooks/gt-outbound-processor.service';
import { GtWebhookQueueService } from '../../../infrastructure/queues/gt-webhooks/gt-webhook-queue.service';

export interface OnboardAllianceTenantToGtInput {
  offerUuid: string;
  listing: {
    title: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    externalPropertyId?: string | null;
    externalUnitId?: string | null;
    externalPropertyLabel?: string | null;
    externalUnitName?: string | null;
  };
  principalProfile: {
    externalPmId?: string | null;
    externalCompanyId?: string | null;
    companyName?: string | null;
    displayName?: string | null;
  };
  user: {
    id: number;
    uuid: string;
  };
  tenant: {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
  };
  tenancy: {
    baseRent: number;
    currency: string;
    durationMonths: number;
    rentStartDate: Date;
    rentEndDate: Date;
  };
  payment: {
    totalAmountPaid: number;
    paymentReference: string;
    paymentDate: Date;
    breakdown: Array<{ label: string; amount: number }>;
  };
  contract?: {
    title: string;
    s3Key: string | null;
    signedAt: Date;
  } | null;
}

export interface OnboardAllianceTenantToGtResult {
  status: 'synced' | 'queued' | 'skipped_missing_mapping' | 'dead_letter';
  userPropertyId: number | null;
  userPropertyUuid: string | null;
  outboxLogId?: string;
}

@Injectable()
export class OnboardAllianceTenantToGtUseCase {
  private readonly logger = new Logger(OnboardAllianceTenantToGtUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gtAllianceClient: GoodTenantAllianceClient,
    @Optional() private readonly gtOutboundProcessor?: GtOutboundProcessorService,
    @Optional() private readonly gtWebhookQueueService?: GtWebhookQueueService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(
    input: OnboardAllianceTenantToGtInput,
  ): Promise<OnboardAllianceTenantToGtResult> {
    const gtCompanyId = resolveGtCompanyId(
      input.principalProfile.externalCompanyId,
      input.principalProfile.externalPmId,
    );
    const rawPropId = input.listing.externalPropertyId?.trim() || '';
    const gtPropertyId = /^\d+$/.test(rawPropId) ? rawPropId : null;

    if (!gtCompanyId || !gtPropertyId) {
      this.logger.warn(
        `Skipping automatic GT onboarding for offer=${input.offerUuid}: missing numeric company_id (${gtCompanyId ?? 'none'}) or externalPropertyId (${rawPropId || 'none'}). Leaving handoverStatus=GT_PENDING.`,
      );
      return {
        status: 'skipped_missing_mapping',
        userPropertyId: null,
        userPropertyUuid: null,
      };
    }

    const rawUnitId = input.listing.externalUnitId?.trim() || '';
    const gtUnitId = /^\d+$/.test(rawUnitId) ? Number(rawUnitId) : null;
    const unitName = (
      input.listing.externalUnitName?.trim() ||
      input.listing.title?.trim() ||
      'Unit'
    ).slice(0, 120);
    const blockName = (
      input.listing.externalPropertyLabel?.trim() ||
      input.listing.address?.trim() ||
      input.principalProfile.companyName?.trim() ||
      'Property'
    ).slice(0, 180);

    // Resolve matching upward_company (if synced via company.collect_rent_enabled)
    const matchedCompany = await this.prisma.upward_company
      .findFirst({
        where: { externalCompanyId: gtCompanyId },
        select: { id: true, platformId: true },
      })
      .catch(() => null);

    // Ensure the tenant has an upward_user_property record so Upward Pay My Home & GT tenant-app link cleanly
    const addressLine =
      [input.listing.address, input.listing.city, input.listing.state]
        .filter(Boolean)
        .join(', ') || blockName;

    let userProperty = await this.prisma.upward_user_property
      .findFirst({
        where: {
          userId: input.user.id,
          externalPropertyId: gtPropertyId,
          ...(gtUnitId ? { externalUnitId: String(gtUnitId) } : { unitName }),
          isPastTenancy: false,
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, uuid: true },
      })
      .catch(() => null);

    if (!userProperty) {
      const location = await this.prisma.upward_location.create({
        data: {
          address: addressLine,
          area: input.listing.city?.trim() || blockName,
          subarea: blockName,
          state: input.listing.state?.trim() || 'Lagos',
          country: input.listing.country?.trim() || 'Nigeria',
        },
        select: { id: true },
      });

      userProperty = await this.prisma.upward_user_property.create({
        data: {
          userId: input.user.id,
          companyId: matchedCompany?.id ?? null,
          platformId: matchedCompany?.platformId ?? null,
          locationId: location.id,
          blockName,
          unitName,
          residentType: 'TENANT',
          externalPropertyId: gtPropertyId,
          externalUnitId: gtUnitId ? String(gtUnitId) : null,
          rentAmount: input.tenancy.baseRent,
          rentStartDate: input.tenancy.rentStartDate,
          rentEndDate: input.tenancy.rentEndDate,
          rentType: input.tenancy.durationMonths <= 1 ? 'Monthly' : 'Annually',
          verificationStatus: 'PENDING',
          gtSyncStatus: 'QUEUED',
          isVerified: false,
        },
        select: { id: true, uuid: true },
      });
    }

    let signedPdfUrl: string | null = null;
    if (input.contract?.s3Key && this.s3Service) {
      try {
        signedPdfUrl = await this.s3Service.getDownloadUrl(input.contract.s3Key);
      } catch (err: any) {
        this.logger.warn(
          `Could not presign contract for GT onboarding (${input.offerUuid}): ${err?.message}`,
        );
      }
    }

    const formatYmd = (d: Date) => d.toISOString().slice(0, 10);
    const rentType: 'yearly' | 'monthly' | 'lease' =
      input.tenancy.durationMonths <= 1
        ? 'monthly'
        : input.tenancy.durationMonths > 12
          ? 'lease'
          : 'yearly';
    const leaseDuration = Math.max(1, Math.round(input.tenancy.durationMonths / 12));

    const payload: GtAllianceOnboardTenantPayload = {
      company_id: Number(gtCompanyId),
      property_id: Number(gtPropertyId),
      unit_id: gtUnitId,
      unit_name: unitName,
      alliance_deal_uuid: input.offerUuid,
      upward_user_id: input.user.uuid,
      upward_property_uuid: userProperty.uuid,
      tenant: {
        first_name: input.tenant.firstName || 'Tenant',
        last_name: input.tenant.lastName || 'User',
        email: input.tenant.email || null,
        phone: input.tenant.phone || null,
        is_corporate: false,
        corporate_name: null,
      },
      tenancy: {
        rent_amount: input.tenancy.baseRent,
        rent_currency: input.tenancy.currency || 'NGN',
        rent_type: rentType,
        lease_duration: leaseDuration,
        rent_start_date: formatYmd(input.tenancy.rentStartDate),
        rent_end_date: formatYmd(input.tenancy.rentEndDate),
      },
      payment: {
        amount_paid: input.payment.totalAmountPaid,
        rent_component_paid: input.tenancy.baseRent,
        payment_date: formatYmd(input.payment.paymentDate),
        payment_reference: input.payment.paymentReference,
        provider: 'paystack',
        breakdown: input.payment.breakdown,
      },
      contract:
        input.contract && signedPdfUrl
          ? {
              document_title: input.contract.title,
              signed_pdf_url: signedPdfUrl,
              signed_at: input.contract.signedAt.toISOString(),
            }
          : null,
    };

    const idempotencyKey = `alliance-onboard:${input.offerUuid}`;
    let outboxLog: { id: string; idempotencyKey: string | null };
    try {
      outboxLog = await this.prisma.upward_webhook_log.create({
        data: {
          platformId: matchedCompany?.platformId ?? null,
          event: 'alliance.tenant_onboarded',
          url: this.gtAllianceClient.getOnboardTenantUrl(),
          payload: payload as any,
          status: 'QUEUED',
          retries: 0,
          direction: 'OUTGOING',
          idempotencyKey,
        },
        select: { id: true, idempotencyKey: true },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        const existing = await this.prisma.upward_webhook_log.findUnique({
          where: { idempotencyKey },
          select: { id: true, idempotencyKey: true, status: true },
        });
        if (!existing || existing.status === 'SENT') {
          return {
            status: 'synced',
            userPropertyId: userProperty.id,
            userPropertyUuid: userProperty.uuid,
            outboxLogId: existing?.id,
          };
        }
        outboxLog = { id: existing.id, idempotencyKey: existing.idempotencyKey };
      } else {
        throw err;
      }
    }

    // Attempt immediate synchronous delivery via GtOutboundProcessorService;
    // on transient failure, enqueue into GtWebhookQueueService for automatic backoff retry.
    if (this.gtOutboundProcessor) {
      try {
        const proc = await this.gtOutboundProcessor.processOutboundLog(outboxLog.id);
        return {
          status: proc.status === 'dead_letter' ? 'dead_letter' : 'synced',
          userPropertyId: userProperty.id,
          userPropertyUuid: userProperty.uuid,
          outboxLogId: outboxLog.id,
        };
      } catch (err: any) {
        this.logger.warn(
          `Immediate GT onboarding failed for offer=${input.offerUuid} (will retry via outbox): ${err?.message || err}`,
        );
      }
    }

    if (this.gtWebhookQueueService) {
      void this.gtWebhookQueueService
        .enqueueOutbound(outboxLog.id, outboxLog.idempotencyKey)
        .catch((err: any) =>
          this.logger.warn(
            `Non-blocking GT onboarding enqueue failed for outbox=${outboxLog.id}: ${err?.message || err}`,
          ),
        );
    }

    return {
      status: 'queued',
      userPropertyId: userProperty.id,
      userPropertyUuid: userProperty.uuid,
      outboxLogId: outboxLog.id,
    };
  }
}
