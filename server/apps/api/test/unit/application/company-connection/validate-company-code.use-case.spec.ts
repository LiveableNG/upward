import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common'
import { ValidateCompanyCodeUseCase } from '../../../../src/application/use-cases/company-connection/validate-company-code.use-case'
import { CodeAttemptRateLimiterService } from '../../../../src/application/use-cases/company-connection/code-attempt-rate-limiter.service'

describe('ValidateCompanyCodeUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  const makePrisma = (record: any) =>
    ({
      upward_company_connect_code: {
        findUnique: jest.fn().mockResolvedValue(record),
      },
    }) as any

  it('normalizes spaces/case and returns company for a valid active code', async () => {
    const prisma = makePrisma({
      id: 1,
      uuid: 'code-uuid-1',
      code: 'LSDPC01',
      isActive: true,
      expiresAt: null,
      company: {
        uuid: 'company-uuid-1',
        name: 'LSDPC',
        address: 'Ilupeju, Lagos',
        logoUrl: null,
        platformId: 2,
        onboardingConfig: {
          unitInput: {
            mode: 'BLOCK_DROPDOWN_AND_FLAT',
            blockPrefix: 'Block',
            blockStart: 1,
            blockCount: 66,
            flatPrefix: 'Flat',
          },
        },
      },
    })
    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 3 })
    const useCase = new ValidateCompanyCodeUseCase(prisma, encryption, rateLimiter)

    const result = await useCase.execute('  lsd pc 01  ', 'code:user:u1')

    expect(prisma.upward_company_connect_code.findUnique).toHaveBeenCalledWith({
      where: { code: 'LSDPC01' },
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
    expect(result).toEqual({
      connectCodeUuid: 'code-uuid-1',
      code: 'LSDPC01',
      company: {
        uuid: 'company-uuid-1',
        name: 'LSDPC',
        address: 'Ilupeju, Lagos',
        logoUrl: null,
        properties: [],
        onboardingConfig: {
          unitInput: {
            mode: 'BLOCK_DROPDOWN_AND_FLAT',
            blockLabel: 'Block',
            blockPrefix: 'Block',
            blockStart: 1,
            blockCount: 66,
            flatLabel: 'Flat',
            flatPrefix: 'Flat',
          },
        },
      },
    })
  })

  it('rejects unknown code with CODE_INVALID', async () => {
    const prisma = makePrisma(null)
    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 3 })
    const useCase = new ValidateCompanyCodeUseCase(prisma, encryption, rateLimiter)

    await expect(useCase.execute('BADCODE', 'code:user:u1')).rejects.toThrow(
      BadRequestException,
    )
  })

  it('rejects expired or inactive code with CODE_EXPIRED', async () => {
    const prisma = makePrisma({
      id: 2,
      uuid: 'code-uuid-2',
      code: 'MEGA01',
      isActive: true,
      expiresAt: new Date(Date.now() - 60_000),
      company: {
        uuid: 'company-uuid-2',
        name: 'Mega Man',
        address: 'Lekki, Lagos',
        logoUrl: null,
        platformId: 2,
        onboardingConfig: {
          unitInput: {
            mode: 'BLOCK_DROPDOWN_AND_FLAT',
            blockPrefix: 'Block',
            blockStart: 1,
            blockCount: 66,
            flatPrefix: 'Flat',
          },
        },
      },
    })
    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 3 })
    const useCase = new ValidateCompanyCodeUseCase(prisma, encryption, rateLimiter)

    try {
      await useCase.execute('MEGA01', 'code:user:u1')
      fail('Expected CODE_EXPIRED error')
    } catch (err: any) {
      expect(err).toBeInstanceOf(BadRequestException)
      expect(err.getResponse()).toMatchObject({ code: 'CODE_EXPIRED' })
    }
  })

  it('blocks repeated invalid attempts with 429 Too Many Requests', async () => {
    const prisma = makePrisma(null)
    const rateLimiter = new CodeAttemptRateLimiterService({ maxFailedAttempts: 2 })
    const useCase = new ValidateCompanyCodeUseCase(prisma, encryption, rateLimiter)

    await expect(useCase.execute('WRONG1', 'code:user:u2')).rejects.toThrow(
      BadRequestException,
    )
    await expect(useCase.execute('WRONG2', 'code:user:u2')).rejects.toThrow(
      BadRequestException,
    )

    try {
      await useCase.execute('WRONG3', 'code:user:u2')
      fail('Expected rate limit exception')
    } catch (err: any) {
      expect(err).toBeInstanceOf(HttpException)
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS)
    }
  })
})
