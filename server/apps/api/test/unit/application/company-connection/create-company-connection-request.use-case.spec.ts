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
      upward_company_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 77,
          externalPropertyId: '1842',
          label: 'Bode Thomas Court',
          address: '12 Bode Thomas Street, Surulere, Lagos',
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
      companyPropertyUuid: 'comp-prop-uuid-77',
      blockName: 'Bode Thomas Court',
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
          payload: {
            event: 'tenant.created',
            data: {
              goodtenant_company_id: 75,
              goodtenant_property_id: 1842,
              upward_user_id: 'user-uuid-42',
              tenant: {
                first_name: 'Ada',
                last_name: 'Okafor',
                email: 'ada@example.com',
                phone: '+2348012345678',
                is_landlord: false,
              },
              unit: {
                name: 'Flat 4B',
              },
            },
          },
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

  it('creates PENDING property and join request for internal upward_property_manager without GT webhook', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z')
    const tx = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 701,
          uuid: 'prop-uuid-701',
          blockName: 'Block A',
          unitName: 'Flat 2',
          rentAmount: 0,
          createdAt: now,
          updatedAt: now,
        }),
      },
      upward_location: {
        create: jest.fn().mockResolvedValue({ id: 401 }),
      },
      upward_tenant_join_request: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 801 }),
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
        }),
      },
      upward_company: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      upward_property_manager: {
        findFirst: jest.fn().mockResolvedValue({
          id: 88,
          uuid: 'pm-internal-1',
          businessName: 'Sunrise Homes Ltd',
          firstName: 'Kola',
          lastName: 'Adeyemi',
          pmType: 'Property Manager',
          profilePic: null,
        }),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any

    const gtQueueService = {
      enqueueOutbound: jest.fn(),
    } as any

    const useCase = new CreateCompanyConnectionRequestUseCase(
      prisma,
      encryption,
      gtQueueService,
    )

    const result = await useCase.execute('user-uuid-42', {
      companyUuid: 'pm-internal-1',
      blockName: 'Block A',
      unitName: 'Flat 2',
      entryMethod: 'SEARCH',
    })

    expect(result.status).toBe('PENDING')
    expect(result.company.uuid).toBe('pm-internal-1')
    expect(result.company.name).toBe('Sunrise Homes Ltd')
    expect(tx.upward_tenant_join_request.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ownerPmId: 88,
          userPropertyId: 701,
          residentType: 'TENANT',
          status: 'PENDING',
        }),
      }),
    )
    expect(result.residentType).toBe('TENANT')
    expect(gtQueueService.enqueueOutbound).not.toHaveBeenCalled()
  })

  it('persists LANDLORD residentType, forces rentAmount=0, and sends resident_type + is_landlord in tenant.created webhook', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z')
    const tx = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 502,
          uuid: 'prop-uuid-502',
          blockName: 'Block D',
          unitName: 'House 8',
          residentType: 'LANDLORD',
          rentAmount: 0,
          createdAt: now,
          updatedAt: now,
        }),
      },
      upward_location: {
        create: jest.fn().mockResolvedValue({ id: 302 }),
      },
      upward_platform: {
        findUnique: jest.fn().mockResolvedValue({
          webhookUrl: 'https://gt.example.com/webhooks/upward',
        }),
      },
      upward_webhook_log: {
        create: jest.fn().mockResolvedValue({
          id: 'log-uuid-2',
          idempotencyKey: 'tenant.created:prop-uuid-502:456',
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
      upward_company_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 77,
          externalPropertyId: '1842',
          label: 'Bode Thomas Court',
          address: '12 Bode Thomas Street, Surulere, Lagos',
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
      companyPropertyUuid: 'comp-prop-uuid-77',
      blockName: 'Bode Thomas Court',
      unitName: 'House 8',
      residentType: 'LANDLORD',
      entryMethod: 'SEARCH',
      rentAmount: 1500000,
    })

    expect(result.residentType).toBe('LANDLORD')
    expect(result.rentAmount).toBe(0)
    expect(tx.upward_user_property.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          residentType: 'LANDLORD',
          rentAmount: 0,
          companyPropertyId: 77,
          externalPropertyId: '1842',
        }),
      }),
    )
    expect(tx.upward_webhook_log.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          event: 'tenant.created',
          payload: {
            event: 'tenant.created',
            data: {
              goodtenant_company_id: 75,
              goodtenant_property_id: 1842,
              upward_user_id: 'user-uuid-42',
              tenant: {
                first_name: 'Ada',
                last_name: 'Okafor',
                email: 'ada@example.com',
                phone: '+2348012345678',
                is_landlord: true,
              },
              unit: {
                name: 'House 8',
              },
            },
          },
        }),
      }),
    )
  })

  it('concatenates unitBlock and unitFlat using company onboardingConfig flatPrefix without duplicating prefix', async () => {
    const now = new Date('2026-12-22T09:00:00.000Z')
    const tx = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: 901,
          uuid: 'prop-uuid-901',
          ...data,
          createdAt: now,
          updatedAt: now,
        })),
      },
      upward_location: {
        create: jest.fn().mockResolvedValue({ id: 501 }),
      },
      upward_platform: {
        findUnique: jest.fn().mockResolvedValue({
          webhookUrl: 'https://gt.example.com/webhooks/upward',
        }),
      },
      upward_webhook_log: {
        create: jest.fn().mockResolvedValue({
          id: 'log-uuid-901',
          idempotencyKey: 'tenant.created:prop-uuid-901:123',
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
          id: 26,
          uuid: 'comp-uuid-26',
          externalCompanyId: '240',
          name: 'LSDPC Estate Ebutemetta',
          address: 'Glover Street, Lagos',
          logoUrl: null,
          platformId: 1,
          onboardingConfig: {
            unitInput: {
              mode: 'BLOCK_DROPDOWN_AND_FLAT',
              blockPrefix: 'Block',
              blockStart: 1,
              blockCount: 66,
              flatPrefix: 'Flat',
            },
          },
        }),
      },
      upward_company_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 72,
          externalPropertyId: '6965',
          label: 'Lsdpc Estate Ebutemetta',
          address: 'Glover Street, Lagos',
        }),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any

    const useCase = new CreateCompanyConnectionRequestUseCase(prisma, encryption)

    const res1 = await useCase.execute('user-uuid-42', {
      companyUuid: 'comp-uuid-26',
      companyPropertyUuid: 'cp-uuid-72',
      blockName: 'Lsdpc Estate Ebutemetta',
      unitName: 'ignored',
      unitBlock: 'Block 1',
      unitFlat: '2',
      entryMethod: 'SEARCH',
    })
    expect(res1.unitName).toBe('Block 1 Flat 2')
    expect(tx.upward_webhook_log.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          payload: expect.objectContaining({
            data: expect.objectContaining({
              unit: { name: 'Block 1 Flat 2' },
            }),
          }),
        }),
      }),
    )

    const res2 = await useCase.execute('user-uuid-42', {
      companyUuid: 'comp-uuid-26',
      companyPropertyUuid: 'cp-uuid-72',
      blockName: 'Lsdpc Estate Ebutemetta',
      unitName: 'ignored',
      unitBlock: 'Block 2',
      unitFlat: 'flat 5',
      entryMethod: 'SEARCH',
    })
    expect(res2.unitName).toBe('Block 2 Flat 5')
  })

  it('enforces digits-only flat values when flatInputType is NUMERIC', async () => {
    const now = new Date('2026-12-23T09:00:00.000Z')
    const tx = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: 902,
          uuid: 'prop-uuid-902',
          blockName: data.blockName,
          unitName: data.unitName,
          rentAmount: 0,
          createdAt: now,
          updatedAt: now,
        })),
      },
      upward_location: {
        create: jest.fn().mockResolvedValue({ id: 302 }),
      },
      upward_platform: {
        findUnique: jest.fn().mockResolvedValue({
          webhookUrl: 'https://gt.example.com/webhooks/upward',
        }),
      },
      upward_webhook_log: {
        create: jest.fn().mockResolvedValue({
          id: 'log-uuid-902',
          idempotencyKey: 'tenant.created:prop-uuid-902:123',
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
          id: 26,
          uuid: 'comp-uuid-26',
          externalCompanyId: '240',
          name: 'LSDPC Estate Ebutemetta',
          address: 'Glover Street, Lagos',
          logoUrl: null,
          platformId: 1,
          onboardingConfig: {
            unitInput: {
              mode: 'BLOCK_DROPDOWN_AND_FLAT',
              blockPrefix: 'Block',
              blockStart: 1,
              blockCount: 66,
              flatPrefix: 'Flat',
              flatInputType: 'NUMERIC',
            },
          },
        }),
      },
      upward_company_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 72,
          externalPropertyId: '6965',
          label: 'Lsdpc Estate Ebutemetta',
          address: 'Glover Street, Lagos',
        }),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    } as any

    const useCase = new CreateCompanyConnectionRequestUseCase(prisma, encryption)

    await expect(
      useCase.execute('user-uuid-42', {
        companyUuid: 'comp-uuid-26',
        companyPropertyUuid: 'cp-uuid-72',
        blockName: 'Lsdpc Estate Ebutemetta',
        unitName: 'ignored',
        unitBlock: 'Block 1',
        unitFlat: 'Go',
        entryMethod: 'SEARCH',
      }),
    ).rejects.toThrow(BadRequestException)

    await expect(
      useCase.execute('user-uuid-42', {
        companyUuid: 'comp-uuid-26',
        companyPropertyUuid: 'cp-uuid-72',
        blockName: 'Lsdpc Estate Ebutemetta',
        unitName: 'ignored',
        unitBlock: 'Block 1',
        unitFlat: '2A',
        entryMethod: 'SEARCH',
      }),
    ).rejects.toThrow(BadRequestException)

    const ok1 = await useCase.execute('user-uuid-42', {
      companyUuid: 'comp-uuid-26',
      companyPropertyUuid: 'cp-uuid-72',
      blockName: 'Lsdpc Estate Ebutemetta',
      unitName: 'ignored',
      unitBlock: 'Block 1',
      unitFlat: '2',
      entryMethod: 'SEARCH',
    })
    expect(ok1.unitName).toBe('Block 1 Flat 2')

    const ok2 = await useCase.execute('user-uuid-42', {
      companyUuid: 'comp-uuid-26',
      companyPropertyUuid: 'cp-uuid-72',
      blockName: 'Lsdpc Estate Ebutemetta',
      unitName: 'ignored',
      unitBlock: 'Block 1',
      unitFlat: 'Flat 2',
      entryMethod: 'SEARCH',
    })
    expect(ok2.unitName).toBe('Block 1 Flat 2')
  })
})
