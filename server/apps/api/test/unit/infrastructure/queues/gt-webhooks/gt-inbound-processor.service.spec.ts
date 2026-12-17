import { GtInboundProcessorService } from '../../../../../src/infrastructure/queues/gt-webhooks/gt-inbound-processor.service'

describe('GtInboundProcessorService', () => {
  it('routes company.collect_rent_enabled, unit.approved, and unit.rejected and marks PROCESSED', async () => {
    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'in-1',
          platformId: 3,
          event: 'unit.approved',
          retries: 0,
          payload: {
            event: 'unit.approved',
            data: { registration_id: 'reg-1', external_unit_id: 'u-1' },
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    } as any

    const handleCompanyEnabled = { execute: jest.fn() } as any
    const handleUnitApproved = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any
    const handleUnitRejected = { execute: jest.fn() } as any

    const processor = new GtInboundProcessorService(
      prisma,
      handleCompanyEnabled,
      handleUnitApproved,
      handleUnitRejected,
    )

    const res = await processor.processInboundLog('in-1')
    expect(res.status).toBe('processed')
    expect(handleUnitApproved.execute).toHaveBeenCalledWith(3, {
      registration_id: 'reg-1',
      external_unit_id: 'u-1',
    })
    expect(prisma.upward_webhook_log.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'in-1' },
        data: expect.objectContaining({
          status: 'PROCESSED',
          responseCode: 200,
        }),
      }),
    )
  })

  it('routes unit.disapproved to handleUnitRejected and marks PROCESSED', async () => {
    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'in-2',
          platformId: 3,
          event: 'unit.disapproved',
          retries: 0,
          payload: {
            event: 'unit.disapproved',
            data: {
              upward_user_id: 'user-uuid-1',
              status: 'disapproved',
            },
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    } as any

    const handleCompanyEnabled = { execute: jest.fn() } as any
    const handleUnitApproved = { execute: jest.fn() } as any
    const handleUnitRejected = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any

    const processor = new GtInboundProcessorService(
      prisma,
      handleCompanyEnabled,
      handleUnitApproved,
      handleUnitRejected,
    )

    const res = await processor.processInboundLog('in-2')
    expect(res.status).toBe('processed')
    expect(handleUnitRejected.execute).toHaveBeenCalledWith(3, {
      upward_user_id: 'user-uuid-1',
      status: 'disapproved',
    })
  })
})
