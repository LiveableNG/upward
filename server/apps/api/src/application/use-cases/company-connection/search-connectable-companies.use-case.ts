import { Injectable, Optional } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CompanyConnectionCacheService } from './company-connection-cache.service'
import {
  ConnectableCompanyDto,
  ConnectableManagerDto,
} from './company-connection.dto'

interface CachedCompanySearchEntry {
  company: ConnectableCompanyDto
  companyEmail: string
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

    // Use Redis cache when available (only when query is empty or cached full catalog)
    const cachedList = await this.cache?.getConnectableCompanies()
    if (cachedList && cachedList.length > 0 && trimmed.length === 0) {
      return cachedList.slice(0, 20)
    }

    const entries = await this.loadCatalog()

    if (!cachedList && entries.length > 0) {
      await this.cache?.setConnectableCompanies(
        entries.map((e) => e.company),
      )
    }

    const mapped: ConnectableCompanyDto[] = []

    for (const entry of entries) {
      let matchedManager: ConnectableManagerDto | null =
        entry.company.manager ?? null

      if (trimmed.length > 0) {
        const matchesCompany =
          entry.company.name.toLowerCase().includes(trimmed) ||
          (entry.company.address || '').toLowerCase().includes(trimmed) ||
          entry.companyEmail.toLowerCase().includes(trimmed)

        const matchingMgr = entry.managers.find(
          (m) =>
            m.name.toLowerCase().includes(trimmed) ||
            (m.email || '').toLowerCase().includes(trimmed),
        )

        if (!matchesCompany && !matchingMgr) continue
        if (matchingMgr) {
          matchedManager = matchingMgr
        }
      }

      mapped.push({
        ...entry.company,
        manager: matchedManager,
      })
    }

    return mapped.slice(0, 20)
  }

  private async loadCatalog(): Promise<CachedCompanySearchEntry[]> {
    const companies = await this.prisma.upward_company.findMany({
      where: {
        platformId: { not: null },
      },
      include: {
        managers: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    const entries: CachedCompanySearchEntry[] = []

    for (const company of companies) {
      const name = this.safeDecrypt(company.name)
      if (!name) continue

      const address = company.address ? this.safeDecrypt(company.address) : null
      const companyEmail = company.email ? this.safeDecrypt(company.email) : ''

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

      entries.push({
        company: {
          uuid: company.uuid,
          name,
          address,
          logoUrl: company.logoUrl ?? null,
          manager: managers[0] ?? null,
        },
        companyEmail,
        managers,
      })
    }

    entries.sort((a, b) => a.company.name.localeCompare(b.company.name))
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
