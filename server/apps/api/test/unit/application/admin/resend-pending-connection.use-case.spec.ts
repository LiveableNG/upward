import { BadRequestException, NotFoundException } from '@nestjs/common'
import { ResendPendingConnectionUseCase } from '../../../../src/application/use-cases/admin/resend-pending-connection.use-case'

describe('ResendPendingConnectionUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  const makeProperty = (overrides: any = {}) => ({
    id: 628,
    uuid: 'prop-uuid-628',
    blockName: 'Block 7',
    unitName: 'Block 7 Flat 6',
    residentType: 'LANDLORD',
    verificationStatus: 'PENDING',
    isVerified: false,
    externalUnitId: null,
    companyPropertyId: null,
    user: {
      uuid: 'user-uuid-712',
      firstName: ' Monisola ',
      lastName: ' Bello ',
      email: 'bellomonisola77@gmail.com',
      phone: null,
    },
    company: {
      id: 26,
      uuid: 'comp-uuid-26',
      platformId: 1,
      externalCompanyId: '240',
    },
    companyProperty: null,
    ...overrides,
  })

  const makeDeps = (property: any, activeCompanyProps: any[] = []) => {
    const tx = {
      upward_user_property: {
        update: jest.fn().mockResolvedValue({}),
      },
      upward_webhook_log: {
        create: jest.fn().mockResolvedValue({
          id: 'outbox-uuid-1',
          idempotencyKey: 'tenant.created:prop-uuid-628:abc',
        }),
      },
    }
    const prisma = {
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue(property),
      },
      upward_platform: {
        findUnique: jest.fn().mockResolvedValue({
          webhookUrl: 'https://api.goodtenants.io/api-upward/v1/webhook',
        }),
      },
      upward_company_property: {
        findMany: jest.fn().mockResolvedValue(activeCompanyProps),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any
    const queue = {
      enqueueOutbound: jest.fn().mockResolvedValue(true),
    } as any
    return {
      tx,
      prisma,
      queue,
      useCase: new ResendPendingConnectionUseCase(prisma, encryption, queue),
    }
  }

  it('re-queues tenant.created with healed single active companyProperty and enqueues job', async () => {
    const { tx, queue, useCase } = makeDeps(makeProperty(), [
      { id: 72, externalPropertyId: '6965', label: 'Lsdpc Estate Ebutemetta' },
    ])

    const result = await useCase.execute('prop-uuid-628')

    expect(result).toEqual({
      propertyUuid: 'prop-uuid-628',
      webhookLogId: 'outbox-uuid-1',
      status: 'QUEUED',
      goodtenantCompanyId: 240,
      goodtenantPropertyId: 6965,
      unitName: 'Block 7 Flat 6',
    })

    expect(tx.upward_user_property.update).toHaveBeenCalledWith({
      where: { id: 628 },
      data: expect.objectContaining({
        verificationStatus: 'PENDING',
        gtSyncStatus: 'QUEUED',
        rejectionReason: null,
        platformId: 1,
        companyPropertyId: 72,
        externalPropertyId: '6965',
      }),
    })

    expect(tx.upward_webhook_log.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          platformId: 1,
          event: 'tenant.created',
          status: 'QUEUED',
          direction: 'OUTGOING',
          payload: {
            event: 'tenant.created',
            data: {
              goodtenant_company_id: 240,
              goodtenant_property_id: 6965,
              upward_user_id: 'user-uuid-712',
              tenant: {
                first_name: 'Monisola',
                last_name: 'Bello',
                email: 'bellomonisola77@gmail.com',
                phone: null,
                is_landlord: true,
              },
              unit: {
                name: 'Block 7 Flat 6',
              },
            },
          },
        }),
      }),
    )

    expect(queue.enqueueOutbound).toHaveBeenCalledWith(
      'outbox-uuid-1',
      'tenant.created:prop-uuid-628:abc',
    )
  })

  it('throws NotFoundException when connection does not exist', async () => {
    const { useCase } = makeDeps(null)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundException)
  })

  it('rejects already-approved, verified, or non-platform connections', async () => {
    await expect(
      makeDeps(makeProperty({ verificationStatus: 'APPROVED' })).useCase.execute(
        'prop-uuid-628',
      ),
    ).rejects.toThrow(BadRequestException)

    await expect(
      makeDeps(makeProperty({ isVerified: true })).useCase.execute('prop-uuid-628'),
    ).rejects.toThrow(BadRequestException)

    await expect(
      makeDeps(makeProperty({ company: { id: 1, platformId: null } })).useCase.execute(
        'prop-uuid-628',
      ),
    ).rejects.toThrow(BadRequestException)
  })
})
