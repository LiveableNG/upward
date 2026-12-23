import { BadRequestException, NotFoundException } from '@nestjs/common'
import { UpdateCompanyOnboardingConfigUseCase } from '../../../../src/application/use-cases/admin/update-company-onboarding-config.use-case'

describe('UpdateCompanyOnboardingConfigUseCase', () => {
  const makeDeps = (existing: any = { id: 26, uuid: 'comp-uuid-26' }) => {
    const prisma = {
      upward_company: {
        findUnique: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue({ ...existing }),
      },
    } as any
    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any
    return { prisma, cache, useCase: new UpdateCompanyOnboardingConfigUseCase(prisma, cache) }
  }

  it('saves BLOCK_DROPDOWN_AND_FLAT config and invalidates cache', async () => {
    const { prisma, cache, useCase } = makeDeps()

    const result = await useCase.execute('comp-uuid-26', {
      unitInput: {
        mode: 'BLOCK_DROPDOWN_AND_FLAT',
        blockPrefix: 'Block',
        blockCount: 66,
        flatPrefix: 'Flat',
      },
    })

    expect(result).toEqual({
      companyUuid: 'comp-uuid-26',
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
    })
    expect(prisma.upward_company.update).toHaveBeenCalledWith({
      where: { id: 26 },
      data: { onboardingConfig: result.onboardingConfig },
    })
    expect(cache.invalidateAll).toHaveBeenCalledTimes(1)
  })

  it('clears onboardingConfig when resetting to FREE_TEXT', async () => {
    const { prisma, cache, useCase } = makeDeps()

    const result = await useCase.execute('comp-uuid-26', {
      unitInput: { mode: 'FREE_TEXT' },
    })

    expect(result).toEqual({
      companyUuid: 'comp-uuid-26',
      onboardingConfig: null,
    })
    expect(prisma.upward_company.update).toHaveBeenCalledWith({
      where: { id: 26 },
      data: { onboardingConfig: null },
    })
    expect(cache.invalidateAll).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid blockCount without options', async () => {
    const { useCase } = makeDeps()

    await expect(
      useCase.execute('comp-uuid-26', {
        unitInput: { mode: 'BLOCK_DROPDOWN_AND_FLAT', blockCount: 0 },
      }),
    ).rejects.toThrow(BadRequestException)

    await expect(
      useCase.execute('comp-uuid-26', {
        unitInput: { mode: 'BLOCK_DROPDOWN_AND_FLAT', blockCount: 501 },
      }),
    ).rejects.toThrow(BadRequestException)
  })

  it('saves flatInputType NUMERIC and omits it when reset to ALPHANUMERIC', async () => {
    const { prisma, useCase } = makeDeps()

    const numericRes = await useCase.execute('comp-uuid-26', {
      unitInput: {
        mode: 'BLOCK_DROPDOWN_AND_FLAT',
        blockPrefix: 'Block',
        blockCount: 66,
        flatPrefix: 'Flat',
        flatInputType: 'NUMERIC',
      },
    })

    expect(numericRes.onboardingConfig?.unitInput?.flatInputType).toBe('NUMERIC')
    expect(prisma.upward_company.update).toHaveBeenLastCalledWith({
      where: { id: 26 },
      data: { onboardingConfig: numericRes.onboardingConfig },
    })

    const alphaRes = await useCase.execute('comp-uuid-26', {
      unitInput: {
        mode: 'BLOCK_DROPDOWN_AND_FLAT',
        blockPrefix: 'Block',
        blockCount: 66,
        flatPrefix: 'Flat',
        flatInputType: 'ALPHANUMERIC',
      },
    })

    expect(alphaRes.onboardingConfig?.unitInput).not.toHaveProperty('flatInputType')
  })

  it('throws NotFoundException when company does not exist', async () => {
    const { useCase } = makeDeps(null)

    await expect(
      useCase.execute('missing-uuid', {
        unitInput: { mode: 'FREE_TEXT' },
      }),
    ).rejects.toThrow(NotFoundException)
  })
})
