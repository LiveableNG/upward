import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { ExecuteLandlordSettlementUseCase } from '../../../../src/application/use-cases/rent-savings/execute-landlord-settlement.use-case'
import { WithdrawMaturedRentVaultUseCase } from '../../../../src/application/use-cases/rent-savings/withdraw-matured-rent-vault.use-case'
import { DisburseEmergencyAdvanceUseCase } from '../../../../src/application/use-cases/rent-savings/disburse-emergency-advance.use-case'

describe('Co-resident rent savings & loans guardrails', () => {
  const baseVault = {
    id: 1,
    uuid: 'v-1',
    userId: 2,
    userPropertyId: 10,
    targetAmountKobo: 100_000_00n,
    currentPrincipalKobo: 100_000_00n,
    accruedYieldKobo: 5_000_00n,
    contractualDueDate: new Date(Date.now() + 10 * 86_400_000),
    unlockDate: new Date(Date.now() - 20 * 86_400_000),
    lockStatus: 'SETTLEMENT_READY',
    autoBypassPmApproval: true,
    investmentProvider: null,
  }

  it('enforces main resident landlord bank account on co-resident settlement', async () => {
    const rentVaultRepo = {
      findByUuid: jest.fn().mockResolvedValue(baseVault),
      createTransaction: jest.fn().mockResolvedValue({ id: 1 }),
      update: jest.fn().mockResolvedValue(baseVault),
      findSavingsScoreByVaultId: jest.fn().mockResolvedValue({ totalScore: 50, historyLog: [] }),
      upsertSavingsScore: jest.fn().mockResolvedValue({}),
    } as any
    const rentAdvanceRepo = { findActiveByVaultId: jest.fn().mockResolvedValue(null) } as any
    const rentSettlementRepo = { create: jest.fn().mockResolvedValue({}) } as any
    const providerRegistry = { getProvider: jest.fn() } as any
    const unitAccessService = {
      resolveUnitAccessById: jest.fn().mockResolvedValue({
        role: 'CO_RESIDENT',
        property: { id: 10, userId: 1 },
      }),
      resolveUnitLandlordPayout: jest.fn().mockReturnValue({
        landlordName: 'Main Landlord',
        bankCode: '058',
        accountNumber: '0123456789',
      }),
    } as any

    const useCase = new ExecuteLandlordSettlementUseCase(
      rentVaultRepo,
      rentAdvanceRepo,
      rentSettlementRepo,
      providerRegistry,
      undefined,
      undefined,
      unitAccessService,
    )

    await useCase.execute(2, 'v-1', {
      landlord_bank_code: '011',
      landlord_account_number: '9999999999',
      landlord_name: 'Spoofed Name',
    })

    expect(rentSettlementRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        landlordBankCode: '058',
        landlordAccountNumber: '0123456789',
        landlordName: 'Main Landlord',
      }),
    )
  })

  it('blocks co-resident settlement when main resident has not configured landlord account', async () => {
    const rentVaultRepo = { findByUuid: jest.fn().mockResolvedValue(baseVault) } as any
    const unitAccessService = {
      resolveUnitAccessById: jest.fn().mockResolvedValue({
        role: 'CO_RESIDENT',
        property: { id: 10, userId: 1 },
      }),
      resolveUnitLandlordPayout: jest.fn().mockReturnValue({
        landlordName: 'Landlord',
        bankCode: null,
        accountNumber: null,
      }),
    } as any

    const useCase = new ExecuteLandlordSettlementUseCase(
      rentVaultRepo,
      { findActiveByVaultId: jest.fn() } as any,
      { create: jest.fn() } as any,
      { getProvider: jest.fn() } as any,
      undefined,
      undefined,
      unitAccessService,
    )

    await expect(
      useCase.execute(2, 'v-1', {
        landlord_bank_code: '011',
        landlord_account_number: '9999999999',
        landlord_name: 'Anything',
      }),
    ).rejects.toThrow(BadRequestException)
  })

  it('blocks matured personal bank withdrawal for active co-resident while unit rent is unpaid', async () => {
    const rentVaultRepo = { findByUuid: jest.fn().mockResolvedValue(baseVault) } as any
    const prisma = {
      upward_user_property: {},
      upward_payment_request: { findFirst: jest.fn().mockResolvedValue(null) },
    } as any
    const unitAccessService = {
      resolveUnitAccessById: jest.fn().mockResolvedValue({
        role: 'CO_RESIDENT',
        property: { id: 10, userId: 1, rentAmount: 1_000_000, amountPaid: 0, amountRemaining: 1_000_000 },
      }),
    } as any

    const useCase = new WithdrawMaturedRentVaultUseCase(
      rentVaultRepo,
      { findActiveByVaultId: jest.fn() } as any,
      undefined,
      prisma,
      undefined,
      undefined,
      undefined,
      unitAccessService,
    )

    await expect(useCase.execute(2, 'v-1')).rejects.toThrow(ForbiddenException)
  })

  it('blocks loans/emergency advances when unit is not connected to a PM', async () => {
    const rentVaultRepo = { findByUuid: jest.fn().mockResolvedValue(baseVault) } as any
    const unitAccessService = {
      resolveUserPrimaryActiveUnit: jest.fn().mockResolvedValue({
        role: 'CO_RESIDENT',
        isPmConnected: false,
      }),
      assertPmConnected: jest.fn(() => {
        throw new ForbiddenException('Connect your unit to a property manager to unlock this feature.')
      }),
    } as any

    const useCase = new DisburseEmergencyAdvanceUseCase(
      rentVaultRepo,
      { findActiveByVaultId: jest.fn() } as any,
      unitAccessService,
    )

    await expect(
      useCase.execute(2, 'v-1', {
        amount_kobo: 10_000_00,
        destination_bank_code: '058',
        destination_account_number: '0123456789',
        destination_account_name: 'Jane Doe',
      }),
    ).rejects.toThrow(ForbiddenException)
  })
})
