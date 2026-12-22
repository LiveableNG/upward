import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common'
import * as crypto from 'crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CompanyConnectionCacheService } from './company-connection-cache.service'
import { GtCompanyCollectRentEnabledData } from './gt-webhook.dto'

export interface HandleGtCompanyEnabledResult {
  companyUuid: string
  externalCompanyId: string
  collectRentEnabled: boolean
  signupCode: string | null
  linkToken: string | null
  propertiesSynced?: number
}

@Injectable()
export class HandleGtCompanyEnabledUseCase {
  private readonly logger = new Logger(HandleGtCompanyEnabledUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly cache?: CompanyConnectionCacheService,
  ) {}

  async execute(
    platformId: number,
    data: GtCompanyCollectRentEnabledData,
  ): Promise<HandleGtCompanyEnabledResult> {
    if (data?.id === undefined || data?.id === null || !data?.name?.trim()) {
      throw new BadRequestException(
        'company.collect_rent_enabled payload requires data.id and data.name',
      )
    }

    const externalCompanyId = String(data.id).trim()
    const cleanName = data.name.trim()
    const cleanEmail = data.email?.trim() || null
    const cleanPhone = data.phone?.trim() || null
    const cleanAddress = data.address?.trim() || null
    const whitelabelCode = data.whitelabel_code?.trim() || null
    const collectRentEnabled =
      data.upward_settings?.enable_collect_rent !== undefined
        ? Boolean(data.upward_settings.enable_collect_rent)
        : true

    const emailHash = cleanEmail ? this.encryption.hash(cleanEmail) : null
    const phoneHash = cleanPhone ? this.encryption.hash(cleanPhone) : null
    const nameHash = this.encryption.hash(cleanName)

    let company = await this.prisma.upward_company.findUnique({
      where: {
        platformId_externalCompanyId: {
          platformId,
          externalCompanyId,
        },
      },
    })

    if (!company && emailHash) {
      const byEmail = await this.prisma.upward_company.findUnique({
        where: { emailHash },
      })
      if (
        byEmail &&
        (!byEmail.externalCompanyId ||
          byEmail.externalCompanyId === externalCompanyId)
      ) {
        company = byEmail
      }
    }

    if (!company && nameHash) {
      const byName = await this.prisma.upward_company.findFirst({
        where: {
          platformId,
          nameHash,
          externalCompanyId: null,
        },
        orderBy: { createdAt: 'asc' },
      })
      if (byName) {
        company = byName
      }
    }

    const encryptedPayload = {
      name: this.encryption.encrypt(cleanName),
      nameHash,
      ...(cleanAddress ? { address: this.encryption.encrypt(cleanAddress) } : {}),
      email: cleanEmail ? this.encryption.encrypt(cleanEmail) : null,
      emailHash,
      phone: cleanPhone ? this.encryption.encrypt(cleanPhone) : null,
      phoneHash,
      platformId,
      externalCompanyId,
      whitelabelCode,
      collectRentEnabled,
    }

    if (company) {
      company = await this.prisma.upward_company.update({
        where: { id: company.id },
        data: encryptedPayload,
      })
    } else {
      company = await this.prisma.upward_company.create({
        data: encryptedPayload,
      })
    }

    let signupCode: string | null = null
    let linkToken: string | null = null

    if (collectRentEnabled) {
      const existingCode =
        await this.prisma.upward_company_connect_code.findFirst({
          where: { companyId: company.id, isActive: true },
          orderBy: { createdAt: 'desc' },
        })

      if (existingCode) {
        signupCode = existingCode.code
        linkToken = existingCode.linkToken
      } else {
        const created = await this.createUniqueCodeForCompany(
          company.id,
          whitelabelCode || cleanName,
          cleanName,
        )
        signupCode = created.code
        linkToken = created.linkToken
      }
    } else {
      await this.prisma.upward_company_connect_code.updateMany({
        where: { companyId: company.id, isActive: true },
        data: { isActive: false },
      })
    }

    let propertiesSynced = 0
    if (
      Array.isArray(data.properties) &&
      this.prisma.upward_company_property?.upsert
    ) {
      const syncedExternalIds: string[] = []
      for (const prop of data.properties) {
        if (
          prop?.id === undefined ||
          prop?.id === null ||
          !prop?.label?.trim()
        ) {
          continue
        }
        const propExternalId = String(prop.id).trim()
        const propLabel = prop.label.trim()
        const propAddress = prop.address?.trim() || null

        await this.prisma.upward_company_property.upsert({
          where: {
            companyId_externalPropertyId: {
              companyId: company.id,
              externalPropertyId: propExternalId,
            },
          },
          update: {
            label: propLabel,
            address: propAddress,
            isActive: true,
          },
          create: {
            companyId: company.id,
            externalPropertyId: propExternalId,
            label: propLabel,
            address: propAddress,
            isActive: true,
          },
        })
        syncedExternalIds.push(propExternalId)
      }

      if (this.prisma.upward_company_property?.updateMany) {
        await this.prisma.upward_company_property.updateMany({
          where: {
            companyId: company.id,
            isActive: true,
            ...(syncedExternalIds.length > 0
              ? { externalPropertyId: { notIn: syncedExternalIds } }
              : {}),
          },
          data: { isActive: false },
        })
      }
      propertiesSynced = syncedExternalIds.length
    }

    await this.cache?.invalidateAll()

    this.logger.log(
      `Processed company.collect_rent_enabled for company=${company.uuid} (extId=${externalCompanyId}, enabled=${collectRentEnabled}, properties=${propertiesSynced})`,
    )

    return {
      companyUuid: company.uuid,
      externalCompanyId,
      collectRentEnabled,
      signupCode,
      linkToken,
      propertiesSynced,
    }
  }

  private async createUniqueCodeForCompany(
    companyId: number,
    rawBase: string,
    companyName: string,
  ): Promise<{ code: string; linkToken: string }> {
    const base =
      rawBase
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 10) || 'PROP'

    const linkToken = `${base.toLowerCase()}-${crypto.randomBytes(6).toString('hex')}`

    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix =
        attempt === 0
          ? ''
          : attempt === 1
            ? '01'
            : crypto.randomBytes(2).toString('hex').toUpperCase()
      const candidateCode = `${base}${suffix}`

      const collision = await this.prisma.upward_company_connect_code.findUnique({
        where: { code: candidateCode },
        select: { id: true },
      })
      if (collision) continue

      const created = await this.prisma.upward_company_connect_code.create({
        data: {
          companyId,
          code: candidateCode,
          linkToken,
          label: `${companyName} Default Code`,
          isActive: true,
        },
      })
      return { code: created.code, linkToken: created.linkToken }
    }

    const fallbackCode = `${base}${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    const created = await this.prisma.upward_company_connect_code.create({
      data: {
        companyId,
        code: fallbackCode,
        linkToken,
        label: `${companyName} Default Code`,
        isActive: true,
      },
    })
    return { code: created.code, linkToken: created.linkToken }
  }
}
