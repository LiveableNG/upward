import { HandleGtCompanyEnabledUseCase } from '../../../../src/application/use-cases/company-connection/handle-gt-company-enabled.use-case'

describe('HandleGtCompanyEnabledUseCase', () => {
  const encryption = {
    encrypt: jest.fn((v: string) => `enc:${v}`),
    hash: jest.fn((v: string) => `hash:${v.toLowerCase()}`),
  } as any

  it('creates a new company, generates code from whitelabel_code, and invalidates cache', async () => {
    const prisma = {
      upward_company: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'comp-uuid-10',
        }),
      },
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          code: 'ACME',
          linkToken: 'acme-abc',
        }),
      },
    } as any

    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any

    const useCase = new HandleGtCompanyEnabledUseCase(prisma, encryption, cache)
    const res = await useCase.execute(3, {
      id: 75,
      name: 'Acme Estates',
      email: 'hello@acme.test',
      phone: '+2348010000000',
      whitelabel_code: 'acme',
      upward_settings: { enable_collect_rent: true },
    })

    expect(res.companyUuid).toBe('comp-uuid-10')
    expect(res.externalCompanyId).toBe('75')
    expect(res.collectRentEnabled).toBe(true)
    expect(res.signupCode).toBe('ACME')
    expect(cache.invalidateAll).toHaveBeenCalledTimes(1)
  })

  it('deactivates existing codes when enable_collect_rent is false', async () => {
    const prisma = {
      upward_company: {
        findUnique: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'comp-uuid-10',
        }),
        update: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'comp-uuid-10',
        }),
      },
      upward_company_connect_code: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    } as any

    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any

    const useCase = new HandleGtCompanyEnabledUseCase(prisma, encryption, cache)
    const res = await useCase.execute(3, {
      id: 75,
      name: 'Acme Estates',
      upward_settings: { enable_collect_rent: false },
    })

    expect(res.collectRentEnabled).toBe(false)
    expect(res.signupCode).toBeNull()
    expect(prisma.upward_company_connect_code.updateMany).toHaveBeenCalledWith({
      where: { companyId: 10, isActive: true },
      data: { isActive: false },
    })
    expect(cache.invalidateAll).toHaveBeenCalledTimes(1)
  })

  it('syncs incoming properties[] via upsert and deactivates removed properties', async () => {
    const prisma = {
      upward_company: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'comp-uuid-10',
        }),
      },
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          code: 'ACME',
          linkToken: 'acme-abc',
        }),
      },
      upward_company_property: {
        upsert: jest.fn().mockResolvedValue({ id: 1 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    } as any

    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any

    const useCase = new HandleGtCompanyEnabledUseCase(prisma, encryption, cache)
    const res = await useCase.execute(3, {
      id: 75,
      name: 'Acme Estates',
      whitelabel_code: 'acme',
      upward_settings: { enable_collect_rent: true },
      properties: [
        {
          id: 1842,
          label: 'Bode Thomas Court',
          address: '12 Bode Thomas Street, Surulere, Lagos',
        },
      ],
    })

    expect(res.propertiesSynced).toBe(1)
    expect(prisma.upward_company_property.upsert).toHaveBeenCalledWith({
      where: {
        companyId_externalPropertyId: {
          companyId: 10,
          externalPropertyId: '1842',
        },
      },
      update: {
        label: 'Bode Thomas Court',
        address: '12 Bode Thomas Street, Surulere, Lagos',
        isActive: true,
      },
      create: {
        companyId: 10,
        externalPropertyId: '1842',
        label: 'Bode Thomas Court',
        address: '12 Bode Thomas Street, Surulere, Lagos',
        isActive: true,
      },
    })
    expect(prisma.upward_company_property.updateMany).toHaveBeenCalledWith({
      where: {
        companyId: 10,
        isActive: true,
        externalPropertyId: { notIn: ['1842'] },
      },
      data: { isActive: false },
    })
  })

  it('updates legacy unlinked company by nameHash when emailHash does not match to prevent duplicates', async () => {
    const prisma = {
      upward_company: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue({
          id: 22,
          uuid: 'comp-uuid-22',
          externalCompanyId: null,
        }),
        update: jest.fn().mockResolvedValue({
          id: 22,
          uuid: 'comp-uuid-22',
        }),
        create: jest.fn(),
      },
      upward_company_connect_code: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          code: 'LSDPCESTAT',
          linkToken: 'lsdpcestat-xyz',
        }),
      },
    } as any

    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any

    const useCase = new HandleGtCompanyEnabledUseCase(prisma, encryption, cache)
    const res = await useCase.execute(1, {
      id: 240,
      name: 'LSDPC Estate Ebutemetta',
      email: 'lsdpcestateebutemetta@gmail.com',
      upward_settings: { enable_collect_rent: true },
    })

    expect(prisma.upward_company.findFirst).toHaveBeenCalledWith({
      where: {
        platformId: 1,
        nameHash: 'hash:lsdpc estate ebutemetta',
        externalCompanyId: null,
      },
      orderBy: { createdAt: 'asc' },
    })
    expect(prisma.upward_company.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 22 } }),
    )
    expect(prisma.upward_company.create).not.toHaveBeenCalled()
    expect(res.companyUuid).toBe('comp-uuid-22')
  })
})
