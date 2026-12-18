import { BadRequestException } from '@nestjs/common'
import { ResolveCompanyLinkUseCase } from '../../../../src/application/use-cases/company-connection/resolve-company-link.use-case'
import { CodeAttemptRateLimiterService } from '../../../../src/application/use-cases/company-connection/code-attempt-rate-limiter.service'

describe('ResolveCompanyLinkUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  it('resolves a valid link token and returns company + code', async () => {
    const prisma = {
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'code-uuid-10',
          code: 'MEGAMAN01',
          linkToken: 'tok-megaman-xyz',
          isActive: true,
          expiresAt: null,
          company: {
            uuid: 'comp-uuid-10',
            name: 'Mega Man Estates',
            address: 'Lekki Phase 1',
            logoUrl: null,
            platformId: 2,
          },
        }),
      },
    } as any

    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 5 })
    const useCase = new ResolveCompanyLinkUseCase(prisma, encryption, rateLimiter)

    const result = await useCase.execute('tok-megaman-xyz', 'link:ip:127.0.0.1')
    expect(result.company.name).toBe('Mega Man Estates')
    expect(result.code).toBe('MEGAMAN01')
  })

  it('rejects invalid link token with LINK_INVALID', async () => {
    const prisma = {
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as any

    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 5 })
    const useCase = new ResolveCompanyLinkUseCase(prisma, encryption, rateLimiter)

    try {
      await useCase.execute('nonexistent', 'link:ip:127.0.0.1')
      fail('Expected LINK_INVALID')
    } catch (err: any) {
      expect(err).toBeInstanceOf(BadRequestException)
      expect(err.getResponse()).toMatchObject({ code: 'LINK_INVALID' })
    }
  })

  it('rejects inactive link token with LINK_EXPIRED', async () => {
    const prisma = {
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue({
          id: 11,
          uuid: 'code-uuid-11',
          code: 'OLD01',
          linkToken: 'tok-old',
          isActive: false,
          expiresAt: null,
          company: {
            uuid: 'comp-uuid-11',
            name: 'Old Estate',
            address: null,
            logoUrl: null,
            platformId: 2,
          },
        }),
      },
    } as any

    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 5 })
    const useCase = new ResolveCompanyLinkUseCase(prisma, encryption, rateLimiter)

    try {
      await useCase.execute('tok-old', 'link:ip:127.0.0.1')
      fail('Expected LINK_EXPIRED')
    } catch (err: any) {
      expect(err).toBeInstanceOf(BadRequestException)
      expect(err.getResponse()).toMatchObject({ code: 'LINK_EXPIRED' })
    }
  })
})
