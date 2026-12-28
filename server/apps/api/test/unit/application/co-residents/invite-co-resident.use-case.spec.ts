import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common'
import { InviteCoResidentUseCase } from '../../../../src/application/use-cases/co-residents/invite-co-resident.use-case'
import { buildCoResidentInviteUrl } from '../../../../src/application/use-cases/co-residents/co-resident.mapper'

describe('InviteCoResidentUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
    encrypt: jest.fn((v: string) => v),
    hash: jest.fn((v: string) => `h:${v}`),
  } as any

  const makeSut = () => {
    const userRepo = {
      findByUuid: jest.fn().mockResolvedValue({
        id: 1,
        uuid: 'u-main',
        email: 'main@upward.ng',
        firstName: 'Ada',
        lastName: 'Obi',
        phone: '+2348011111111',
      }),
      findByEmail: jest.fn().mockResolvedValue(null),
      findByPhone: jest.fn().mockResolvedValue(null),
    } as any
    const coResidentRepo = {
      countActiveOrPendingByProperty: jest.fn().mockResolvedValue(0),
      findExistingForPropertyByContactOrUser: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (input) => ({
        id: 100,
        uuid: 'cr-100',
        ...input,
        externalCoTenantId: null,
        gtSyncStatus: null,
        approvedAt: null,
        declinedAt: null,
        revokedAt: null,
        leftAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    } as any
    const unitAccessService = {
      resolveUnitAccess: jest.fn().mockResolvedValue({
        role: 'MAIN_RESIDENT',
        property: {
          id: 10,
          uuid: 'prop-1',
          userId: 1,
          isPastTenancy: false,
          location: { address: 'Flat 2B', area: 'Lekki', state: 'Lagos' },
        },
        isPmConnected: false,
        isGtLinked: false,
      }),
    } as any
    const prisma = {
      upward_notification: { create: jest.fn().mockResolvedValue({}) },
    } as any
    const emailService = {
      sendGenericEmail: jest.fn().mockResolvedValue({}),
    } as any

    return {
      useCase: new InviteCoResidentUseCase(
        userRepo,
        coResidentRepo,
        unitAccessService,
        prisma,
        encryption,
        emailService,
      ),
      userRepo,
      coResidentRepo,
      unitAccessService,
      prisma,
      emailService,
    }
  }

  it('creates PENDING_SIGNUP invite for new user with custom permissions', async () => {
    const { useCase, coResidentRepo, emailService } = makeSut()
    const res = await useCase.execute('u-main', 'prop-1', {
      email: 'new@example.com',
      firstName: 'Tunde',
      accessPreset: 'CUSTOM',
      canPayRent: true,
      canSaveRent: true,
      canAccessComplaintsAndVisitors: false,
      canAccessBillsAndDocuments: false,
    })

    expect(res.existingUser).toBe(false)
    expect(coResidentRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'PENDING_SIGNUP',
        userId: null,
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: false,
        canAccessBillsAndDocuments: false,
      }),
    )
    expect(res.inviteUrl).toContain('/co-resident-invite?token=')
    expect(emailService.sendGenericEmail).toHaveBeenCalled()
  })

  it('creates PENDING_APPROVAL invite and notifies existing registered user', async () => {
    const { useCase, userRepo, coResidentRepo, prisma } = makeSut()
    userRepo.findByEmail.mockResolvedValue({
      id: 2,
      uuid: 'u-existing',
      email: 'existing@upward.ng',
      firstName: 'Chidi',
      lastName: 'Eze',
      passwordHash: '$2b$10$hashedpassword',
    })

    const res = await useCase.execute('u-main', 'prop-1', {
      email: 'existing@upward.ng',
      accessPreset: 'FULL',
    })

    expect(res.existingUser).toBe(true)
    expect(coResidentRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'PENDING_APPROVAL',
        userId: 2,
        canPayRent: true,
        canSaveRent: true,
        canAccessComplaintsAndVisitors: true,
        canAccessBillsAndDocuments: true,
      }),
    )
    expect(prisma.upward_notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 2,
          type: 'CO_RESIDENT_INVITE',
        }),
      }),
    )
  })

  it('blocks co-residents from inviting other co-residents', async () => {
    const { useCase, unitAccessService } = makeSut()
    unitAccessService.resolveUnitAccess.mockResolvedValue({
      role: 'CO_RESIDENT',
      property: { id: 10, uuid: 'prop-1', userId: 99, isPastTenancy: false },
    })

    await expect(
      useCase.execute('u-main', 'prop-1', {
        email: 'other@example.com',
        accessPreset: 'FULL',
      }),
    ).rejects.toThrow(ForbiddenException)
  })

  it('rejects self-invite and duplicate invite', async () => {
    const { useCase, coResidentRepo } = makeSut()
    await expect(
      useCase.execute('u-main', 'prop-1', {
        email: 'main@upward.ng',
        accessPreset: 'FULL',
      }),
    ).rejects.toThrow(BadRequestException)

    coResidentRepo.findExistingForPropertyByContactOrUser.mockResolvedValue({
      id: 50,
      status: 'ACTIVE',
    })
    await expect(
      useCase.execute('u-main', 'prop-1', {
        email: 'dup@example.com',
        accessPreset: 'FULL',
      }),
    ).rejects.toThrow(ConflictException)
  })

  it('uses only the first origin when FRONTEND_URL is comma-separated', () => {
    const prevPayApp = process.env['PAY_APP_URL']
    const prevUpwardPay = process.env['UPWARD_PAY_URL']
    const prevPayFrontend = process.env['PAY_FRONTEND_URL']
    const prevFrontend = process.env['FRONTEND_URL']
    delete process.env['PAY_APP_URL']
    delete process.env['UPWARD_PAY_URL']
    delete process.env['PAY_FRONTEND_URL']
    process.env['FRONTEND_URL'] =
      'https://upward-pay-dev-ophm25xona-ew.a.run.app,https://upward-admin-dev-ophm25xona-ew.a.run.app'

    try {
      const url = buildCoResidentInviteUrl('tok-123')
      expect(url).toBe(
        'https://upward-pay-dev-ophm25xona-ew.a.run.app/co-resident-invite?token=tok-123',
      )
      expect(url).not.toContain(',')
    } finally {
      if (prevPayApp !== undefined) process.env['PAY_APP_URL'] = prevPayApp
      else delete process.env['PAY_APP_URL']
      if (prevUpwardPay !== undefined) process.env['UPWARD_PAY_URL'] = prevUpwardPay
      else delete process.env['UPWARD_PAY_URL']
      if (prevPayFrontend !== undefined) process.env['PAY_FRONTEND_URL'] = prevPayFrontend
      else delete process.env['PAY_FRONTEND_URL']
      if (prevFrontend !== undefined) process.env['FRONTEND_URL'] = prevFrontend
      else delete process.env['FRONTEND_URL']
    }
  })
})
