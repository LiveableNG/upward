import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import {
  CompanyConnectionEntryMethod,
  CompanyConnectionRecordDto,
  NormalizedConnectionStatus,
} from './company-connection.dto'

export interface CompanyConnectionStatusResult {
  latest: CompanyConnectionRecordDto | null
  connections: CompanyConnectionRecordDto[]
}

@Injectable()
export class GetCompanyConnectionStatusUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(userUuid: string): Promise<CompanyConnectionStatusResult> {
    const user = await this.prisma.upward_user.findUnique({
      where: { uuid: userUuid },
      select: { id: true },
    })

    if (!user) {
      throw new NotFoundException('Authenticated user profile not found.')
    }

    const properties = await this.prisma.upward_user_property.findMany({
      where: {
        userId: user.id,
        companyId: { not: null },
        isPastTenancy: false,
      },
      include: {
        company: true,
        location: true,
      },
      orderBy: { updatedAt: 'desc' },
    })

    const connections: CompanyConnectionRecordDto[] = properties
      .filter((p) => Boolean(p.company))
      .map((p) => {
        const company = p.company!
        const status = this.normalizeStatus(p.isVerified, p.verificationStatus)
        const entryMethod = this.normalizeEntryMethod(p.connectionEntryMethod)

        return {
          propertyUuid: p.uuid,
          status,
          company: {
            uuid: company.uuid,
            name: this.safeDecrypt(company.name) || 'Estate',
            address: company.address ? this.safeDecrypt(company.address) : null,
            logoUrl: company.logoUrl ?? null,
          },
          blockName: p.blockName ?? p.location?.subarea ?? null,
          unitName: p.unitName ?? null,
          entryMethod,
          rentAmount: p.rentAmount ?? 0,
          rejectionReason: status === 'REJECTED' ? (p.rejectionReason ?? null) : null,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        }
      })

    return {
      latest: connections[0] ?? null,
      connections,
    }
  }

  private normalizeStatus(
    isVerified: boolean,
    verificationStatus?: string | null,
  ): NormalizedConnectionStatus {
    const upper = (verificationStatus || '').toUpperCase()
    if (isVerified || upper === 'VERIFIED' || upper === 'APPROVED') {
      return 'APPROVED'
    }
    if (upper === 'REJECTED') {
      return 'REJECTED'
    }
    return 'PENDING'
  }

  private normalizeEntryMethod(
    raw?: string | null,
  ): CompanyConnectionEntryMethod | null {
    if (raw === 'CODE' || raw === 'LINK' || raw === 'SEARCH') {
      return raw
    }
    return null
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
