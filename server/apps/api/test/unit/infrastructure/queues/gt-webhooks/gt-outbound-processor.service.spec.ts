import { GtOutboundProcessorService } from '../../../../../src/infrastructure/queues/gt-webhooks/gt-outbound-processor.service'

describe('GtOutboundProcessorService', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
    jest.restoreAllMocks()
  })

  it('sends tenant.created, saves returned registration_id, and marks log SENT', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ registration_id: 'gt-reg-888' }),
    }) as any

    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'log-1',
          url: 'https://gt.test/webhook',
          event: 'tenant.created',
          idempotencyKey: 'tenant.created:prop-1:abc',
          retries: 0,
          status: 'PROCESSING',
          payload: {
            event: 'tenant.created',
            data: { property_uuid: 'prop-1' },
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      upward_user_property: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    } as any

    const processor = new GtOutboundProcessorService(prisma)
    const res = await processor.processOutboundLog('log-1')

    expect(res).toEqual({ status: 'sent', registrationId: 'gt-reg-888' })
    expect(prisma.upward_user_property.updateMany).toHaveBeenCalledWith({
      where: { uuid: 'prop-1' },
      data: {
        gtSyncStatus: 'SENT',
        externalRegistrationId: 'gt-reg-888',
      },
    })
    expect(prisma.upward_webhook_log.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-1' },
        data: expect.objectContaining({
          status: 'SENT',
          responseCode: 201,
        }),
      }),
    )
  })

  it('marks FAILED and throws on 429 rate-limit so BullMQ retries with backoff', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => JSON.stringify({ message: 'Too many requests' }),
    }) as any

    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'log-2',
          url: 'https://gt.test/webhook',
          event: 'tenant.created',
          idempotencyKey: 'tenant.created:prop-2:abc',
          retries: 0,
          status: 'PROCESSING',
          payload: { event: 'tenant.created', data: { property_uuid: 'prop-2' } },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      upward_user_property: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    } as any

    const processor = new GtOutboundProcessorService(prisma)
    await expect(processor.processOutboundLog('log-2')).rejects.toThrow(
      'Downstream returned HTTP 429',
    )
    expect(prisma.upward_webhook_log.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-2' },
        data: expect.objectContaining({
          status: 'FAILED',
          retries: 1,
        }),
      }),
    )
  })

  it('dead-letters permanent 400 errors, extracts propertyUuid from idempotencyKey, and marks tenant.created FAILED with GT message', async () => {
    const gtMessage =
      'A unit named Block 48 Flat 7 already exists on this property.'
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({
          error: { message: gtMessage, status_code: 400 },
        }),
    }) as any

    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'log-3',
          url: 'https://gt.test/webhook',
          event: 'tenant.created',
          idempotencyKey: 'tenant.created:prop-3:abc',
          retries: 0,
          status: 'PROCESSING',
          payload: { event: 'tenant.created', data: { unit: { name: 'Block 48 Flat 7' } } },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      upward_user_property: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    } as any

    const processor = new GtOutboundProcessorService(prisma)
    const res = await processor.processOutboundLog('log-3')

    expect(res).toEqual({ status: 'dead_letter' })
    expect(prisma.upward_webhook_log.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-3' },
        data: expect.objectContaining({
          status: 'DEAD_LETTER',
          responseCode: 400,
          errorMessage: gtMessage,
        }),
      }),
    )
    expect(prisma.upward_user_property.updateMany).toHaveBeenCalledWith({
      where: {
        uuid: 'prop-3',
        isVerified: false,
        externalUnitId: null,
      },
      data: {
        gtSyncStatus: 'FAILED',
        verificationStatus: 'FAILED',
        rejectionReason: gtMessage,
      },
    })
  })

  it('marks tenant.created property FAILED when retries are exhausted on 5xx errors', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () =>
        JSON.stringify({ error: { message: 'Internal GT error' } }),
    }) as any

    const prisma = {
      upward_webhook_log: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'log-4',
          url: 'https://gt.test/webhook',
          event: 'tenant.created',
          idempotencyKey: 'tenant.created:prop-4:xyz',
          retries: 99,
          status: 'PROCESSING',
          payload: { event: 'tenant.created', data: {} },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      upward_user_property: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    } as any

    const processor = new GtOutboundProcessorService(prisma)
    await expect(processor.processOutboundLog('log-4')).rejects.toThrow(
      'Downstream returned HTTP 500',
    )
    expect(prisma.upward_user_property.updateMany).toHaveBeenCalledWith({
      where: {
        uuid: 'prop-4',
        isVerified: false,
        externalUnitId: null,
      },
      data: {
        gtSyncStatus: 'FAILED',
        verificationStatus: 'FAILED',
        rejectionReason: 'Internal GT error',
      },
    })
  })
})
