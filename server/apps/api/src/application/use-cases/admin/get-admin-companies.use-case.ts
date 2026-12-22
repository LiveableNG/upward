import { Injectable, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import {
  CompanyOnboardingConfigDto,
  normalizeCompanyOnboardingConfig,
} from '../company-connection/onboarding-config.helper'

export interface GetAdminCompaniesParams {
  page?: number
  limit?: number
  search?: string
  status?: 'ALL' | 'ENABLED' | 'DISABLED'
}

export interface AdminCompanyConnectCodeDto {
  uuid: string
  code: string
  linkToken: string
  connectLink: string
  label: string | null
  isActive: boolean
  expiresAt: Date | null
  createdAt: Date
}

export interface AdminCompanyPropertyDto {
  id: number
  uuid: string
  externalPropertyId: string
  label: string
  address: string | null
}

export interface AdminCompanyListItemDto {
  id: number
  uuid: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  externalCompanyId: string | null
  whitelabelCode: string | null
  collectRentEnabled: boolean
  onboardingConfig: CompanyOnboardingConfigDto | null
  platformName: string | null
  activeCode: string | null
  linkToken: string | null
  connectLink: string | null
  connectCodes: AdminCompanyConnectCodeDto[]
  syncedProperties: AdminCompanyPropertyDto[]
  syncedPropertiesCount: number
  connectedTenantsCount: number
  createdAt: Date
  updatedAt: Date
}

export interface GetAdminCompaniesResult {
  data: AdminCompanyListItemDto[]
  meta: {
    total: number
    page: number
    limit: number
    totalPages: number
    totalCompanies: number
    enabledCount: number
    totalSyncedProperties: number
  }
}

@Injectable()
export class GetAdminCompaniesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private resolvePayAppBaseUrl(): string {
    const rawBaseUrl =
      this.configService?.get<string>('PAY_APP_URL') ||
      this.configService?.get<string>('UPWARD_PAY_URL') ||
      this.configService?.get<string>('FRONTEND_URL') ||
      process.env.PAY_APP_URL ||
      process.env.UPWARD_PAY_URL ||
      process.env.FRONTEND_URL ||
      'https://upward.goodtenants.io'

    return rawBaseUrl.split(',')[0]!.trim().replace(/\/+$/, '')
  }

  private safeDecrypt(value: string | null | undefined): string {
    if (!value) return ''
    try {
      return this.encryption.decrypt(value).trim()
    } catch {
      return String(value).trim()
    }
  }

  async execute(params?: GetAdminCompaniesParams): Promise<GetAdminCompaniesResult> {
    const page = Math.max(1, Number(params?.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(params?.limit) || 20))
    const search = params?.search?.trim().toLowerCase() || ''
    const status = params?.status || 'ALL'
    const payAppBaseUrl = this.resolvePayAppBaseUrl()

    const companies = await this.prisma.upward_company.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        platform: { select: { id: true, name: true } },
        connectCodes: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            uuid: true,
            code: true,
            linkToken: true,
            label: true,
            isActive: true,
            expiresAt: true,
            createdAt: true,
          },
        },
        companyProperties: {
          where: { isActive: true },
          orderBy: { label: 'asc' },
          select: {
            id: true,
            uuid: true,
            externalPropertyId: true,
            label: true,
            address: true,
          },
        },
        _count: { select: { properties: true } },
      },
    })

    const mapped: AdminCompanyListItemDto[] = companies.map((company) => {
      const activeCodeRow = company.connectCodes.find((c) => c.isActive) ?? null
      const displayCodeRow = activeCodeRow ?? company.connectCodes[0] ?? null
      const name = this.safeDecrypt(company.name) || 'Unnamed Company'
      const email = this.safeDecrypt(company.email) || null
      const phone = this.safeDecrypt(company.phone) || null
      const address = this.safeDecrypt(company.address) || null

      return {
        id: company.id,
        uuid: company.uuid,
        name,
        email,
        phone,
        address,
        externalCompanyId: company.externalCompanyId ?? null,
        whitelabelCode: company.whitelabelCode ?? null,
        collectRentEnabled: company.collectRentEnabled,
        onboardingConfig: normalizeCompanyOnboardingConfig(
          (company as any).onboardingConfig,
        ),
        platformName: company.platform?.name ?? null,
        activeCode: activeCodeRow?.code ?? null,
        linkToken: displayCodeRow?.linkToken ?? null,
        connectLink: displayCodeRow?.linkToken
          ? `${payAppBaseUrl}/connect/${displayCodeRow.linkToken}`
          : null,
        connectCodes: company.connectCodes.map((c) => ({
          uuid: c.uuid,
          code: c.code,
          linkToken: c.linkToken,
          connectLink: `${payAppBaseUrl}/connect/${c.linkToken}`,
          label: c.label ?? null,
          isActive: c.isActive,
          expiresAt: c.expiresAt ?? null,
          createdAt: c.createdAt,
        })),
        syncedProperties: company.companyProperties.map((prop) => ({
          id: prop.id,
          uuid: prop.uuid,
          externalPropertyId: prop.externalPropertyId,
          label: prop.label,
          address: prop.address ?? null,
        })),
        syncedPropertiesCount: company.companyProperties.length,
        connectedTenantsCount: company._count.properties,
        createdAt: company.createdAt,
        updatedAt: company.updatedAt,
      }
    })

    mapped.sort((a, b) => {
      if (a.collectRentEnabled !== b.collectRentEnabled) return a.collectRentEnabled ? -1 : 1
      return b.createdAt.getTime() - a.createdAt.getTime()
    })

    const totalCompanies = mapped.length
    const enabledCount = mapped.filter((c) => c.collectRentEnabled).length
    const totalSyncedProperties = mapped.reduce((sum, c) => sum + c.syncedPropertiesCount, 0)

    const statusFiltered =
      status === 'ENABLED'
        ? mapped.filter((c) => c.collectRentEnabled)
        : status === 'DISABLED'
          ? mapped.filter((c) => !c.collectRentEnabled)
          : mapped

    const filtered = search
      ? statusFiltered.filter((company) => {
          const baseFields = [
            company.name,
            company.email,
            company.phone,
            company.externalCompanyId,
            company.whitelabelCode,
            company.activeCode,
            company.linkToken,
          ]
          if (baseFields.some((value) => value && value.toLowerCase().includes(search))) {
            return true
          }
          return company.syncedProperties.some(
            (prop) =>
              prop.label.toLowerCase().includes(search) ||
              (prop.address && prop.address.toLowerCase().includes(search)),
          )
        })
      : statusFiltered

    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const start = (page - 1) * limit
    const paginatedItems = filtered.slice(start, start + limit)

    return {
      data: paginatedItems,
      meta: {
        total,
        page,
        limit,
        totalPages,
        totalCompanies,
        enabledCount,
        totalSyncedProperties,
      },
    }
  }
}
