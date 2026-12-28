import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import {
  CompanyConnectionEntryMethod,
  CompanyConnectionRecordDto,
  NormalizedConnectionStatus,
} from './company-connection.dto'
import { normalizeCompanyOnboardingConfig } from './onboarding-config.helper'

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
        isPastTenancy: false,
        OR: [{ companyId: { not: null } }, { pmId: { not: null } }],
      },
      include: {
        company: {
          include: {
            companyProperties: {
              where: { isActive: true },
              orderBy: { label: 'asc' },
            },
          },
        },
        companyProperty: { select: { uuid: true } },
        pm: true,
        location: true,
      },
      orderBy: { updatedAt: 'desc' },
    })

    const connections: CompanyConnectionRecordDto[] = properties
      .filter((p) => Boolean(p.company || p.pm))
      .map((p) => {
        const status = this.normalizeStatus(
          p.isVerified,
          p.verificationStatus,
          p.gtSyncStatus,
        )
        const entryMethod = this.normalizeEntryMethod(p.connectionEntryMethod)

        let companySummary: CompanyConnectionRecordDto['company']
        if (p.company) {
          companySummary = {
            uuid: p.company.uuid,
            name: this.safeDecrypt(p.company.name) || 'Property',
            address: p.company.address ? this.safeDecrypt(p.company.address) : null,
            logoUrl: p.company.logoUrl ?? null,
            properties: (p.company.companyProperties || []).map((cp) => ({
              uuid: cp.uuid,
              externalPropertyId: cp.externalPropertyId,
              label: cp.label,
              address: cp.address ?? null,
            })),
            onboardingConfig: normalizeCompanyOnboardingConfig(
              (p.company as any).onboardingConfig,
            ),
          }
        } else {
          const pm = p.pm!
          const businessName = this.safeDecrypt(pm.businessName)
          const fullName = [this.safeDecrypt(pm.firstName), this.safeDecrypt(pm.lastName)]
            .filter(Boolean)
            .join(' ')
            .trim()
          companySummary = {
            uuid: pm.uuid,
            name: businessName || fullName || 'Property Manager',
            address: pm.pmType || null,
            logoUrl: pm.profilePic ?? null,
          }
        }

        return {
          propertyUuid: p.uuid,
          companyPropertyUuid: p.companyProperty?.uuid ?? null,
          status,
          company: companySummary,
          blockName: p.blockName ?? p.location?.subarea ?? null,
          unitName: p.unitName ?? null,
          residentType: p.residentType === 'LANDLORD' ? 'LANDLORD' : 'TENANT',
          entryMethod,
          rentAmount: p.rentAmount ?? 0,
          rejectionReason:
            status === 'REJECTED' || status === 'FAILED'
              ? (p.rejectionReason ?? null)
              : null,
          failureReason: status === 'FAILED' ? (p.rejectionReason ?? null) : null,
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
    gtSyncStatus?: string | null,
  ): NormalizedConnectionStatus {
    const upper = (verificationStatus || '').toUpperCase()
    if (isVerified || upper === 'VERIFIED' || upper === 'APPROVED') {
      return 'APPROVED'
    }
    if (upper === 'REJECTED') {
      return 'REJECTED'
    }
    if (upper === 'FAILED' || (gtSyncStatus || '').toUpperCase() === 'FAILED') {
      return 'FAILED'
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
