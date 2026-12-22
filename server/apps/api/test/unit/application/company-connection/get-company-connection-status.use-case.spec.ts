import { GetCompanyConnectionStatusUseCase } from '../../../../src/application/use-cases/company-connection/get-company-connection-status.use-case'

describe('GetCompanyConnectionStatusUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  it('normalizes PENDING, APPROVED, and REJECTED connection states', async () => {
    const ts = new Date('2026-12-15T12:00:00.000Z')
    const prisma = {
      upward_user: {
        findUnique: jest.fn().mockResolvedValue({ id: 42 }),
      },
      upward_user_property: {
        findMany: jest.fn().mockResolvedValue([
          {
            uuid: 'prop-approved',
            isVerified: true,
            verificationStatus: 'VERIFIED',
            blockName: 'Block A',
            unitName: 'Unit 2',
            connectionEntryMethod: 'LINK',
            rentAmount: 2000000,
            rejectionReason: null,
            createdAt: ts,
            updatedAt: ts,
            location: null,
            company: {
              uuid: 'comp-1',
              name: 'LSDPC',
              address: 'Ilupeju',
              logoUrl: null,
            },
          },
          {
            uuid: 'prop-rejected',
            isVerified: false,
            verificationStatus: 'REJECTED',
            blockName: 'Block B',
            unitName: 'Flat 9',
            connectionEntryMethod: 'CODE',
            rentAmount: 0,
            rejectionReason: 'Unit number not found in Block B',
            createdAt: ts,
            updatedAt: ts,
            location: null,
            company: {
              uuid: 'comp-2',
              name: 'Mega Man',
              address: 'Lekki',
              logoUrl: null,
            },
          },
          {
            uuid: 'prop-pending',
            isVerified: false,
            verificationStatus: 'PENDING',
            blockName: 'Block D',
            unitName: 'Flat 1',
            residentType: 'LANDLORD',
            connectionEntryMethod: 'SEARCH',
            rentAmount: 0,
            rejectionReason: null,
            createdAt: ts,
            updatedAt: ts,
            location: null,
            company: {
              uuid: 'comp-3',
              name: 'Haven Estates',
              address: null,
              logoUrl: null,
            },
          },
          {
            uuid: 'prop-pm-pending',
            isVerified: false,
            verificationStatus: 'PENDING',
            blockName: 'Block E',
            unitName: 'Unit 5',
            connectionEntryMethod: 'SEARCH',
            rentAmount: 0,
            rejectionReason: null,
            createdAt: ts,
            updatedAt: ts,
            location: null,
            company: null,
            pm: {
              uuid: 'pm-internal-1',
              businessName: 'Sunrise Homes Ltd',
              firstName: 'Kola',
              lastName: 'Adeyemi',
              pmType: 'Property Manager',
              profilePic: null,
            },
          },
        ]),
      },
    } as any

    const useCase = new GetCompanyConnectionStatusUseCase(prisma, encryption)
    const result = await useCase.execute('user-uuid-42')

    expect(result.latest?.propertyUuid).toBe('prop-approved')
    expect(result.connections.map((c) => c.status)).toEqual([
      'APPROVED',
      'REJECTED',
      'PENDING',
      'PENDING',
    ])
    expect(result.connections[3]?.company.name).toBe('Sunrise Homes Ltd')
    expect(result.connections[0]?.residentType).toBe('TENANT')
    expect(result.connections[2]?.residentType).toBe('LANDLORD')
    expect(result.connections[1]?.rejectionReason).toBe(
      'Unit number not found in Block B',
    )
  })
})
