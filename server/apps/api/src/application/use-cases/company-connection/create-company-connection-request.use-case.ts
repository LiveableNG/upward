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
  ResidentType,
} from './company-connection.dto'
import {
  formatStructuredUnitName,
  isNumericFlatValue,
  normalizeCompanyOnboardingConfig,
} from './onboarding-config.helper'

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
    const rawBlockName = dto.blockName?.trim() || ''
    const rawUnitName = dto.unitName?.trim() || ''
    const rawUnitBlock = dto.unitBlock?.trim() || ''
    const rawUnitFlat = dto.unitFlat?.trim() || ''
    const hasStructuredUnit = Boolean(rawUnitBlock && rawUnitFlat)

    if ((!rawBlockName && !dto.companyPropertyUuid) || (!rawUnitName && !hasStructuredUnit)) {
      throw new BadRequestException(
        'Both property and flat/unit number are required.',
      )
    }

    const user = await this.prisma.upward_user.findUnique({
      where: { uuid: userUuid },
    })
    if (!user) {
      throw new NotFoundException('Authenticated user profile not found.')
    }

    const residentType: ResidentType =
      dto.residentType === 'LANDLORD' ? 'LANDLORD' : 'TENANT'
    const isLandlord = residentType === 'LANDLORD'

    const rentAmount =
      !isLandlord &&
      typeof dto.rentAmount === 'number' &&
      !Number.isNaN(dto.rentAmount)
        ? Math.max(0, dto.rentAmount)
        : 0

    const company = await this.prisma.upward_company.findUnique({
      where: { uuid: dto.companyUuid },
    })

    const onboardingConfig = company
      ? normalizeCompanyOnboardingConfig((company as any).onboardingConfig)
      : null

    if (
      onboardingConfig?.unitInput?.mode === 'BLOCK_DROPDOWN_AND_FLAT' &&
      onboardingConfig.unitInput.flatInputType === 'NUMERIC' &&
      hasStructuredUnit &&
      !isNumericFlatValue(
        rawUnitFlat,
        onboardingConfig.unitInput.flatPrefix || 'Flat',
      )
    ) {
      throw new BadRequestException(
        `${onboardingConfig.unitInput.flatLabel || 'Flat'} number must contain numbers only.`,
      )
    }

    const unitName = hasStructuredUnit
      ? formatStructuredUnitName(
          rawUnitBlock,
          rawUnitFlat,
          onboardingConfig?.unitInput?.flatPrefix || 'Flat',
        )
      : rawUnitName

    if (!company || !company.platformId) {
      if (!rawBlockName) {
        throw new BadRequestException(
          'Both property and flat/unit number are required.',
        )
      }

      const pm = this.prisma.upward_property_manager?.findFirst
        ? await this.prisma.upward_property_manager.findFirst({
            where: {
              uuid: dto.companyUuid,
              isBlocked: false,
              isManuallyBlocked: false,
            },
          })
        : null

      if (!pm) {
        throw new NotFoundException('Selected property could not be found.')
      }

      return this.executeForInternalPm(user, pm, {
        blockName: rawBlockName,
        unitName,
        residentType,
        entryMethod: dto.entryMethod,
        rentAmount,
      })
    }

    let selectedCompanyProperty: {
      id: number
      externalPropertyId: string
      label: string
      address: string | null
    } | null = null

    if (
      dto.companyPropertyUuid &&
      this.prisma.upward_company_property?.findFirst
    ) {
      selectedCompanyProperty =
        await this.prisma.upward_company_property.findFirst({
          where: {
            uuid: dto.companyPropertyUuid,
            companyId: company.id,
            isActive: true,
          },
          select: {
            id: true,
            externalPropertyId: true,
            label: true,
            address: true,
          },
        })

      if (!selectedCompanyProperty) {
        throw new BadRequestException(
          'Selected property does not belong to this community.',
        )
      }
    } else if (
      rawBlockName &&
      this.prisma.upward_company_property?.findFirst
    ) {
      selectedCompanyProperty =
        await this.prisma.upward_company_property.findFirst({
          where: {
            companyId: company.id,
            isActive: true,
            label: { equals: rawBlockName, mode: 'insensitive' },
          },
          select: {
            id: true,
            externalPropertyId: true,
            label: true,
            address: true,
          },
        })
    }

    const blockName = selectedCompanyProperty?.label || rawBlockName
    if (!blockName) {
      throw new BadRequestException(
        'Both property and flat/unit number are required.',
      )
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
    const locationAddress = selectedCompanyProperty?.address || formattedAddress

    const firstName = this.safeDecrypt(user.firstName)
    const lastName = this.safeDecrypt(user.lastName)
    const userEmail = user.email ? this.safeDecrypt(user.email) : null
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
              address: locationAddress,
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
              address: locationAddress,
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
                residentType,
                companyPropertyId: selectedCompanyProperty?.id ?? null,
                externalPropertyId:
                  selectedCompanyProperty?.externalPropertyId ?? null,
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
                residentType,
                companyPropertyId: selectedCompanyProperty?.id ?? null,
                externalPropertyId:
                  selectedCompanyProperty?.externalPropertyId ?? null,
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

          const numericPropertyId = selectedCompanyProperty?.externalPropertyId
            ? /^\d+$/.test(selectedCompanyProperty.externalPropertyId)
              ? Number(selectedCompanyProperty.externalPropertyId)
              : selectedCompanyProperty.externalPropertyId
            : null

          const idempotencyKey = `tenant.created:${property.uuid}:${crypto.randomUUID()}`

          const webhookPayload = {
            event: 'tenant.created',
            data: {
              goodtenant_company_id: numericCompanyId,
              goodtenant_property_id: numericPropertyId,
              upward_user_id: user.uuid,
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
      residentType:
        (savedProperty as { residentType?: string }).residentType === 'LANDLORD'
          ? 'LANDLORD'
          : residentType,
      entryMethod: dto.entryMethod,
      rentAmount: savedProperty.rentAmount ?? rentAmount,
      rejectionReason: null,
      createdAt: savedProperty.createdAt.toISOString(),
      updatedAt: savedProperty.updatedAt.toISOString(),
    }
  }

  private async executeForInternalPm(
    user: { id: number; uuid: string },
    pm: {
      id: number
      uuid: string
      businessName?: string | null
      firstName?: string | null
      lastName?: string | null
      pmType?: string | null
      profilePic?: string | null
    },
    input: {
      blockName: string
      unitName: string
      residentType: ResidentType
      entryMethod: CreateCompanyConnectionRequestDto['entryMethod']
      rentAmount: number
    },
  ): Promise<CompanyConnectionRecordDto> {
    const businessName = this.safeDecrypt(pm.businessName)
    const fullName = [
      this.safeDecrypt(pm.firstName),
      this.safeDecrypt(pm.lastName),
    ]
      .filter(Boolean)
      .join(' ')
      .trim()
    const pmDisplayName = businessName || fullName || 'Property Manager'
    const formattedAddress = [input.blockName, input.unitName, pmDisplayName]
      .filter(Boolean)
      .join(', ')

    const now = new Date()
    const oneYearLater = new Date(now)
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1)

    const savedProperty = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_user_property.findFirst({
        where: {
          userId: user.id,
          pmId: pm.id,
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
            area: pmDisplayName,
            subarea: input.blockName,
            state: 'Lagos',
            country: 'Nigeria',
          },
        })
        locationId = existing.locationId
      } else {
        const location = await tx.upward_location.create({
          data: {
            address: formattedAddress,
            area: pmDisplayName,
            subarea: input.blockName,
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
              companyId: null,
              platformId: null,
              blockName: input.blockName,
              unitName: input.unitName,
              residentType: input.residentType,
              connectionEntryMethod: input.entryMethod,
              rentAmount: input.rentAmount,
              verificationStatus: 'PENDING',
              isVerified: false,
              rejectionReason: null,
            },
          })
        : await tx.upward_user_property.create({
            data: {
              userId: user.id,
              pmId: pm.id,
              companyId: null,
              platformId: null,
              locationId,
              blockName: input.blockName,
              unitName: input.unitName,
              residentType: input.residentType,
              connectionEntryMethod: input.entryMethod,
              rentAmount: input.rentAmount,
              verificationStatus: 'PENDING',
              isVerified: false,
              rejectionReason: null,
            },
          })

      if (tx.upward_tenant_join_request) {
        const existingJoin = await tx.upward_tenant_join_request.findFirst({
          where: {
            ownerPmId: pm.id,
            userId: user.id,
            userPropertyId: property.id,
            status: 'PENDING',
          },
        })

        if (existingJoin) {
          await tx.upward_tenant_join_request.update({
            where: { id: existingJoin.id },
            data: {
              address: formattedAddress,
              area: pmDisplayName,
              subarea: input.blockName,
              residentType: input.residentType,
              rentAmount: input.rentAmount,
            },
          })
        } else {
          await tx.upward_tenant_join_request.create({
            data: {
              ownerPmId: pm.id,
              userId: user.id,
              userPropertyId: property.id,
              residentType: input.residentType,
              status: 'PENDING',
              address: formattedAddress,
              area: pmDisplayName,
              subarea: input.blockName,
              state: 'Lagos',
              country: 'Nigeria',
              rentAmount: input.rentAmount,
              rentType: 'Annually',
              rentStartDate: now,
              rentEndDate: oneYearLater,
              tenancyStatus: 'NEW_CYCLE',
              initialAmountPaid: 0,
            },
          })
        }
      }

      return property
    })

    return {
      propertyUuid: savedProperty.uuid,
      status: 'PENDING',
      company: {
        uuid: pm.uuid,
        name: pmDisplayName,
        address: pm.pmType || null,
        logoUrl: pm.profilePic ?? null,
      },
      blockName: savedProperty.blockName ?? input.blockName,
      unitName: savedProperty.unitName ?? input.unitName,
      residentType:
        (savedProperty as { residentType?: string }).residentType === 'LANDLORD'
          ? 'LANDLORD'
          : input.residentType,
      entryMethod: input.entryMethod,
      rentAmount: savedProperty.rentAmount ?? input.rentAmount,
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
