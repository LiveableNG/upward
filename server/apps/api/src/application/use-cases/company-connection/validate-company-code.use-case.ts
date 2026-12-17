import { BadRequestException, Injectable } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CodeAttemptRateLimiterService } from './code-attempt-rate-limiter.service'
import { ResolvedCompanyConnectionDto } from './company-connection.dto'

@Injectable()
export class ValidateCompanyCodeUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly rateLimiter: CodeAttemptRateLimiterService,
  ) {}

  async execute(
    rawCode: string,
    rateLimitKey: string,
  ): Promise<ResolvedCompanyConnectionDto> {
    this.rateLimiter.assertNotBlocked(rateLimitKey)

    const normalizedCode = (rawCode || '').trim().replace(/\s+/g, '').toUpperCase()
    if (!normalizedCode) {
      throw new BadRequestException({
        code: 'CODE_INVALID',
        message: 'Please enter your property code.',
      })
    }

    const record = await this.prisma.upward_company_connect_code.findUnique({
      where: { code: normalizedCode },
      include: { company: true },
    })

    if (!record || !record.company || !record.company.platformId) {
      this.rateLimiter.recordFailure(rateLimitKey)
      throw new BadRequestException({
        code: 'CODE_INVALID',
        message:
          "We couldn't find a property matching that code. Check the code and try again.",
      })
    }

    const isExpired =
      !record.isActive ||
      (record.expiresAt !== null && record.expiresAt.getTime() <= Date.now())

    if (isExpired) {
      this.rateLimiter.recordFailure(rateLimitKey)
      throw new BadRequestException({
        code: 'CODE_EXPIRED',
        message:
          'This property code is no longer active. Please contact your property manager for a new code.',
      })
    }

    this.rateLimiter.reset(rateLimitKey)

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
