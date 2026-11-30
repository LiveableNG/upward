import { UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ProcessArmWebhookUseCase } from '../../../../../src/application/use-cases/rent-savings/process-arm-webhook.use-case'

describe('ProcessArmWebhookUseCase (ARM Connect /merchant-crm-webhook alignment)', () => {
  const buildSut = (secret = '') => {
    const kycUpdates: any[] = []
    const vaultUpdates: any[] = []
    const notifications: any[] = []

    const prisma: any = {
      upward_kyc_verification: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockImplementation(async (args) => {
          kycUpdates.push(args)
          return { count: 1 }
        }),
      },
      upward_user: {
        findUnique: jest.fn().mockResolvedValue({ id: 42 }),
      },
      upward_rent_vault: {
        updateMany: jest.fn().mockImplementation(async (args) => {
          vaultUpdates.push(args)
          return { count: 1 }
        }),
      },
      upward_notification: {
        create: jest.fn().mockImplementation(async (args) => {
          notifications.push(args.data)
          return args.data
        }),
      },
    }

    const encryption: any = {
      hash: jest.fn((v: string) => `hash:${v}`),
    }

    const config = new ConfigService({
      ARM_WEBHOOK_SECRET: secret,
      ARM_EMAIL: 'GoodTenant@yopmail.com',
      ARM_OMNIBUS_MEMBERSHIP_ID: '3005679',
    })

    const useCase = new ProcessArmWebhookUseCase(prisma, encryption, config)
    return { useCase, prisma, kycUpdates, vaultUpdates, notifications }
  }

  it('processes official ARM Approved webhook payload and updates KYC + vault status', async () => {
    const { useCase, kycUpdates, vaultUpdates, notifications } = buildSut()

    const res = await useCase.execute({
      membershipId: '3009123',
      approvalStatus: 'Approved',
      merchantId: 'ESTHER',
      zanibalId: 'ZAN-8899',
      email: 'tenant@example.com',
      bvn: '22345678901',
    })

    expect(res).toMatchObject({
      status: 'success',
      received: true,
      matched: true,
      armSyncStatus: 'APPROVED',
      membershipId: '3009123',
      zanibalId: 'ZAN-8899',
    })

    expect(kycUpdates[0]).toEqual({
      where: { userId: 42 },
      data: expect.objectContaining({
        armCustomerMembershipId: '3009123',
        armZanibalId: 'ZAN-8899',
        armSyncStatus: 'APPROVED',
        armFailureReason: null,
        armCompletedSections: 63,
      }),
    })

    expect(vaultUpdates[0]).toEqual({
      where: { userId: 42 },
      data: expect.objectContaining({
        providerMembershipId: '3009123',
        providerCrmStatus: 'Approved',
      }),
    })

    expect(notifications[0]).toMatchObject({
      userId: 42,
      title: 'Investment Account Approved',
    })
  })

  it('processes official ARM Rejected webhook payload and persists rejectionReason', async () => {
    const { useCase, kycUpdates, vaultUpdates, notifications } = buildSut()

    const res = await useCase.execute({
      membershipId: '3009123',
      approvalStatus: 'Rejected',
      email: 'tenant@example.com',
      rejectionReason: 'Utility bill address does not match residential address',
    })

    expect(res.armSyncStatus).toBe('REJECTED')
    expect(kycUpdates[0].data).toMatchObject({
      armSyncStatus: 'REJECTED',
      armFailureReason: 'Utility bill address does not match residential address',
    })
    expect(vaultUpdates[0].data).toMatchObject({
      providerCrmStatus: 'Rejected',
    })
    expect(notifications[0].message).toMatch(/Utility bill address/i)
  })

  it('ignores merchant-level approval webhooks cleanly without corrupting tenant records', async () => {
    const { useCase, prisma, kycUpdates, vaultUpdates } = buildSut()

    const res = await useCase.execute({
      membershipId: '3005679',
      approvalStatus: 'Approved',
      email: 'GoodTenant@yopmail.com',
      zanibalId: 'ZAN-MERCHANT',
    })

    expect(res).toMatchObject({
      status: 'success',
      scope: 'MERCHANT',
      membershipId: '3005679',
    })
    expect(prisma.upward_user.findUnique).not.toHaveBeenCalled()
    expect(kycUpdates).toHaveLength(0)
    expect(vaultUpdates).toHaveLength(0)
  })

  it('enforces ARM_WEBHOOK_SECRET when configured', async () => {
    const { useCase } = buildSut('super-secret-token')

    await expect(
      useCase.execute({ membershipId: '3009123', approvalStatus: 'Approved' }, { token: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException)

    const valid = await useCase.execute(
      { membershipId: '3009123', approvalStatus: 'Approved', email: 'tenant@example.com' },
      { headerSecret: 'super-secret-token' },
    )
    expect(valid.armSyncStatus).toBe('APPROVED')
  })
})
