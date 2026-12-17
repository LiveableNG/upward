import { BadRequestException } from '@nestjs/common'
import { CreateCompanyConnectionRequestUseCase } from '../../../../src/application/use-cases/company-connection/create-company-connection-request.use-case'

describe('CreateCompanyConnectionRequestUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  it('creates a PENDING property request and dispatches webhook to Good Tenant', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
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
          name: 'LSDPC',
          address: 'Ilupeju, Lagos',
          email: 'estates@lsdpc.example',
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
    } as any

    const webhookService = {
      sendWebhook: jest.fn().mockResolvedValue(undefined),
    } as any

    const useCase = new CreateCompanyConnectionRequestUseCase(
      prisma,
      encryption,
      webhookService,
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
    expect(webhookService.sendWebhook).toHaveBeenCalledWith(
      3,
      'property_verification.requested',
      expect.objectContaining({
        propertyUuid: 'prop-uuid-501',
        requestType: 'COMPANY_CONNECTION',
        entryMethod: 'CODE',
        claimedDetails: expect.objectContaining({
          blockName: 'Block C',
          unitName: 'Flat 4B',
          rentAmount: 1500000,
        }),
      }),
    )
  })

  it('rejects when blockName or unitName is missing', async () => {
    const prisma = {} as any
    const webhookService = { sendWebhook: jest.fn() } as any
    const useCase = new CreateCompanyConnectionRequestUseCase(
      prisma,
      encryption,
      webhookService,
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
