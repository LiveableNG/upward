import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import {
  ConnectableCompanyDto,
  ConnectableManagerDto,
} from './company-connection.dto'

@Injectable()
export class SearchConnectableCompaniesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(query?: string): Promise<ConnectableCompanyDto[]> {
    const trimmed = (query || '').trim().toLowerCase()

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

    const mapped: ConnectableCompanyDto[] = []

    for (const company of companies) {
      const name = this.safeDecrypt(company.name)
      const address = company.address ? this.safeDecrypt(company.address) : null
      const companyEmail = company.email ? this.safeDecrypt(company.email) : ''

      if (!name) continue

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

      let matchedManager: ConnectableManagerDto | null = managers[0] ?? null

      if (trimmed.length > 0) {
        const matchesCompany =
          name.toLowerCase().includes(trimmed) ||
          (address || '').toLowerCase().includes(trimmed) ||
          companyEmail.toLowerCase().includes(trimmed)

        const matchingMgr = managers.find(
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
        uuid: company.uuid,
        name,
        address,
        logoUrl: company.logoUrl ?? null,
        manager: matchedManager,
      })
    }

    mapped.sort((a, b) => a.name.localeCompare(b.name))
    return mapped.slice(0, 20)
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
