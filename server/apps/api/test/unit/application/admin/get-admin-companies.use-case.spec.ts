import { ConfigService } from '@nestjs/config'
import { GetAdminCompaniesUseCase } from '../../../../src/application/use-cases/admin/get-admin-companies.use-case'
import { EncryptionService } from '../../../../src/shared/infrastructure/common/encryption.service'
import { PrismaService } from '../../../../src/shared/infrastructure/prisma/prisma.service'

describe('GetAdminCompaniesUseCase', () => {
  let useCase: GetAdminCompaniesUseCase
  let prisma: { upward_company: { findMany: jest.Mock } }
  let encryption: { decrypt: jest.Mock }
  let configService: { get: jest.Mock }

  const sampleCompanies = [
    {
      id: 39,
      uuid: 'comp-uuid-39',
      name: 'enc:Famous Amos',
      email: 'enc:amos@example.com',
      phone: 'enc:+2348010000000',
      address: 'enc:12 Bode Thomas, Lagos',
      externalCompanyId: '9',
      whitelabelCode: 'famousamos',
      collectRentEnabled: true,
      platform: { id: 2, name: 'Goodtenant' },
      connectCodes: [
        {
          id: 1,
          uuid: 'code-uuid-1',
          code: 'FAMOUSAMOS',
          linkToken: 'famousamos-a6951f5b3aca',
          label: null,
          isActive: true,
          expiresAt: null,
          createdAt: new Date('2026-12-18T10:00:00Z'),
        },
      ],
      companyProperties: [
        {
          id: 101,
          uuid: 'cp-uuid-101',
          externalPropertyId: '72',
          label: 'Cardinal',
          address: '10 Cardinal Street, Lekki',
        },
        {
          id: 102,
          uuid: 'cp-uuid-102',
          externalPropertyId: '73',
          label: 'Emerald Court',
          address: '5 Ikoyi Crescent, Lagos',
        },
      ],
      _count: { properties: 4 },
      createdAt: new Date('2026-12-18T09:00:00Z'),
      updatedAt: new Date('2026-12-18T10:00:00Z'),
    },
    {
      id: 40,
      uuid: 'comp-uuid-40',
      name: 'enc:Dormant Estates',
      email: null,
      phone: null,
      address: null,
      externalCompanyId: '10',
      whitelabelCode: 'dormant',
      collectRentEnabled: false,
      platform: { id: 2, name: 'Goodtenant' },
      connectCodes: [
        {
          id: 2,
          uuid: 'code-uuid-2',
          code: 'DORMANT01',
          linkToken: 'dormant-1234567890ab',
          label: null,
          isActive: false,
          expiresAt: null,
          createdAt: new Date('2026-12-17T10:00:00Z'),
        },
      ],
      companyProperties: [],
      _count: { properties: 0 },
      createdAt: new Date('2026-12-17T09:00:00Z'),
      updatedAt: new Date('2026-12-17T09:00:00Z'),
    },
  ]

  beforeEach(() => {
    prisma = {
      upward_company: {
        findMany: jest.fn().mockResolvedValue(sampleCompanies),
      },
    }
    encryption = {
      decrypt: jest.fn((value: string) => value.replace(/^enc:/, '')),
    }
    configService = {
      get: jest.fn((key: string) =>
        key === 'PAY_APP_URL' ? 'https://upward-pay-dev.run.app/' : undefined,
      ),
    }

    useCase = new GetAdminCompaniesUseCase(
      prisma as unknown as PrismaService,
      encryption as unknown as EncryptionService,
      configService as unknown as ConfigService,
    )
  })

  it('decrypts company fields, resolves connectLink from PAY_APP_URL, and computes counts', async () => {
    const result = await useCase.execute()

    expect(result.meta).toEqual({
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
      totalCompanies: 2,
      enabledCount: 1,
      totalSyncedProperties: 2,
    })

    expect(result.data[0]).toMatchObject({
      uuid: 'comp-uuid-39',
      name: 'Famous Amos',
      email: 'amos@example.com',
      phone: '+2348010000000',
      activeCode: 'FAMOUSAMOS',
      linkToken: 'famousamos-a6951f5b3aca',
      connectLink: 'https://upward-pay-dev.run.app/connect/famousamos-a6951f5b3aca',
      syncedPropertiesCount: 2,
      connectedTenantsCount: 4,
    })

    expect(result.data[1]).toMatchObject({
      uuid: 'comp-uuid-40',
      name: 'Dormant Estates',
      activeCode: null,
      linkToken: 'dormant-1234567890ab',
      connectLink: 'https://upward-pay-dev.run.app/connect/dormant-1234567890ab',
      syncedPropertiesCount: 0,
      connectedTenantsCount: 0,
    })
  })

  it('filters by status ENABLED and DISABLED while keeping global summary counts', async () => {
    const enabledResult = await useCase.execute({ status: 'ENABLED' })
    expect(enabledResult.data).toHaveLength(1)
    expect(enabledResult.data[0]!.uuid).toBe('comp-uuid-39')
    expect(enabledResult.meta.total).toBe(1)
    expect(enabledResult.meta.totalCompanies).toBe(2)

    const disabledResult = await useCase.execute({ status: 'DISABLED' })
    expect(disabledResult.data).toHaveLength(1)
    expect(disabledResult.data[0]!.uuid).toBe('comp-uuid-40')
    expect(disabledResult.meta.total).toBe(1)
    expect(disabledResult.meta.totalCompanies).toBe(2)
  })

  it('filters by search across decrypted name, connect code, and synced property label', async () => {
    const byName = await useCase.execute({ search: 'famous' })
    expect(byName.data.map((c) => c.uuid)).toEqual(['comp-uuid-39'])

    const byCode = await useCase.execute({ search: 'FAMOUSAMOS' })
    expect(byCode.data.map((c) => c.uuid)).toEqual(['comp-uuid-39'])

    const byProperty = await useCase.execute({ search: 'emerald' })
    expect(byProperty.data.map((c) => c.uuid)).toEqual(['comp-uuid-39'])

    const noMatch = await useCase.execute({ search: 'nonexistent' })
    expect(noMatch.data).toHaveLength(0)
    expect(noMatch.meta.totalPages).toBe(1)
  })
})
