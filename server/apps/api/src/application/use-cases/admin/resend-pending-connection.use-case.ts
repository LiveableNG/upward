import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import * as crypto from 'crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { GtWebhookQueueService } from '../../../infrastructure/queues/gt-webhooks/gt-webhook-queue.service'

export interface ResendPendingConnectionResult {
  propertyUuid: string
  webhookLogId: string
  status: 'QUEUED'
  goodtenantCompanyId: number | string
  goodtenantPropertyId: number | string | null
  unitName: string
}

@Injectable()
export class ResendPendingConnectionUseCase {
  private readonly logger = new Logger(ResendPendingConnectionUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly gtWebhookQueueService?: GtWebhookQueueService,
  ) {}

  private safeDecrypt(value?: string | null): string {
    if (!value) return ''
    try {
      return this.encryption.decrypt(value).trim()
    } catch {
      return value.trim()
    }
  }

  async execute(propertyUuid: string): Promise<ResendPendingConnectionResult> {
    const property = await this.prisma.upward_user_property.findUnique({
      where: { uuid: propertyUuid },
      include: {
        user: true,
        company: true,
        companyProperty: true,
      },
    })

    if (!property) {
      throw new NotFoundException(`Connection '${propertyUuid}' not found.`)
    }

    if (
      property.verificationStatus === 'APPROVED' ||
      property.isVerified ||
      Boolean(property.externalUnitId)
    ) {
      throw new BadRequestException(
        'Cannot resend an approved, verified, or already linked external unit connection.',
      )
    }

    const company = property.company
    if (!company || !company.platformId) {
      throw new BadRequestException(
        'Connection is not linked to an external platform company.',
      )
    }

    const platformId = company.platformId
    const platform = await this.prisma.upward_platform.findUnique({
      where: { id: platformId },
      select: { webhookUrl: true },
    })

    if (!platform?.webhookUrl) {
      throw new BadRequestException(
        'Platform webhook URL is not configured for this community.',
      )
    }

    let resolvedCompanyProperty: {
      id: number
      externalPropertyId: string
      label: string
    } | null = property.companyProperty
      ? {
          id: property.companyProperty.id,
          externalPropertyId: property.companyProperty.externalPropertyId,
          label: property.companyProperty.label,
        }
      : null

    if (!resolvedCompanyProperty && this.prisma.upward_company_property?.findMany) {
      const activeProps = await this.prisma.upward_company_property.findMany({
        where: {
          companyId: company.id,
          isActive: true,
        },
        select: {
          id: true,
          externalPropertyId: true,
          label: true,
        },
      })

      if (property.blockName) {
        const targetLabel = property.blockName.trim().toLowerCase()
        const matched = activeProps.find(
          (cp) => cp.label.trim().toLowerCase() === targetLabel,
        )
        if (matched) resolvedCompanyProperty = matched
      }

      if (!resolvedCompanyProperty && activeProps.length === 1) {
        resolvedCompanyProperty = activeProps[0] ?? null
      }
    }

    const firstName = this.safeDecrypt(property.user.firstName)
    const lastName = this.safeDecrypt(property.user.lastName)
    const userEmail = this.safeDecrypt(property.user.email)
    const rawPhone = this.safeDecrypt(property.user.phone)
    const userPhone = rawPhone || null

    const goodtenantCompanyId: number | string =
      company.externalCompanyId && /^\d+$/.test(company.externalCompanyId)
        ? Number(company.externalCompanyId)
        : company.externalCompanyId || company.uuid

    const goodtenantPropertyId: number | string | null =
      resolvedCompanyProperty?.externalPropertyId
        ? /^\d+$/.test(resolvedCompanyProperty.externalPropertyId)
          ? Number(resolvedCompanyProperty.externalPropertyId)
          : resolvedCompanyProperty.externalPropertyId
        : null

    const unitName = property.unitName?.trim() || ''
    const isLandlord = property.residentType === 'LANDLORD'
    const idempotencyKey = `tenant.created:${property.uuid}:${crypto.randomUUID()}`

    const webhookPayload = {
      event: 'tenant.created',
      data: {
        goodtenant_company_id: goodtenantCompanyId,
        goodtenant_property_id: goodtenantPropertyId,
        upward_user_id: property.user.uuid,
        tenant: {
          first_name: firstName,
          last_name: lastName,
          email: userEmail || null,
          phone: userPhone,
          is_landlord: isLandlord,
        },
        unit: {
          name: unitName,
        },
      },
    }

    const outbox = await this.prisma.$transaction(async (tx) => {
      await tx.upward_user_property.update({
        where: { id: property.id },
        data: {
          verificationStatus: 'PENDING',
          gtSyncStatus: 'QUEUED',
          rejectionReason: null,
          platformId,
          ...(resolvedCompanyProperty && !property.companyPropertyId
            ? {
                companyPropertyId: resolvedCompanyProperty.id,
                externalPropertyId: resolvedCompanyProperty.externalPropertyId,
              }
            : {}),
        },
      })

      return tx.upward_webhook_log.create({
        data: {
          platformId,
          event: 'tenant.created',
          url: platform.webhookUrl!,
          payload: webhookPayload,
          status: 'QUEUED',
          retries: 0,
          direction: 'OUTGOING',
          idempotencyKey,
        },
        select: {
          id: true,
          idempotencyKey: true,
        },
      })
    })

    if (this.gtWebhookQueueService) {
      void this.gtWebhookQueueService
        .enqueueOutbound(outbox.id, outbox.idempotencyKey)
        .catch((err: any) =>
          this.logger.warn(
            `Non-blocking GT enqueue failed for outbox=${outbox.id}: ${err?.message || err}`,
          ),
        )
    }

    return {
      propertyUuid: property.uuid,
      webhookLogId: outbox.id,
      status: 'QUEUED',
      goodtenantCompanyId,
      goodtenantPropertyId,
      unitName,
    }
  }
}
