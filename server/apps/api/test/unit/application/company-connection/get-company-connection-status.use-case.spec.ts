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

  it('normalizes FAILED status from verificationStatus or gtSyncStatus and exposes failureReason', async () => {
    const ts = new Date('2026-12-28T14:20:00.000Z')
    const prisma = {
      upward_user: {
        findUnique: jest.fn().mockResolvedValue({ id: 42 }),
      },
      upward_user_property: {
        findMany: jest.fn().mockResolvedValue([
          {
            uuid: 'prop-failed-status',
            isVerified: false,
            verificationStatus: 'FAILED',
            gtSyncStatus: 'FAILED',
            blockName: 'Lsdpc Estate Ebutemetta',
            unitName: 'Block 48 Flat 7',
            connectionEntryMethod: 'CODE',
            rentAmount: 0,
            rejectionReason: 'A unit named Block 48 Flat 7 already exists on this property.',
            createdAt: ts,
            updatedAt: ts,
            location: null,
            companyProperty: { uuid: 'cp-1' },
            company: {
              uuid: 'comp-lsdpc',
              name: 'LSDPC Estate Ebutemetta',
              address: 'Glover Street',
              logoUrl: null,
              companyProperties: [
                {
                  uuid: 'cp-1',
                  externalPropertyId: '6965',
                  label: 'Lsdpc Estate Ebutemetta',
                  address: 'Glover Street',
                },
              ],
            },
          },
          {
            uuid: 'prop-failed-sync',
            isVerified: false,
            verificationStatus: 'PENDING',
            gtSyncStatus: 'FAILED',
            blockName: 'Block A',
            unitName: 'Flat 2',
            connectionEntryMethod: 'SEARCH',
            rentAmount: 0,
            rejectionReason: 'Webhook timeout',
            createdAt: ts,
            updatedAt: ts,
            location: null,
            companyProperty: null,
            company: {
              uuid: 'comp-2',
              name: 'Amity',
              address: null,
              logoUrl: null,
              companyProperties: [],
            },
          },
        ]),
      },
    } as any

    const useCase = new GetCompanyConnectionStatusUseCase(prisma, encryption)
    const result = await useCase.execute('user-uuid-42')

    expect(result.connections.map((c) => c.status)).toEqual(['FAILED', 'FAILED'])
    expect(result.connections[0]?.failureReason).toBe(
      'A unit named Block 48 Flat 7 already exists on this property.',
    )
    expect(result.connections[0]?.rejectionReason).toBe(
      'A unit named Block 48 Flat 7 already exists on this property.',
    )
    expect(result.connections[0]?.companyPropertyUuid).toBe('cp-1')
    expect(result.connections[0]?.company.properties).toHaveLength(1)
    expect(result.connections[1]?.failureReason).toBe('Webhook timeout')
  })
})
