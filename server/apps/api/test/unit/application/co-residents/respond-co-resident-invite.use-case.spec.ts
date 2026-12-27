import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { RespondCoResidentInviteUseCase } from '../../../../src/application/use-cases/co-residents/respond-co-resident-invite.use-case'

describe('RespondCoResidentInviteUseCase', () => {
  const encryption = {
    hash: jest.fn((v: string) => `h:${v}`),
  } as any

  const makeSut = () => {
    const userRepo = {
      findByUuid: jest.fn().mockResolvedValue({
        id: 2,
        uuid: 'u-2',
        email: 'invitee@upward.ng',
        phone: '+2348022222222',
        firstName: 'Chidi',
        lastName: 'Eze',
      }),
    } as any
    const coResidentRepo = {
      findByUuid: jest.fn(),
      update: jest.fn().mockImplementation(async (_id, data) => ({
        uuid: 'cr-1',
        ...data,
      })),
    } as any
    const prisma = {
      upward_notification: { create: jest.fn().mockResolvedValue({}) },
    } as any
    return {
      useCase: new RespondCoResidentInviteUseCase(
        userRepo,
        coResidentRepo,
        prisma,
        encryption,
      ),
      coResidentRepo,
      prisma,
    }
  }

  it('approves a pending invitation and notifies the main resident', async () => {
    const { useCase, coResidentRepo, prisma } = makeSut()
    coResidentRepo.findByUuid.mockResolvedValue({
      id: 7,
      uuid: 'cr-1',
      userId: 2,
      invitedByUserId: 1,
      status: 'PENDING_APPROVAL',
      inviteExpiresAt: new Date(Date.now() + 86_400_000),
      userProperty: { uuid: 'prop-1', userId: 1 },
    })

    const res = await useCase.execute('u-2', 'cr-1', 'APPROVE')
    expect(res.status).toBe('ACTIVE')
    expect(coResidentRepo.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ status: 'ACTIVE', userId: 2 }),
    )
    expect(prisma.upward_notification.create).toHaveBeenCalled()
  })

  it('declines an invitation when user declines', async () => {
    const { useCase, coResidentRepo } = makeSut()
    coResidentRepo.findByUuid.mockResolvedValue({
      id: 7,
      uuid: 'cr-1',
      userId: 2,
      invitedByUserId: 1,
      status: 'PENDING_APPROVAL',
      inviteExpiresAt: new Date(Date.now() + 86_400_000),
      userProperty: { uuid: 'prop-1', userId: 1 },
    })

    const res = await useCase.execute('u-2', 'cr-1', 'DECLINE')
    expect(res.status).toBe('DECLINED')
  })

  it('rejects response from a different user or expired invite', async () => {
    const { useCase, coResidentRepo } = makeSut()
    coResidentRepo.findByUuid.mockResolvedValue({
      id: 7,
      uuid: 'cr-1',
      userId: 99,
      inviteeEmailHash: 'h:other@upward.ng',
      inviteePhoneHash: null,
      status: 'PENDING_APPROVAL',
      inviteExpiresAt: new Date(Date.now() + 86_400_000),
      userProperty: { uuid: 'prop-1', userId: 1 },
    })
    await expect(useCase.execute('u-2', 'cr-1', 'APPROVE')).rejects.toThrow(
      ForbiddenException,
    )

    coResidentRepo.findByUuid.mockResolvedValue({
      id: 7,
      uuid: 'cr-1',
      userId: 2,
      status: 'PENDING_APPROVAL',
      inviteExpiresAt: new Date(Date.now() - 1000),
      userProperty: { uuid: 'prop-1', userId: 1 },
    })
    await expect(useCase.execute('u-2', 'cr-1', 'APPROVE')).rejects.toThrow(
      BadRequestException,
    )
  })
})
