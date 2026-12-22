import { Injectable, Optional } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CompanyConnectionCacheService } from './company-connection-cache.service'
import {
  ConnectableCompanyDto,
  ConnectableManagerDto,
} from './company-connection.dto'
import { normalizeCompanyOnboardingConfig } from './onboarding-config.helper'

interface CachedCompanySearchEntry {
  company: ConnectableCompanyDto
  companyEmail: string
  phoneDigits: string
  managers: ConnectableManagerDto[]
}

@Injectable()
export class SearchConnectableCompaniesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly cache?: CompanyConnectionCacheService,
  ) {}

  async execute(query?: string): Promise<ConnectableCompanyDto[]> {
    const trimmed = (query || '').trim().toLowerCase()
    if (trimmed.length < 2) {
      return []
    }

    const queryDigits = trimmed.replace(/\D/g, '')
    const entries = await this.loadCatalog()

    await this.cache?.setConnectableCompanies(entries.map((e) => e.company))

    const mapped: ConnectableCompanyDto[] = []

    for (const entry of entries) {
      let matchedManager: ConnectableManagerDto | null =
        entry.company.manager ?? null

      const matchesCompany =
        entry.company.name.toLowerCase().includes(trimmed) ||
        (entry.company.address || '').toLowerCase().includes(trimmed) ||
        entry.companyEmail.toLowerCase().includes(trimmed) ||
        (queryDigits.length >= 3 && entry.phoneDigits.includes(queryDigits)) ||
        (entry.company.properties || []).some(
          (prop) =>
            prop.label.toLowerCase().includes(trimmed) ||
            (prop.address || '').toLowerCase().includes(trimmed),
        )

      const matchingMgr = entry.managers.find(
        (m) =>
          m.name.toLowerCase().includes(trimmed) ||
          (m.email || '').toLowerCase().includes(trimmed),
      )

      if (!matchesCompany && !matchingMgr) continue
      if (matchingMgr) {
        matchedManager = matchingMgr
      }

      mapped.push({
        ...entry.company,
        manager: matchedManager,
      })
    }

    return mapped.slice(0, 20)
  }

  private async loadCatalog(): Promise<CachedCompanySearchEntry[]> {
    const [companies, internalPms] = await Promise.all([
      this.prisma.upward_company.findMany({
        where: {
          platformId: { not: null },
          collectRentEnabled: true,
        },
        include: {
          managers: true,
          companyProperties: {
            where: { isActive: true },
            orderBy: { label: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.upward_property_manager?.findMany
        ? this.prisma.upward_property_manager.findMany({
            where: {
              isBlocked: false,
              isManuallyBlocked: false,
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
          })
        : Promise.resolve([]),
    ])

    const entries: CachedCompanySearchEntry[] = []
    const seenUuids = new Set<string>()

    for (const company of companies) {
      if (seenUuids.has(company.uuid)) continue
      const name = this.safeDecrypt(company.name)
      if (!name) continue

      const address = company.address ? this.safeDecrypt(company.address) : null
      const companyEmail = company.email ? this.safeDecrypt(company.email) : ''
      const phoneDigits = company.phone
        ? this.safeDecrypt(company.phone).replace(/\D/g, '')
        : ''

      const managers: ConnectableManagerDto[] = (company.managers || [])
        .map((mgr) => {
          const first = this.safeDecrypt(mgr.firstName)
          const last = this.safeDecrypt(mgr.lastName)
          const fullName = `${first} ${last}`.trim()
          const email = mgr.email ? this.safeDecrypt(mgr.email) : null
          if (!fullName && !email) return null
          return {
            uuid: mgr.uuid,
            name: fullName || email || 'Property Manager',
            email,
          }
        })
        .filter((m): m is ConnectableManagerDto => Boolean(m))

      seenUuids.add(company.uuid)
      const properties = ((company as any).companyProperties || []).map(
        (cp: any) => ({
          uuid: cp.uuid,
          externalPropertyId: cp.externalPropertyId,
          label: cp.label,
          address: cp.address ?? null,
        }),
      )

      entries.push({
        company: {
          uuid: company.uuid,
          name,
          address,
          logoUrl: company.logoUrl ?? null,
          manager: managers[0] ?? null,
          properties,
          onboardingConfig: normalizeCompanyOnboardingConfig(
            (company as any).onboardingConfig,
          ),
        },
        companyEmail,
        phoneDigits,
        managers,
      })
    }

    for (const pm of internalPms || []) {
      if (seenUuids.has(pm.uuid)) continue
      const businessName = this.safeDecrypt(pm.businessName)
      const firstName = this.safeDecrypt(pm.firstName)
      const lastName = this.safeDecrypt(pm.lastName)
      const fullName = [firstName, lastName].filter(Boolean).join(' ').trim()
      const email = this.safeDecrypt(pm.email)
      const phoneDigits = pm.phone
        ? this.safeDecrypt(pm.phone).replace(/\D/g, '')
        : ''

      const displayName = businessName || fullName || email
      if (!displayName) continue

      const managerDto: ConnectableManagerDto = {
        uuid: pm.uuid,
        name: fullName || displayName,
        email: email || null,
      }

      seenUuids.add(pm.uuid)
      entries.push({
        company: {
          uuid: pm.uuid,
          name: displayName,
          address: pm.pmType || null,
          logoUrl: pm.profilePic ?? null,
          manager: managerDto,
        },
        companyEmail: email,
        phoneDigits,
        managers: [managerDto],
      })
    }

    return entries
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
