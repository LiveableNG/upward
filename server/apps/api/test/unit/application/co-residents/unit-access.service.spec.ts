import { ForbiddenException, NotFoundException } from '@nestjs/common'
import { UnitAccessService } from '../../../../src/application/services/unit-access.service'

describe('UnitAccessService', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
    encrypt: jest.fn((v: string) => v),
    hash: jest.fn((v: string) => `hash:${v}`),
  } as any

  const makeService = (overrides?: { prisma?: any; coResidentRepo?: any }) => {
    const prisma = overrides?.prisma ?? {
      upward_user_property: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
    }
    const coResidentRepo = overrides?.coResidentRepo ?? {
      findActiveByUserAndProperty: jest.fn().mockResolvedValue(null),
      findActiveMembershipsByUserId: jest.fn().mockResolvedValue([]),
    }
    return {
      service: new UnitAccessService(prisma, encryption, coResidentRepo),
      prisma,
      coResidentRepo,
    }
  }

  it('grants full access to the main resident', async () => {
    const { service, prisma } = makeService()
    prisma.upward_user_property.findUnique.mockResolvedValue({
      id: 10,
      uuid: 'prop-1',
      userId: 1,
      isVerified: true,
      pmId: 5,
      externalUnitId: 'gt-123',
    })

    const access = await service.resolveUnitAccess(1, 'prop-1')
    expect(access.role).toBe('MAIN_RESIDENT')
    expect(access.isPmConnected).toBe(true)
    expect(access.isGtLinked).toBe(true)
    expect(() => service.assertPermission(access, 'canPayRent')).not.toThrow()
    expect(() => service.assertPmConnected(access)).not.toThrow()
  })

  it('resolves active co-resident permissions and enforces denials', async () => {
    const { service, prisma, coResidentRepo } = makeService()
    prisma.upward_user_property.findUnique.mockResolvedValue({
      id: 10,
      uuid: 'prop-1',
      userId: 1,
      isVerified: false,
      pmId: null,
      companyId: null,
      platformId: null,
      externalUnitId: null,
    })
    coResidentRepo.findActiveByUserAndProperty.mockResolvedValue({
      id: 20,
      uuid: 'cr-1',
      userPropertyId: 10,
      userId: 2,
      status: 'ACTIVE',
      canPayRent: true,
      canSaveRent: true,
      canAccessComplaintsAndVisitors: false,
      canAccessBillsAndDocuments: false,
    })

    const access = await service.resolveUnitAccess(2, 'prop-1')
    expect(access.role).toBe('CO_RESIDENT')
    expect(access.isPmConnected).toBe(false)
    expect(() => service.assertPermission(access, 'canPayRent')).not.toThrow()
    expect(() =>
      service.assertPermission(access, 'canAccessComplaintsAndVisitors'),
    ).toThrow(ForbiddenException)
    expect(() => service.assertPmConnected(access)).toThrow(ForbiddenException)
  })

  it('throws NotFoundException for unrelated users', async () => {
    const { service, prisma } = makeService()
    prisma.upward_user_property.findUnique.mockResolvedValue({
      id: 10,
      uuid: 'prop-1',
      userId: 1,
    })

    await expect(service.resolveUnitAccess(99, 'prop-1')).rejects.toThrow(
      NotFoundException,
    )
  })

  it('prioritizes verified co-resident unit over unverified owned unit (Option A)', async () => {
    const { service, prisma, coResidentRepo } = makeService()
    prisma.upward_user_property.findMany.mockResolvedValue([
      { id: 1, uuid: 'owned-unverified', userId: 2, isVerified: false, isPastTenancy: false },
    ])
    coResidentRepo.findActiveMembershipsByUserId.mockResolvedValue([
      {
        id: 20,
        uuid: 'cr-1',
        status: 'ACTIVE',
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: true,
        canAccessBillsAndDocuments: true,
        userProperty: {
          id: 10,
          uuid: 'shared-verified',
          userId: 1,
          isVerified: true,
          companyId: 4,
          externalUnitId: 'gt-9',
          isPastTenancy: false,
        },
      },
    ])

    const primary = await service.resolveUserPrimaryActiveUnit(2)
    expect(primary?.role).toBe('CO_RESIDENT')
    expect(primary?.property.uuid).toBe('shared-verified')
    expect(primary?.isPmConnected).toBe(true)
  })
})
