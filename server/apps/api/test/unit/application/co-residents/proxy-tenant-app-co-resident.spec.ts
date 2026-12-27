import { ForbiddenException, NotFoundException } from '@nestjs/common'
import { ProxyTenantAppReadUseCase } from '../../../../src/application/use-cases/tenant-app/proxy-tenant-app-read.use-case'

describe('ProxyTenantAppReadUseCase (co-residents)', () => {
  const makeSut = () => {
    const userRepo = {
      findByUuid: jest.fn().mockResolvedValue({
        id: 2,
        uuid: 'u-co',
        firstName: 'Jane',
        lastName: 'Doe',
      }),
    } as any
    const propRepo = { findByUuid: jest.fn() } as any
    const gtClient = {
      get: jest.fn().mockResolvedValue({ data: [] }),
      post: jest.fn().mockResolvedValue({ data: { id: 1 } }),
      postMultipart: jest.fn().mockResolvedValue({ data: {} }),
      delete: jest.fn().mockResolvedValue({ data: {} }),
      patch: jest.fn().mockResolvedValue({ data: {} }),
    } as any
    const unitAccessService = {
      resolveUnitAccess: jest.fn(),
      assertPermission: jest.fn((access, key) => {
        if (access.role === 'CO_RESIDENT' && !access.permissions[key]) {
          throw new ForbiddenException(`Denied: ${key}`)
        }
      }),
    } as any

    return {
      useCase: new ProxyTenantAppReadUseCase(
        userRepo,
        propRepo,
        gtClient,
        unitAccessService,
      ),
      gtClient,
      unitAccessService,
    }
  }

  it('appends co-resident attribution on complaint creation and visitor pass', async () => {
    const { useCase, gtClient, unitAccessService } = makeSut()
    unitAccessService.resolveUnitAccess.mockResolvedValue({
      role: 'CO_RESIDENT',
      property: { id: 10, uuid: 'prop-1', externalUnitId: 'gt-42', isPastTenancy: false },
      permissions: {
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: true,
        canAccessBillsAndDocuments: true,
      },
    })

    await useCase.executeWrite('u-co', 'prop-1', 'complaints', {
      category: 'Plumbing',
      details: 'Sink is leaking',
    })
    expect(gtClient.post).toHaveBeenCalledWith(
      'complaints',
      {
        category: 'Plumbing',
        details: 'Sink is leaking\n\n(Submitted by Jane Doe, Co-resident)',
      },
      { externalUnitId: 'gt-42' },
    )

    await useCase.executeWrite('u-co', 'prop-1', 'visitors/generate', {
      name: 'Guest',
      notes: 'Delivery',
    })
    expect(gtClient.post).toHaveBeenCalledWith(
      'visitors/generate',
      {
        name: 'Guest',
        notes: 'Delivery — By Jane Doe (Co-resident)',
      },
      { externalUnitId: 'gt-42' },
    )
  })

  it('blocks co-resident when permission is disabled', async () => {
    const { useCase, unitAccessService } = makeSut()
    unitAccessService.resolveUnitAccess.mockResolvedValue({
      role: 'CO_RESIDENT',
      property: { id: 10, uuid: 'prop-1', externalUnitId: 'gt-42', isPastTenancy: false },
      permissions: {
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: false,
        canAccessBillsAndDocuments: true,
      },
    })

    await expect(
      useCase.execute('u-co', 'prop-1', 'complaints'),
    ).rejects.toThrow(ForbiddenException)
  })

  it('blocks non-PM unit until externalUnitId exists', async () => {
    const { useCase, unitAccessService } = makeSut()
    unitAccessService.resolveUnitAccess.mockResolvedValue({
      role: 'CO_RESIDENT',
      property: { id: 10, uuid: 'prop-1', externalUnitId: null, isPastTenancy: false },
      permissions: {
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: true,
        canAccessBillsAndDocuments: true,
      },
    })

    await expect(
      useCase.execute('u-co', 'prop-1', 'complaints'),
    ).rejects.toThrow(NotFoundException)
  })
})
