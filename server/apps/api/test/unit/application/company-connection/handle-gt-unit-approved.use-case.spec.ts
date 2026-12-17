import { HandleGtUnitApprovedUseCase } from '../../../../src/application/use-cases/company-connection/handle-gt-unit-approved.use-case'

describe('HandleGtUnitApprovedUseCase', () => {
  it('resolves property by registration_id and delegates to VerifyAndAssignExternalPropertyUseCase', async () => {
    const prisma = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          isVerified: false,
          externalUnitId: null,
          externalRegistrationId: 'reg-999',
        }),
      },
    } as any

    const verifyAndAssign = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any

    const useCase = new HandleGtUnitApprovedUseCase(prisma, verifyAndAssign)
    const res = await useCase.execute(3, {
      company_id: 75,
      registration_id: 'reg-999',
      external_unit_id: 'UNIT-42',
      external_property_id: 'PROP-7',
      rent_amount: 1500000,
    })

    expect(res).toEqual({ success: true })
    expect(verifyAndAssign.execute).toHaveBeenCalledWith(
      'prop-uuid-501',
      expect.objectContaining({
        externalUnitId: 'UNIT-42',
        externalPropertyId: 'PROP-7',
        rentAmount: 1500000,
      }),
      { id: 3 },
    )
  })

  it('skips duplicate unit.approved when already verified with matching externalUnitId', async () => {
    const prisma = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 501,
          uuid: 'prop-uuid-501',
          isVerified: true,
          externalUnitId: 'UNIT-42',
          externalRegistrationId: 'reg-999',
        }),
      },
    } as any

    const verifyAndAssign = {
      execute: jest.fn(),
    } as any

    const useCase = new HandleGtUnitApprovedUseCase(prisma, verifyAndAssign)
    const res = await useCase.execute(3, {
      registration_id: 'reg-999',
      external_unit_id: 'UNIT-42',
    })

    expect(res).toMatchObject({ alreadyApproved: true, propertyUuid: 'prop-uuid-501' })
    expect(verifyAndAssign.execute).not.toHaveBeenCalled()
  })
})
