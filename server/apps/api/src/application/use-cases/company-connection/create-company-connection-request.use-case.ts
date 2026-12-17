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
import {
  CompanyConnectionRecordDto,
  CreateCompanyConnectionRequestDto,
} from './company-connection.dto'

@Injectable()
export class CreateCompanyConnectionRequestUseCase {
  private readonly logger = new Logger(CreateCompanyConnectionRequestUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly gtWebhookQueueService?: GtWebhookQueueService,
  ) {}

  async execute(
    userUuid: string,
    dto: CreateCompanyConnectionRequestDto,
  ): Promise<CompanyConnectionRecordDto> {
    const blockName = dto.blockName?.trim()
    const unitName = dto.unitName?.trim()

    if (!blockName || !unitName) {
      throw new BadRequestException(
        'Both block and flat/unit number are required.',
      )
    }

    const user = await this.prisma.upward_user.findUnique({
      where: { uuid: userUuid },
    })
    if (!user) {
      throw new NotFoundException('Authenticated user profile not found.')
    }

    const company = await this.prisma.upward_company.findUnique({
      where: { uuid: dto.companyUuid },
    })
    if (!company || !company.platformId) {
      throw new NotFoundException('Selected property could not be found.')
    }

    let connectCodeId: number | null = null
    if (dto.connectCodeUuid) {
      const codeRecord =
        await this.prisma.upward_company_connect_code.findUnique({
          where: { uuid: dto.connectCodeUuid },
        })
      const isExpired =
        !codeRecord ||
        !codeRecord.isActive ||
        codeRecord.companyId !== company.id ||
        (codeRecord.expiresAt !== null &&
          codeRecord.expiresAt.getTime() <= Date.now())

      if (isExpired) {
        throw new BadRequestException({
          code: 'CODE_EXPIRED',
          message:
            'This property code is no longer active. Please contact your property manager.',
        })
      }
      connectCodeId = codeRecord.id
    }

    const companyName = this.safeDecrypt(company.name) || 'Property'
    const companyAddress = company.address
      ? this.safeDecrypt(company.address)
      : null

    const formattedAddress = [blockName, unitName, companyName]
      .filter(Boolean)
      .join(', ')

    const rentAmount =
      typeof dto.rentAmount === 'number' && !Number.isNaN(dto.rentAmount)
        ? Math.max(0, dto.rentAmount)
        : 0

    const firstName = this.safeDecrypt(user.firstName)
    const lastName = this.safeDecrypt(user.lastName)
    const userEmail = this.safeDecrypt(user.email)
    const userPhone = user.phone ? this.safeDecrypt(user.phone) : null

    const platformId = company.platformId

    const { savedProperty, outboxLog } = await this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.upward_user_property.findFirst({
          where: {
            userId: user.id,
            companyId: company.id,
            isPastTenancy: false,
            isVerified: false,
          },
          orderBy: { updatedAt: 'desc' },
        })

        let locationId: number
        if (existing?.locationId) {
          await tx.upward_location.update({
            where: { id: existing.locationId },
            data: {
              address: formattedAddress,
              area: companyAddress || companyName,
              subarea: blockName,
              state: 'Lagos',
              country: 'Nigeria',
            },
          })
          locationId = existing.locationId
        } else {
          const location = await tx.upward_location.create({
            data: {
              address: formattedAddress,
              area: companyAddress || companyName,
              subarea: blockName,
              state: 'Lagos',
              country: 'Nigeria',
            },
          })
          locationId = location.id
        }

        const property = existing
          ? await tx.upward_user_property.update({
              where: { id: existing.id },
              data: {
                locationId,
                blockName,
                unitName,
                connectionEntryMethod: dto.entryMethod,
                connectCodeId,
                rentAmount,
                platformId,
                verificationStatus: 'PENDING',
                gtSyncStatus: 'QUEUED',
                isVerified: false,
                rejectionReason: null,
              },
            })
          : await tx.upward_user_property.create({
              data: {
                userId: user.id,
                companyId: company.id,
                platformId,
                locationId,
                blockName,
                unitName,
                connectionEntryMethod: dto.entryMethod,
                connectCodeId,
                rentAmount,
                verificationStatus: 'PENDING',
                gtSyncStatus: 'QUEUED',
                isVerified: false,
                rejectionReason: null,
              },
            })

        const platform = await tx.upward_platform.findUnique({
          where: { id: platformId },
          select: { webhookUrl: true },
        })

        let createdOutbox: { id: string; idempotencyKey: string | null } | null =
          null

        if (platform?.webhookUrl) {
          const numericCompanyId =
            company.externalCompanyId && /^\d+$/.test(company.externalCompanyId)
              ? Number(company.externalCompanyId)
              : company.externalCompanyId || company.uuid

          const idempotencyKey = `tenant.created:${property.uuid}:${crypto.randomUUID()}`

          const webhookPayload = {
            event: 'tenant.created',
            data: {
              goodtenant_company_id: numericCompanyId,
              company_id: numericCompanyId,
              company_uuid: company.uuid,
              upward_user_id: user.uuid,
              property_uuid: property.uuid,
              entry_method: dto.entryMethod,
              tenant: {
                first_name: firstName,
                last_name: lastName,
                phone: userPhone,
                email: userEmail || null,
              },
              property: {
                label: companyName,
                address: companyAddress || formattedAddress,
                country: 'Nigeria',
                state: 'Lagos',
              },
              unit: {
                block: blockName,
                name: `${blockName}, ${unitName}`,
                unit_name: unitName,
              },
              created_at: property.createdAt.toISOString(),
            },
          }

          createdOutbox = await tx.upward_webhook_log.create({
            data: {
              platformId,
              event: 'tenant.created',
              url: platform.webhookUrl,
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
        }

        return { savedProperty: property, outboxLog: createdOutbox }
      },
    )

    if (outboxLog && this.gtWebhookQueueService) {
      // Fail-fast non-blocking enqueue; Postgres outbox reconciler guarantees delivery
      void this.gtWebhookQueueService
        .enqueueOutbound(outboxLog.id, outboxLog.idempotencyKey)
        .catch((err: any) =>
          this.logger.warn(
            `Non-blocking GT enqueue failed for outbox=${outboxLog.id}: ${err?.message || err}`,
          ),
        )
    }

    return {
      propertyUuid: savedProperty.uuid,
      status: 'PENDING',
      company: {
        uuid: company.uuid,
        name: companyName,
        address: companyAddress,
        logoUrl: company.logoUrl ?? null,
      },
      blockName: savedProperty.blockName ?? blockName,
      unitName: savedProperty.unitName ?? unitName,
      entryMethod: dto.entryMethod,
      rentAmount: savedProperty.rentAmount ?? rentAmount,
      rejectionReason: null,
      createdAt: savedProperty.createdAt.toISOString(),
      updatedAt: savedProperty.updatedAt.toISOString(),
    }
  }

  private safeDecrypt(value: string | null | undefined): string {
    if (!value) return ''
    try {
      return this.encryption.decrypt(value)
    } catch {
      return value
    }
  }
}
