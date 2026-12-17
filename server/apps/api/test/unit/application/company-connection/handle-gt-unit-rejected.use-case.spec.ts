import { HandleGtUnitRejectedUseCase } from '../../../../src/application/use-cases/company-connection/handle-gt-unit-rejected.use-case'

describe('HandleGtUnitRejectedUseCase', () => {
  it('resolves property and delegates to RejectExternalPropertyUseCase', async () => {
    const prisma = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          isVerified: false,
          verificationStatus: 'PENDING',
          rejectionReason: null,
        }),
      },
    } as any

    const rejectUseCase = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any

    const useCase = new HandleGtUnitRejectedUseCase(prisma, rejectUseCase)
    const res = await useCase.execute(3, {
      registration_id: 'reg-999',
      reason: 'Unit not found in Block C',
    })

    expect(res).toEqual({ success: true })
    expect(rejectUseCase.execute).toHaveBeenCalledWith(
      'prop-uuid-501',
      { reason: 'Unit not found in Block C' },
      { id: 3 },
    )
  })
})
