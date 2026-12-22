import { BadRequestException, Injectable } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CodeAttemptRateLimiterService } from './code-attempt-rate-limiter.service'
import { ResolvedCompanyConnectionDto } from './company-connection.dto'
import { normalizeCompanyOnboardingConfig } from './onboarding-config.helper'

@Injectable()
export class ResolveCompanyLinkUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly rateLimiter: CodeAttemptRateLimiterService,
  ) {}

  async execute(
    rawToken: string,
    rateLimitKey: string,
  ): Promise<ResolvedCompanyConnectionDto> {
    await this.rateLimiter.assertNotBlocked(rateLimitKey)

    const trimmed = (rawToken || '').trim()
    if (!trimmed) {
      throw new BadRequestException({
        code: 'LINK_INVALID',
        message:
          'This connection link is not valid. Enter your property code to continue.',
      })
    }

    const normalizedUpper = trimmed.replace(/\s+/g, '').toUpperCase()

    const record = await this.prisma.upward_company_connect_code.findFirst({
      where: {
        OR: [{ linkToken: trimmed }, { code: normalizedUpper }],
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
      },
    })

    if (!record || !record.company || !record.company.platformId) {
      await this.rateLimiter.recordFailure(rateLimitKey)
      throw new BadRequestException({
        code: 'LINK_INVALID',
        message:
          'This connection link is not valid. Enter your property code to continue.',
      })
    }

    const isExpired =
      !record.isActive ||
      (record.expiresAt !== null && record.expiresAt.getTime() <= Date.now())

    if (isExpired) {
      await this.rateLimiter.recordFailure(rateLimitKey)
      throw new BadRequestException({
        code: 'LINK_EXPIRED',
        message:
          'This connection link is no longer active. Enter a current property code or contact your property manager.',
      })
    }

    await this.rateLimiter.reset(rateLimitKey)

    return {
      connectCodeUuid: record.uuid,
      code: record.code,
      company: {
        uuid: record.company.uuid,
        name: this.safeDecrypt(record.company.name) || 'Property',
        address: record.company.address
          ? this.safeDecrypt(record.company.address)
          : null,
        logoUrl: record.company.logoUrl ?? null,
        properties: ((record.company as any).companyProperties || []).map(
          (cp: any) => ({
            uuid: cp.uuid,
            externalPropertyId: cp.externalPropertyId,
            label: cp.label,
            address: cp.address ?? null,
          }),
        ),
        onboardingConfig: normalizeCompanyOnboardingConfig(
          (record.company as any).onboardingConfig,
        ),
      },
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
