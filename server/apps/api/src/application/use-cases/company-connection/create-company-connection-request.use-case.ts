import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { WebhookService } from '../../../shared/infrastructure/common/webhook/webhook.service'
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
    private readonly webhookService: WebhookService,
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

    const companyName = this.safeDecrypt(company.name) || 'Estate'
    const companyAddress = company.address
      ? this.safeDecrypt(company.address)
      : null
    const companyEmail = company.email ? this.safeDecrypt(company.email) : null

    const formattedAddress = [blockName, unitName, companyName]
      .filter(Boolean)
      .join(', ')

    // Update existing pending/rejected request for this (user, company) in place to avoid duplicates
    const existing = await this.prisma.upward_user_property.findFirst({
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
      await this.prisma.upward_location.update({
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
      const location = await this.prisma.upward_location.create({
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

    const rentAmount =
      typeof dto.rentAmount === 'number' && !Number.isNaN(dto.rentAmount)
        ? Math.max(0, dto.rentAmount)
        : 0

    let savedProperty: any
    if (existing) {
      savedProperty = await this.prisma.upward_user_property.update({
        where: { id: existing.id },
        data: {
          locationId,
          blockName,
          unitName,
          connectionEntryMethod: dto.entryMethod,
          connectCodeId,
          rentAmount,
          platformId: company.platformId,
          verificationStatus: 'PENDING',
          isVerified: false,
          rejectionReason: null,
        },
      })
    } else {
      savedProperty = await this.prisma.upward_user_property.create({
        data: {
          userId: user.id,
          companyId: company.id,
          platformId: company.platformId,
          locationId,
          blockName,
          unitName,
          connectionEntryMethod: dto.entryMethod,
          connectCodeId,
          rentAmount,
          verificationStatus: 'PENDING',
          isVerified: false,
          rejectionReason: null,
        },
      })
    }

    const firstName = this.safeDecrypt(user.firstName)
    const lastName = this.safeDecrypt(user.lastName)
    const userEmail = this.safeDecrypt(user.email)
    const userPhone = user.phone ? this.safeDecrypt(user.phone) : null

    const webhookPayload = {
      propertyUuid: savedProperty.uuid,
      requestType: 'COMPANY_CONNECTION',
      entryMethod: dto.entryMethod,
      targetContext: {
        company: {
          uuid: company.uuid,
          name: companyName,
          email: companyEmail,
        },
        manager: null,
      },
      tenant: {
        userUuid: user.uuid,
        firstName,
        lastName,
        email: userEmail,
        phone: userPhone,
      },
      claimedDetails: {
        blockName,
        unitName,
        address: formattedAddress,
        rentAmount,
      },
      createdAt: savedProperty.createdAt.toISOString(),
    }

    await this.webhookService
      .sendWebhook(
        company.platformId,
        'property_verification.requested',
        webhookPayload,
      )
      .catch((err: any) =>
        this.logger.error(
          `Failed to dispatch company connection webhook for property ${savedProperty.uuid}: ${err?.message || err}`,
        ),
      )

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
