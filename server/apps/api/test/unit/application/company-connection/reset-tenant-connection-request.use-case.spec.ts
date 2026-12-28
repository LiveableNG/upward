import { BadRequestException, NotFoundException } from '@nestjs/common'
import { ResetTenantConnectionRequestUseCase } from '../../../../src/application/use-cases/company-connection/reset-tenant-connection-request.use-case'

describe('ResetTenantConnectionRequestUseCase', () => {
  const emptyCounts = {
    paymentProofs: 0,
    paymentRequests: 0,
    platformRentPayments: 0,
    rentCycles: 0,
    tenancyPeriods: 0,
    rentDepositBalances: 0,
    rentDepositTransactions: 0,
  }

  it('deletes a FAILED connection owned by the user and cleans up orphaned location', async () => {
    const tx = {
      upward_user_property: {
        delete: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      upward_location: {
        delete: jest.fn().mockResolvedValue({}),
      },
    }
    const prisma = {
      upward_user: { findUnique: jest.fn().mockResolvedValue({ id: 7 }) },
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 99,
          uuid: 'prop-failed',
          userId: 7,
          locationId: 12,
          verificationStatus: 'FAILED',
          isVerified: false,
          externalUnitId: null,
          _count: emptyCounts,
        }),
      },
      $transaction: jest.fn((fn: any) => fn(tx)),
    } as any
    const cache = { invalidateAll: jest.fn().mockResolvedValue(undefined) } as any

    const useCase = new ResetTenantConnectionRequestUseCase(prisma, cache)
    const result = await useCase.execute('user-uuid-7', 'prop-failed')

    expect(result).toEqual({
      deletedPropertyUuid: 'prop-failed',
      previousStatus: 'FAILED',
    })
    expect(tx.upward_user_property.delete).toHaveBeenCalledWith({
      where: { id: 99 },
    })
    expect(tx.upward_location.delete).toHaveBeenCalledWith({
      where: { id: 12 },
    })
    expect(cache.invalidateAll).toHaveBeenCalled()
  })

  it('throws NotFoundException when connection belongs to another user', async () => {
    const prisma = {
      upward_user: { findUnique: jest.fn().mockResolvedValue({ id: 7 }) },
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 100,
          uuid: 'prop-other',
          userId: 999,
          locationId: null,
          verificationStatus: 'FAILED',
          isVerified: false,
          externalUnitId: null,
          _count: emptyCounts,
        }),
      },
    } as any

    const useCase = new ResetTenantConnectionRequestUseCase(prisma)
    await expect(useCase.execute('user-uuid-7', 'prop-other')).rejects.toThrow(
      NotFoundException,
    )
  })

  it('throws BadRequestException when connection is approved, verified, or linked', async () => {
    const prisma = {
      upward_user: { findUnique: jest.fn().mockResolvedValue({ id: 7 }) },
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 101,
          uuid: 'prop-approved',
          userId: 7,
          locationId: null,
          verificationStatus: 'APPROVED',
          isVerified: true,
          externalUnitId: '16256',
          _count: emptyCounts,
        }),
      },
    } as any

    const useCase = new ResetTenantConnectionRequestUseCase(prisma)
    await expect(
      useCase.execute('user-uuid-7', 'prop-approved'),
    ).rejects.toThrow(BadRequestException)
  })
})
