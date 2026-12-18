import { ForbiddenException } from '@nestjs/common'
import { RejectExternalPropertyUseCase } from '../../../../src/application/use-cases/external/reject-external-property.use-case'

describe('RejectExternalPropertyUseCase', () => {
  const encryption = {
    decrypt: jest.fn((v: string) => v),
  } as any

  it('marks property as REJECTED and creates a tenant notification', async () => {
    const prisma = {
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          userId: 42,
          platformId: 3,
          company: { name: 'LSDPC', platformId: 3 },
          location: null,
        }),
        update: jest.fn().mockResolvedValue({
          uuid: 'prop-uuid-501',
          isVerified: false,
          verificationStatus: 'REJECTED',
          rejectionReason: 'Unit mismatch',
        }),
      },
      upward_notification: {
        create: jest.fn().mockResolvedValue({ id: 1 }),
      },
    } as any

    const useCase = new RejectExternalPropertyUseCase(prisma, encryption)
    const res = await useCase.execute(
      'prop-uuid-501',
      { reason: 'Unit mismatch' },
      { id: 3 },
    )

    expect(res.success).toBe(true)
    expect(res.data.verificationStatus).toBe('REJECTED')
    expect(prisma.upward_notification.create).toHaveBeenCalled()
  })

  it('forbids rejecting a property owned by another platform', async () => {
    const prisma = {
      upward_user_property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          userId: 42,
          platformId: 9,
          company: { name: 'Other', platformId: 9 },
        }),
      },
    } as any

    const useCase = new RejectExternalPropertyUseCase(prisma, encryption)
    await expect(
      useCase.execute('prop-uuid-501', {}, { id: 3 }),
    ).rejects.toThrow(ForbiddenException)
  })
})
