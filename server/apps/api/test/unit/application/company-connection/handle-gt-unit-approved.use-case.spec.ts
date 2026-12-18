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

  it('prefers unverified property when resolving by upward_user_id + company_id without registration_id', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce({
      id: 602,
      uuid: 'prop-uuid-602',
      isVerified: false,
      externalUnitId: null,
      externalRegistrationId: null,
    })

    const prisma = {
      upward_user_property: { findFirst },
    } as any

    const verifyAndAssign = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any

    const useCase = new HandleGtUnitApprovedUseCase(prisma, verifyAndAssign)
    const res = await useCase.execute(3, {
      upward_user_id: 'user-uuid-1',
      status: 'approved',
      goodtenant_unit_id: 1842,
    })

    expect(res).toEqual({ success: true })
    expect(findFirst).toHaveBeenCalledTimes(1)
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        isPastTenancy: false,
        user: { uuid: 'user-uuid-1' },
        platformId: 3,
        isVerified: false,
      },
      orderBy: { updatedAt: 'desc' },
    })
    expect(verifyAndAssign.execute).toHaveBeenCalledWith(
      'prop-uuid-602',
      expect.objectContaining({ externalUnitId: '1842' }),
      { id: 3 },
    )
  })

  it('falls back to already verified property on duplicate approval by upward_user_id + company_id', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 601,
        uuid: 'prop-uuid-601',
        isVerified: true,
        externalUnitId: 'prop-uuid-601',
        externalRegistrationId: null,
      })

    const prisma = {
      upward_user_property: { findFirst },
    } as any

    const verifyAndAssign = {
      execute: jest.fn(),
    } as any

    const useCase = new HandleGtUnitApprovedUseCase(prisma, verifyAndAssign)
    const res = await useCase.execute(3, {
      company_id: 75,
      upward_user_id: 'user-uuid-1',
    })

    expect(findFirst).toHaveBeenCalledTimes(2)
    expect(res).toMatchObject({ alreadyApproved: true, propertyUuid: 'prop-uuid-601' })
    expect(verifyAndAssign.execute).not.toHaveBeenCalled()
  })

  it('forwards is_landlord / resident_type override from GT unit.approved webhook', async () => {
    const prisma = {
      upward_user_property: {
        findFirst: jest.fn().mockResolvedValue({
          id: 701,
          uuid: 'prop-uuid-701',
          isVerified: false,
          externalUnitId: null,
          externalRegistrationId: null,
        }),
      },
    } as any

    const verifyAndAssign = {
      execute: jest.fn().mockResolvedValue({ success: true }),
    } as any

    const useCase = new HandleGtUnitApprovedUseCase(prisma, verifyAndAssign)
    await useCase.execute(3, {
      upward_user_id: 'user-uuid-1',
      goodtenant_unit_id: 2020,
      is_landlord: true,
    })

    expect(verifyAndAssign.execute).toHaveBeenCalledWith(
      'prop-uuid-701',
      expect.objectContaining({
        externalUnitId: '2020',
        residentType: 'LANDLORD',
      }),
      { id: 3 },
    )
  })
})
