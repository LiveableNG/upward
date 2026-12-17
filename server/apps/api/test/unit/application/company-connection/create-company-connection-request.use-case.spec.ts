import { BadRequestException } from '@nestjs/common'
import { CreateCompanyConnectionRequestUseCase } from '../../../../src/application/use-cases/company-connection/create-company-connection-request.use-case'

describe('CreateCompanyConnectionRequestUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  it('commits PENDING property + QUEUED tenant.created outbox log in one transaction and enqueues asynchronously', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z')
    const tx = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          blockName: 'Block C',
          unitName: 'Flat 4B',
          rentAmount: 1500000,
          createdAt: now,
          updatedAt: now,
        }),
      },
      upward_location: {
        create: jest.fn().mockResolvedValue({ id: 301 }),
      },
      upward_platform: {
        findUnique: jest.fn().mockResolvedValue({
          webhookUrl: 'https://gt.example.com/webhooks/upward',
        }),
      },
      upward_webhook_log: {
        create: jest.fn().mockResolvedValue({
          id: 'log-uuid-1',
          idempotencyKey: 'tenant.created:prop-uuid-501:123',
        }),
      },
    }

    const prisma = {
      upward_user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 42,
          uuid: 'user-uuid-42',
          firstName: 'Ada',
          lastName: 'Okafor',
          email: 'ada@example.com',
          phone: '+2348012345678',
        }),
      },
      upward_company: {
        findUnique: jest.fn().mockResolvedValue({
          id: 7,
          uuid: 'company-uuid-7',
          externalCompanyId: '75',
          name: 'Acme Estates',
          address: '12 Bode Thomas Street, Surulere, Lagos',
          email: 'hello@acme.test',
          logoUrl: null,
          platformId: 3,
        }),
      },
      upward_company_connect_code: {
        findUnique: jest.fn().mockResolvedValue({
          id: 99,
          uuid: 'code-uuid-99',
          companyId: 7,
          isActive: true,
          expiresAt: null,
        }),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any

    const gtQueueService = {
      enqueueOutbound: jest.fn().mockResolvedValue(true),
    } as any

    const useCase = new CreateCompanyConnectionRequestUseCase(
      prisma,
      encryption,
      gtQueueService,
    )

    const result = await useCase.execute('user-uuid-42', {
      companyUuid: 'company-uuid-7',
      blockName: 'Block C',
      unitName: 'Flat 4B',
      entryMethod: 'CODE',
      connectCodeUuid: 'code-uuid-99',
      rentAmount: 1500000,
    })

    expect(result.status).toBe('PENDING')
    expect(result.blockName).toBe('Block C')
    expect(result.unitName).toBe('Flat 4B')
    expect(result.entryMethod).toBe('CODE')

    expect(tx.upward_webhook_log.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          platformId: 3,
          event: 'tenant.created',
          status: 'QUEUED',
          direction: 'OUTGOING',
          payload: expect.objectContaining({
            event: 'tenant.created',
            data: expect.objectContaining({
              goodtenant_company_id: 75,
              company_id: 75,
              upward_user_id: 'user-uuid-42',
              property_uuid: 'prop-uuid-501',
            }),
          }),
        }),
      }),
    )

    expect(gtQueueService.enqueueOutbound).toHaveBeenCalledWith(
      'log-uuid-1',
      'tenant.created:prop-uuid-501:123',
    )
  })

  it('rejects when blockName or unitName is missing', async () => {
    const prisma = {} as any
    const gtQueueService = { enqueueOutbound: jest.fn() } as any
    const useCase = new CreateCompanyConnectionRequestUseCase(
      prisma,
      encryption,
      gtQueueService,
    )

    await expect(
      useCase.execute('user-uuid-42', {
        companyUuid: 'company-uuid-7',
        blockName: '   ',
        unitName: 'Flat 4B',
        entryMethod: 'CODE',
      }),
    ).rejects.toThrow(BadRequestException)
  })
})
