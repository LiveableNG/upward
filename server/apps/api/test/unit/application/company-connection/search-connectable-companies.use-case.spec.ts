import { SearchConnectableCompaniesUseCase } from '../../../../src/application/use-cases/company-connection/search-connectable-companies.use-case'

describe('SearchConnectableCompaniesUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  const companies = [
    {
      uuid: 'comp-lsdpc',
      name: 'LSDPC',
      address: 'Ilupeju, Lagos',
      email: 'estates@lsdpc.test',
      logoUrl: null,
      onboardingConfig: {
        unitInput: {
          mode: 'BLOCK_DROPDOWN_AND_FLAT',
          blockPrefix: 'Block',
          blockStart: 1,
          blockCount: 66,
          flatPrefix: 'Flat',
        },
      },
      managers: [
        {
          uuid: 'mgr-1',
          firstName: 'Tunde',
          lastName: 'Bakare',
          email: 'tunde.bakare@lsdpc.test',
        },
      ],
    },
    {
      uuid: 'comp-mega',
      name: 'Mega Man Estates',
      address: 'Lekki Phase 1, Lagos',
      email: 'estates@megaman.test',
      logoUrl: null,
      managers: [
        {
          uuid: 'mgr-2',
          firstName: 'Amaka',
          lastName: 'Nwosu',
          email: 'amaka@megaman.test',
        },
      ],
    },
  ]

  const internalPms = [
    {
      uuid: 'pm-internal-1',
      businessName: 'Sunrise Homes Ltd',
      firstName: 'Kola',
      lastName: 'Adeyemi',
      email: 'kola@sunrise.test',
      phone: '+2348099887766',
      pmType: 'Property Manager',
      profilePic: null,
    },
  ]

  const makePrisma = () =>
    ({
      upward_company: {
        findMany: jest.fn().mockResolvedValue(companies),
      },
      upward_property_manager: {
        findMany: jest.fn().mockResolvedValue(internalPms),
      },
    }) as any

  it('finds companies by property/company name, filters collectRentEnabled=true, and includes onboardingConfig', async () => {
    const prisma = makePrisma()
    const useCase = new SearchConnectableCompaniesUseCase(prisma, encryption)
    const results = await useCase.execute('lsdpc')

    expect(prisma.upward_company.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          platformId: { not: null },
          collectRentEnabled: true,
        },
      }),
    )
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      uuid: 'comp-lsdpc',
      name: 'LSDPC',
      address: 'Ilupeju, Lagos',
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
      manager: {
        uuid: 'mgr-1',
        name: 'Tunde Bakare',
        email: 'tunde.bakare@lsdpc.test',
      },
    })
  })

  it('finds companies by manager name or manager email', async () => {
    const useCase = new SearchConnectableCompaniesUseCase(makePrisma(), encryption)

    const byName = await useCase.execute('Amaka')
    expect(byName).toHaveLength(1)
    expect(byName[0]?.uuid).toBe('comp-mega')

    const byEmail = await useCase.execute('tunde.bakare@lsdpc.test')
    expect(byEmail).toHaveLength(1)
    expect(byEmail[0]?.uuid).toBe('comp-lsdpc')
  })

  it('hides results until query is at least 2 characters and includes internal PMs when searching', async () => {
    const useCase = new SearchConnectableCompaniesUseCase(makePrisma(), encryption)

    expect(await useCase.execute('')).toEqual([])
    expect(await useCase.execute('a')).toEqual([])

    const byPmName = await useCase.execute('Sunrise')
    expect(byPmName).toHaveLength(1)
    expect(byPmName[0]).toMatchObject({
      uuid: 'pm-internal-1',
      name: 'Sunrise Homes Ltd',
      address: 'Property Manager',
      manager: {
        uuid: 'pm-internal-1',
        name: 'Kola Adeyemi',
        email: 'kola@sunrise.test',
      },
    })

    const byPmEmail = await useCase.execute('kola@sunrise.test')
    expect(byPmEmail).toHaveLength(1)
    expect(byPmEmail[0]?.uuid).toBe('pm-internal-1')
  })
})
