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

  const makePrisma = () =>
    ({
      upward_company: {
        findMany: jest.fn().mockResolvedValue(companies),
      },
    }) as any

  it('finds companies by property/company name and includes manager subtext', async () => {
    const useCase = new SearchConnectableCompaniesUseCase(makePrisma(), encryption)
    const results = await useCase.execute('lsdpc')

    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      uuid: 'comp-lsdpc',
      name: 'LSDPC',
      address: 'Ilupeju, Lagos',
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
})
