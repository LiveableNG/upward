import { BadRequestException, NotFoundException } from '@nestjs/common'
import { ResetPendingConnectionUseCase } from '../../../../src/application/use-cases/admin/reset-pending-connection.use-case'

describe('ResetPendingConnectionUseCase', () => {
  const makeProperty = (overrides: any = {}) => ({
    id: 628,
    uuid: 'prop-uuid-628',
    locationId: 193,
    verificationStatus: 'PENDING',
    isVerified: false,
    externalUnitId: null,
    user: { uuid: 'user-uuid-712' },
    _count: {
      paymentProofs: 0,
      paymentRequests: 0,
      platformRentPayments: 0,
      rentCycles: 0,
      tenancyPeriods: 0,
      rentDepositBalances: 0,
      rentDepositTransactions: 0,
    },
    ...overrides,
  })

  const makeDeps = (property: any, remainingLocationRefs = 0) => {
    const tx = {
      upward_user_property: {
        delete: jest.fn().mockResolvedValue({ id: 628 }),
        count: jest.fn().mockResolvedValue(remainingLocationRefs),
      },
      upward_location: {
        delete: jest.fn().mockResolvedValue({ id: 193 }),
      },
    }
    const prisma = {
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue(property),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any
    const cache = {
      invalidateAll: jest.fn().mockResolvedValue(undefined),
    } as any
    return {
      tx,
      prisma,
      cache,
      useCase: new ResetPendingConnectionUseCase(prisma, cache),
    }
  }

  it('deletes unverified PENDING connection and orphaned location, then invalidates cache', async () => {
    const { tx, cache, useCase } = makeDeps(makeProperty(), 0)

    const result = await useCase.execute('prop-uuid-628')

    expect(result).toEqual({
      deletedPropertyUuid: 'prop-uuid-628',
      userUuid: 'user-uuid-712',
      previousStatus: 'PENDING',
    })
    expect(tx.upward_user_property.delete).toHaveBeenCalledWith({
      where: { id: 628 },
    })
    expect(tx.upward_location.delete).toHaveBeenCalledWith({
      where: { id: 193 },
    })
    expect(cache.invalidateAll).toHaveBeenCalledTimes(1)
  })

  it('keeps location when still referenced by another property', async () => {
    const { tx, useCase } = makeDeps(makeProperty(), 2)

    await useCase.execute('prop-uuid-628')

    expect(tx.upward_user_property.delete).toHaveBeenCalledTimes(1)
    expect(tx.upward_location.delete).not.toHaveBeenCalled()
  })

  it('throws NotFoundException when connection does not exist', async () => {
    const { useCase } = makeDeps(null)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundException)
  })

  it('rejects APPROVED, verified, or linked external unit connections', async () => {
    await expect(
      makeDeps(makeProperty({ verificationStatus: 'APPROVED' })).useCase.execute(
        'prop-uuid-628',
      ),
    ).rejects.toThrow(BadRequestException)

    await expect(
      makeDeps(makeProperty({ isVerified: true })).useCase.execute('prop-uuid-628'),
    ).rejects.toThrow(BadRequestException)

    await expect(
      makeDeps(makeProperty({ externalUnitId: '1842' })).useCase.execute(
        'prop-uuid-628',
      ),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects connections that already have financial or tenancy records', async () => {
    const { useCase } = makeDeps(
      makeProperty({
        _count: {
          paymentProofs: 1,
          paymentRequests: 0,
          platformRentPayments: 0,
          rentCycles: 0,
          tenancyPeriods: 0,
          rentDepositBalances: 0,
          rentDepositTransactions: 0,
        },
      }),
    )

    await expect(useCase.execute('prop-uuid-628')).rejects.toThrow(
      BadRequestException,
    )
  })
})
