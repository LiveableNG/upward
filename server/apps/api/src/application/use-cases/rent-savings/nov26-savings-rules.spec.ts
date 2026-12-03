import { RentSavingsCalculatorEngine } from '../../../domains/rent-savings/rent-savings-calculator.engine'
import { BreakoutRentVaultUseCase } from './breakout-rent-vault.use-case'
import { PreviewBreakoutRentVaultUseCase } from './preview-breakout-rent-vault.use-case'
import { CreateRentVaultUseCase } from './create-rent-vault.use-case'
import { GetMyRentVaultUseCase } from './get-my-rent-vault.use-case'
import { AssetManagementProviderRegistry } from '../../../infrastructure/providers/asset-management/asset-management-provider.registry'
import { PlatformRatesService } from '../../../shared/infrastructure/common/platform-rates.service'

describe('Nov 26 Savings Rules — Hardened Breakeven Formula, Flexible Exit & DVA Classification', () => {
  describe('Formula-driven Rent Protec minimum upfront deposit d_min(T_active, s, c_target)', () => {
    it('returns 20% for 9-11m, 30% for 8m, 51.7% for 7m, and marks 6m ineligible at 16.55% ARM (6.55% spread)', () => {
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(300)).toBe(20)
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(270)).toBe(20)
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(240)).toBe(20)
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(210)).toBe(30)
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(180)).toBe(51.7)
      // Clamped at 60% max cap
      expect(RentSavingsCalculatorEngine.getRentProtecActivationThresholdPct(120)).toBe(60)
    })

    it('dynamically adjusts upfront floors under yield compression, unlocks 6m at higher spread, and blocks unviable regimes', () => {
      const asOf = new Date('2026-01-01T00:00:00Z')

      // 6 months (150d active) at 16.55% ARM -> raw ~82% > 60% ceiling -> ineligible
      const dueIn6Mo = new Date(asOf.getTime() + 180 * 24 * 60 * 60 * 1000)
      const res6MoNormal = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 300_000_000n,
        contractualDueDate: dueIn6Mo,
        initialDepositKobo: 30_000_000n,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        planPattern: 'INITIAL_DEPOSIT',
        asOfDate: asOf,
      })
      expect(res6MoNormal.activeCompoundingDays).toBe(150)
      expect(res6MoNormal.isRentProtecEligible).toBe(false)

      // 6 months at 19.0% ARM (9.0% spread) -> raw 32.5% <= 60% -> eligible!
      const res6MoHighArm = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 300_000_000n,
        contractualDueDate: dueIn6Mo,
        initialDepositKobo: 30_000_000n,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        planPattern: 'INITIAL_DEPOSIT',
        asOfDate: asOf,
        armGrossAnnualRatePct: 19.0,
      })
      expect(res6MoHighArm.isRentProtecEligible).toBe(true)
      expect(res6MoHighArm.minimumInitialDepositPct).toBe(32.5)

      // 7 months (180d active) -> 51.7% floor at 16.55% ARM
      const dueIn7Mo = new Date(asOf.getTime() + 210 * 24 * 60 * 60 * 1000)
      const res7Mo = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 300_000_000n,
        contractualDueDate: dueIn7Mo,
        initialDepositKobo: 30_000_000n,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        planPattern: 'INITIAL_DEPOSIT',
        asOfDate: asOf,
      })
      expect(res7Mo.isRentProtecEligible).toBe(true)
      expect(res7Mo.minimumInitialDepositPct).toBe(51.7)
      expect(res7Mo.minimumInitialDepositKobo).toBe(155_100_000n)

      // 8 months (210d active) -> 30% floor at 16.55% ARM
      const dueIn8Mo = new Date(asOf.getTime() + 240 * 24 * 60 * 60 * 1000)
      const res8Mo = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 300_000_000n,
        contractualDueDate: dueIn8Mo,
        initialDepositKobo: 30_000_000n,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        planPattern: 'INITIAL_DEPOSIT',
        asOfDate: asOf,
      })
      expect(res8Mo.isRentProtecEligible).toBe(true)
      expect(res8Mo.minimumInitialDepositPct).toBe(30)
      expect(res8Mo.minimumInitialDepositKobo).toBe(90_000_000n)

      // 9+ months (240d+ active) -> 20% floor at 16.55% ARM
      const dueIn9Mo = new Date(asOf.getTime() + 270 * 24 * 60 * 60 * 1000)
      const res9Mo = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 300_000_000n,
        contractualDueDate: dueIn9Mo,
        initialDepositKobo: 30_000_000n,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        planPattern: 'INITIAL_DEPOSIT',
        asOfDate: asOf,
      })
      expect(res9Mo.isRentProtecEligible).toBe(true)
      expect(res9Mo.minimumInitialDepositPct).toBe(20)
      expect(res9Mo.minimumInitialDepositKobo).toBe(60_000_000n)

      // Spread compression: ARM drops to 14.5% (4.5% spread) -> 10m lifts to 47.2%, 9m blocked
      const dueIn10Mo = new Date(asOf.getTime() + 300 * 24 * 60 * 60 * 1000)
      const res10MoCompressed = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 200_000_000n,
        contractualDueDate: dueIn10Mo,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        asOfDate: asOf,
        armGrossAnnualRatePct: 14.5,
      })
      expect(res10MoCompressed.isRentProtecEligible).toBe(true)
      expect(res10MoCompressed.minimumInitialDepositPct).toBe(47.2)

      const res9MoCompressed = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 200_000_000n,
        contractualDueDate: dueIn9Mo,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        asOfDate: asOf,
        armGrossAnnualRatePct: 14.5,
      })
      expect(res9MoCompressed.isRentProtecEligible).toBe(false)

      // Severe spread collapse: ARM 12.0% (2.0% < 2.5% min sustainable spread) -> blocked
      const res10MoCollapsed = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 200_000_000n,
        contractualDueDate: dueIn10Mo,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        asOfDate: asOf,
        armGrossAnnualRatePct: 12.0,
      })
      expect(res10MoCollapsed.isRentProtecEligible).toBe(false)
    })
  })

  describe('Flexible Save & Earn vs Locked Breakout', () => {
    const buildBreakoutDeps = (
      vaultOverrides: Record<string, any>,
      options?: { unrecoveredPremiumKobo?: bigint },
    ) => {
      const createdTxs: any[] = []
      const scoreUpdates: any[] = []
      const vault = {
        id: 42,
        uuid: 'vault-flex-42',
        userId: 7,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n, // NGN 1,000,000
        accruedYieldKobo: 5_000_000n, // NGN 50,000 accrued at 12% p.a.
        productOption: 'SAVE_AND_EARN',
        lockMode: 'FLEXIBLE',
        lockStatus: 'LOCKED',
        investmentProvider: 'ARM',
        createdAt: new Date(Date.now() - 150 * 24 * 60 * 60 * 1000),
        ...vaultOverrides,
      }

      const rentVaultRepo: any = {
        findByUuid: jest.fn().mockResolvedValue(vault),
        findActiveByUserId: jest.fn().mockResolvedValue({
          ...vault,
          cadence: 'MONTHLY',
          contractualDueDate: new Date(Date.now() + 240 * 24 * 60 * 60 * 1000),
          unlockDate: new Date(Date.now() + 210 * 24 * 60 * 60 * 1000),
          paydayDayOfMonth: 28,
        }),
        createTransaction: jest.fn().mockImplementation(async (tx) => {
          createdTxs.push(tx)
          return { id: 1, ...tx }
        }),
        update: jest.fn().mockResolvedValue(vault),
        findSavingsScoreByVaultId: jest.fn().mockResolvedValue({ totalScore: 50, historyLog: [] }),
        upsertSavingsScore: jest.fn().mockImplementation(async (...args) => {
          scoreUpdates.push(args)
        }),
      }
      const rentAdvanceRepo: any = {
        findActiveByVaultId: jest.fn().mockResolvedValue(null),
      }
      const prisma: any =
        options?.unrecoveredPremiumKobo !== undefined
          ? {
              upward_vault_treasury_summary: {
                findUnique: jest.fn().mockResolvedValue({
                  id: 1,
                  upfrontPremiumObligationKobo: 4_000_000n,
                  premiumRecoveredKobo:
                    options.unrecoveredPremiumKobo >= 4_000_000n
                      ? 0n
                      : 4_000_000n - options.unrecoveredPremiumKobo,
                  unrecoveredPremiumKobo: options.unrecoveredPremiumKobo,
                }),
              },
            }
          : undefined

      const useCase = new BreakoutRentVaultUseCase(
        rentVaultRepo,
        rentAdvanceRepo,
        undefined,
        prisma,
      )
      const previewUseCase = new PreviewBreakoutRentVaultUseCase(
        rentVaultRepo,
        rentAdvanceRepo,
        prisma,
      )
      const getMyVaultUseCase = new GetMyRentVaultUseCase(
        rentVaultRepo,
        rentAdvanceRepo,
        prisma,
      )
      return {
        useCase,
        previewUseCase,
        getMyVaultUseCase,
        createdTxs,
        scoreUpdates,
      }
    }

    it('returns 100% principal + 100% accrued yield with default 1% ARM fee (₦0 off-ARM) and zero score penalty for FLEXIBLE vaults', async () => {
      const { useCase, createdTxs, scoreUpdates } = buildBreakoutDeps({
        productOption: 'SAVE_AND_EARN',
        lockMode: 'FLEXIBLE',
      })

      const res = await useCase.execute(7, 'vault-flex-42')

      expect(res.data.lock_mode).toBe('FLEXIBLE')
      expect(res.data.admin_fee_rate_pct).toBe(1)
      expect(res.data.admin_fee_kobo).toBe(1_000_000)
      expect(res.data.forfeited_yield_kobo).toBe(0)
      expect(res.data.recalculated_base_yield_kobo).toBe(5_000_000)
      expect(res.data.net_payout_kobo).toBe(104_000_000)
      expect(createdTxs[0].type).toBe('BREAKOUT_PAYOUT')
      expect(scoreUpdates).toHaveLength(0)

      // Non-ARM Flexible withdrawal carries ₦0 fee
      const nonArm = buildBreakoutDeps({
        productOption: 'SAVE_AND_EARN',
        lockMode: 'FLEXIBLE',
        investmentProvider: null,
      })
      const nonArmRes = await nonArm.useCase.execute(7, 'vault-flex-42')
      expect(nonArmRes.data.admin_fee_kobo).toBe(0)
      expect(nonArmRes.data.net_payout_kobo).toBe(105_000_000)
    })

    it('allows Full Lock Save & Earn early withdrawal at 10.0% p.a. per-deposit replay with default 1% ARM fee and -30 score penalty', async () => {
      const now = new Date()
      const deposit1At = new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000)
      const deposit2At = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000)
      const { useCase, createdTxs, scoreUpdates } = buildBreakoutDeps({
        productOption: 'SAVE_AND_EARN',
        lockMode: 'LOCKED',
        currentPrincipalKobo: 100_000_000n,
        accruedYieldKobo: 5_000_000n,
      })

      // Attach per-deposit ledger to test exact per-deposit replay
      const rentVaultRepo = (useCase as any).rentVaultRepo
      rentVaultRepo.findTransactionsByVaultId = jest.fn().mockResolvedValue([
        {
          id: 1,
          type: 'DEPOSIT',
          principalDeltaKobo: 50_000_000n,
          createdAt: deposit1At,
        },
        {
          id: 2,
          type: 'DEPOSIT',
          principalDeltaKobo: 50_000_000n,
          createdAt: deposit2At,
        },
      ])

      const previewUseCase = new PreviewBreakoutRentVaultUseCase(
        rentVaultRepo,
        (useCase as any).rentAdvanceRepo,
      )
      const preview = await previewUseCase.execute(7, 'vault-flex-42')
      const res = await useCase.execute(7, 'vault-flex-42')

      // Exact per-deposit replay at 10% p.a. (500k for 100d + 500k for 10d)
      const daily10 = RentSavingsCalculatorEngine.getEffectiveDailyRate(0.1)
      const expectedYield = Math.round(
        50_000_000 * (Math.pow(1 + daily10, 100) - 1) +
          50_000_000 * (Math.pow(1 + daily10, 10) - 1),
      )
      // Must be strictly less than compounding all 1M for 100 days
      const naive100dYield = Math.round(100_000_000 * (Math.pow(1 + daily10, 100) - 1))

      expect(preview.data.tier).toBe('FULL_LOCK')
      expect(preview.data.recalculation_rate_pct).toBe(10)
      expect(preview.data.admin_fee_rate_pct).toBe(1)
      expect(preview.data.admin_fee_kobo).toBe(1_000_000)
      expect(preview.data.recalculated_base_yield_kobo).toBe(expectedYield)
      expect(preview.data.recalculated_base_yield_kobo).toBeLessThan(naive100dYield)
      expect(preview.data.net_payout_kobo).toBe(res.data.net_payout_kobo)

      expect(res.data.tier).toBe('FULL_LOCK')
      expect(res.data.admin_fee_kobo).toBe(1_000_000)
      expect(res.data.recalculated_base_yield_kobo).toBe(expectedYield)
      expect(res.data.net_payout_kobo).toBe(100_000_000 + expectedYield - 1_000_000)
      expect(createdTxs[0].type).toBe('BREAKOUT_PAYOUT')
      expect(scoreUpdates).toHaveLength(1)
    })

    it('disables Rent Protec early withdrawal until the upfront premium is fully recovered', async () => {
      const lockedDeps = buildBreakoutDeps(
        {
          productOption: 'RENT_PROTEC',
          lockMode: 'LOCKED',
        },
        { unrecoveredPremiumKobo: 14_000_000n },
      )

      const dashboardLocked = await lockedDeps.getMyVaultUseCase.execute(7)
      expect(dashboardLocked.data.is_early_withdrawal_locked).toBe(true)
      expect(dashboardLocked.data.unrecovered_premium_kobo).toBe(14_000_000)

      const previewLocked = await lockedDeps.previewUseCase.execute(7, 'vault-flex-42')
      expect(previewLocked.data.early_withdrawal_locked).toBe(true)
      expect(previewLocked.data.unrecovered_premium_kobo).toBe(14_000_000)

      await expect(lockedDeps.useCase.execute(7, 'vault-flex-42')).rejects.toThrow(
        'until your returns cover the rent protection premium',
      )

      const unlockedDeps = buildBreakoutDeps(
        {
          productOption: 'RENT_PROTEC',
          lockMode: 'LOCKED',
        },
        { unrecoveredPremiumKobo: 0n },
      )

      const dashboardUnlocked = await unlockedDeps.getMyVaultUseCase.execute(7)
      expect(dashboardUnlocked.data.is_early_withdrawal_locked).toBe(false)
      expect(dashboardUnlocked.data.unrecovered_premium_kobo).toBe(0)

      const previewUnlocked = await unlockedDeps.previewUseCase.execute(7, 'vault-flex-42')
      expect(previewUnlocked.data.early_withdrawal_locked).toBe(false)

      const resUnlocked = await unlockedDeps.useCase.execute(7, 'vault-flex-42')
      expect(resUnlocked.data.admin_fee_kobo).toBe(1_000_000)
      expect(unlockedDeps.createdTxs[0].type).toBe('LIQUIDATION_PENALTY')
    })

    it('applies Fair Exit (7.0% base yield + 1% admin fee + score penalty) for Rent Protec and respects dynamic PlatformRates override', async () => {
      const { useCase, createdTxs, scoreUpdates } = buildBreakoutDeps({
        productOption: 'RENT_PROTEC',
        lockMode: 'LOCKED',
      })

      const res = await useCase.execute(7, 'vault-flex-42')

      expect(res.data.lock_mode).toBe('LOCKED')
      expect(res.data.admin_fee_kobo).toBe(1_000_000) // 1% of 1M
      expect(res.data.forfeited_yield_kobo).toBe(5_000_000)
      expect(res.data.net_payout_kobo).toBeLessThan(105_000_000)
      expect(createdTxs[0].type).toBe('LIQUIDATION_PENALTY')
      expect(createdTxs[0].amountKobo).toBe(BigInt(res.data.net_payout_kobo))
      expect(scoreUpdates).toHaveLength(1)

      // Configured PlatformRates withdrawalFeeRatePct (e.g. 0.5%) dynamically overrides default 1%
      const dynamicPlatformRates: any = {
        getRates: jest.fn().mockResolvedValue({ withdrawalFeeRateDecimal: 0.005 }),
      }
      const dynamicPreviewUseCase = new PreviewBreakoutRentVaultUseCase(
        (useCase as any).rentVaultRepo,
        (useCase as any).rentAdvanceRepo,
        undefined,
        dynamicPlatformRates,
      )
      const dynamicPreview = await dynamicPreviewUseCase.execute(7, 'vault-flex-42')
      expect(dynamicPreview.data.admin_fee_rate_pct).toBe(0.5)
      expect(dynamicPreview.data.admin_fee_kobo).toBe(500_000)
    })

    it('rejects early breakout on a matured locked vault and caps recalculated yield at accrued yield', async () => {
      // 1. Matured Full Lock vault (10 days to due date) cannot accidentally forfeit yield via /breakout
      const { useCase: maturedUseCase } = buildBreakoutDeps({
        productOption: 'SAVE_AND_EARN',
        lockMode: 'LOCKED',
        contractualDueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      })
      await expect(maturedUseCase.execute(7, 'vault-flex-42')).rejects.toThrow(
        'already reached maturity',
      )

      // 2. If cron missed accrual days (accruedYieldKobo = 100_000n), early exit never pays MORE than accruedYieldKobo
      const { useCase: lowAccrualUseCase } = buildBreakoutDeps({
        productOption: 'SAVE_AND_EARN',
        lockMode: 'LOCKED',
        contractualDueDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        currentPrincipalKobo: 100_000_000n,
        accruedYieldKobo: 100_000n, // Only ₦1,000 accrued
      })
      const cappedRes = await lowAccrualUseCase.execute(7, 'vault-flex-42')
      expect(cappedRes.data.recalculated_base_yield_kobo).toBe(100_000)
      expect(cappedRes.data.admin_fee_kobo).toBe(1_000_000)
      expect(cappedRes.data.net_payout_kobo).toBe(99_100_000)
    })
  })

  describe('Deterministic Direct DVA Transfer Classification', () => {
    it('classifies initial deposit, partial monthly, completing monthly, and extra top-up cleanly', () => {
      // 1. First deposit on an upfront-deposit vault
      const initRes = RentSavingsCalculatorEngine.classifyDirectDeposit({
        currentPrincipalKobo: 0n,
        initialDepositKobo: 60_000_000n,
        plannedMonthlyDepositKobo: 26_000_000n,
        currentMonthAppliedKobo: 0n,
        depositAmountKobo: 60_000_000n,
      })
      expect(initRes.classification).toBe('INITIAL_DEPOSIT')
      expect(initRes.shouldRecalculateMonthlyTarget).toBe(false)

      // 2. First half of monthly installment (split payment)
      const partialRes = RentSavingsCalculatorEngine.classifyDirectDeposit({
        currentPrincipalKobo: 60_000_000n,
        initialDepositKobo: 60_000_000n,
        plannedMonthlyDepositKobo: 26_000_000n,
        currentMonthAppliedKobo: 0n,
        depositAmountKobo: 13_000_000n,
      })
      expect(partialRes.classification).toBe('PARTIAL_MONTHLY')
      expect(partialRes.shouldRecalculateMonthlyTarget).toBe(false)

      // 3. Second half completing the month — keeps monthly target fixed!
      const completeMonthRes = RentSavingsCalculatorEngine.classifyDirectDeposit({
        currentPrincipalKobo: 73_000_000n,
        initialDepositKobo: 60_000_000n,
        plannedMonthlyDepositKobo: 26_000_000n,
        currentMonthAppliedKobo: 13_000_000n,
        depositAmountKobo: 13_000_000n,
      })
      expect(completeMonthRes.classification).toBe('MONTHLY_CONTRIBUTION')
      expect(completeMonthRes.shouldRecalculateMonthlyTarget).toBe(false)

      // 4. Subsequent transfer in the same month after month is already fulfilled -> EXTRA_TOPUP!
      const extraRes = RentSavingsCalculatorEngine.classifyDirectDeposit({
        currentPrincipalKobo: 86_000_000n,
        initialDepositKobo: 60_000_000n,
        plannedMonthlyDepositKobo: 26_000_000n,
        currentMonthAppliedKobo: 26_000_000n,
        depositAmountKobo: 20_000_000n,
      })
      expect(extraRes.classification).toBe('EXTRA_TOPUP')
      expect(extraRes.shouldRecalculateMonthlyTarget).toBe(true)
    })

    it('recalculates a strictly lower (never higher) monthly target on Extra Top-Up', () => {
      const asOf = new Date('2026-01-01T00:00:00Z')
      const dueIn10Mo = new Date(asOf.getTime() + 300 * 24 * 60 * 60 * 1000)
      const currentPlanned = 26_000_000n // NGN 260k/mo

      const nextMonthly = RentSavingsCalculatorEngine.recalculateMonthlyTargetKobo({
        targetAmountKobo: 300_000_000n, // NGN 3M
        currentBalanceKobo: 120_000_000n, // NGN 1.2M saved after extra top-up
        contractualDueDate: dueIn10Mo,
        annualNetYieldRate: 0.16,
        currentPlannedMonthlyKobo: currentPlanned,
        asOfDate: asOf,
        currentMonthAlreadyFulfilled: true,
      })

      expect(nextMonthly).toBeGreaterThan(0n)
      expect(nextMonthly).toBeLessThan(currentPlanned)
    })
  })

  describe('Exact Calendar-Day Effective Compounding & Dynamic Daily Targets', () => {
    it('compounds canonical effective daily rate over 365 days to exact annual effective rate (16.00%, not 17.35%)', () => {
      const dailyRate = RentSavingsCalculatorEngine.getEffectiveDailyRate(0.16)
      const compoundedAnnual = Math.pow(1 + dailyRate, 365) - 1
      expect(compoundedAnnual).toBeCloseTo(0.16, 10)
    })

    it('produces different periodic deposits and projected yield for Nov 1 vs Nov 20 start dates on the same due date', () => {
      const dueDate = new Date('2027-10-31T00:00:00Z')
      const earlyStart = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 250_000_000n, // NGN 2,500,000
        contractualDueDate: dueDate,
        initialDepositKobo: 50_000_000n, // NGN 500,000
        cadence: 'MONTHLY',
        productOption: 'SAVE_AND_EARN',
        planPattern: 'INITIAL_DEPOSIT',
        paydayDayOfMonth: 28,
        asOfDate: new Date('2026-11-01T00:00:00Z'),
      })

      const lateStart = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 250_000_000n,
        contractualDueDate: dueDate,
        initialDepositKobo: 50_000_000n,
        cadence: 'MONTHLY',
        productOption: 'SAVE_AND_EARN',
        planPattern: 'INITIAL_DEPOSIT',
        paydayDayOfMonth: 28,
        asOfDate: new Date('2026-11-20T00:00:00Z'),
      })

      expect(earlyStart.activeCompoundingDays).toBeGreaterThan(lateStart.activeCompoundingDays)
      expect(earlyStart.projectedYieldKobo).toBeGreaterThan(lateStart.projectedYieldKobo)
      expect(earlyStart.periodicDepositKobo).toBeLessThan(lateStart.periodicDepositKobo)
    })

    it('increases dynamic daily target when a saver falls behind and flags BEHIND status', () => {
      const dueDate = new Date('2027-10-31T00:00:00Z')
      const baseline = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 250_000_000n,
        contractualDueDate: dueDate,
        initialDepositKobo: 50_000_000n,
        cadence: 'MONTHLY',
        productOption: 'SAVE_AND_EARN',
        planPattern: 'INITIAL_DEPOSIT',
        paydayDayOfMonth: 28,
        asOfDate: new Date('2026-11-01T00:00:00Z'),
      })

      // 3 months later with still only the initial deposit (missed 3 scheduled deposits + their compounding)
      const dynamic = RentSavingsCalculatorEngine.calculateDynamicDailyTarget({
        targetAmountKobo: 250_000_000n,
        currentBalanceKobo: 52_000_000n,
        contractualDueDate: dueDate,
        annualNetYieldRate: 0.16,
        plannedMonthlyKobo: baseline.periodicDepositKobo,
        paydayDayOfMonth: 28,
        asOfDate: new Date('2027-02-15T00:00:00Z'),
      })

      expect(dynamic.onTrackStatus).toBe('BEHIND')
      expect(dynamic.isTargetReachedEarly).toBe(false)
      expect(dynamic.suggestedDepositTodayKobo).toBeGreaterThan(baseline.periodicDepositKobo)
      expect(dynamic.catchUpTodayKobo).toBeGreaterThan(baseline.periodicDepositKobo)
    })

    it('flags TARGET_REACHED and isTargetReachedEarly when balance hits rent target before unlock while still projecting yield', () => {
      const dueDate = new Date('2027-10-31T00:00:00Z')
      const dynamic = RentSavingsCalculatorEngine.calculateDynamicDailyTarget({
        targetAmountKobo: 250_000_000n,
        currentBalanceKobo: 250_000_000n,
        contractualDueDate: dueDate,
        annualNetYieldRate: 0.16,
        plannedMonthlyKobo: 18_000_000n,
        paydayDayOfMonth: 28,
        asOfDate: new Date('2027-05-01T00:00:00Z'),
      })

      expect(dynamic.onTrackStatus).toBe('TARGET_REACHED')
      expect(dynamic.isTargetReachedEarly).toBe(true)
      expect(dynamic.suggestedDepositTodayKobo).toBe(0n)
      expect(dynamic.projectedRemainingYieldKobo).toBeGreaterThan(0n)
      expect(dynamic.projectedBalanceAtUnlockKobo).toBeGreaterThan(250_000_000n)
    })

    it('keeps Cycle 2 INITIAL_DEPOSIT saver with ₦12k cashback ON_TRACK and suggests remaining upfront deposit', () => {
      const asOf = new Date('2026-11-28T00:00:00Z')
      const dueDate = new Date('2027-12-23T00:00:00Z')
      const plan = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 250_000_000n, // NGN 2.5M
        contractualDueDate: dueDate,
        initialDepositKobo: 50_000_000n, // NGN 500k upfront
        cadence: 'MONTHLY',
        productOption: 'SAVE_AND_EARN',
        planPattern: 'INITIAL_DEPOSIT',
        paydayDayOfMonth: 28,
        asOfDate: asOf,
      })

      // Only ₦12k cashback rolled over so far (< ₦500k initial deposit)
      const dynamic = RentSavingsCalculatorEngine.calculateDynamicDailyTarget({
        targetAmountKobo: 250_000_000n,
        currentBalanceKobo: 1_200_000n,
        contractualDueDate: dueDate,
        annualNetYieldRate: 0.16,
        plannedMonthlyKobo: plan.periodicDepositKobo,
        planPattern: 'INITIAL_DEPOSIT',
        initialDepositKobo: 50_000_000n,
        paydayDayOfMonth: 28,
        asOfDate: asOf,
      })

      expect(dynamic.onTrackStatus).toBe('ON_TRACK')
      expect(dynamic.suggestedDepositTodayKobo).toBe(48_800_000n) // ₦500k - ₦12k = ₦488k
    })

    it('anchors monthly contribution window to preferred payday (5-day early-pay grace)', () => {
      // Payday = 28th. User pays on Nov 28. On Dec 1, Nov 28 must still be inside the active window!
      const dec1 = new Date('2026-12-01T10:00:00Z')
      const nov28 = new Date('2026-11-28T12:00:00Z')
      const { cycleStartUtc, cycleEndUtc } = RentSavingsCalculatorEngine.getCurrentCycleWindowUtc(
        dec1,
        28,
      )
      expect(nov28.getTime()).toBeGreaterThanOrEqual(cycleStartUtc.getTime())
      expect(nov28.getTime()).toBeLessThan(cycleEndUtc.getTime())

      // By Dec 24 (within 5 days of Dec 28), the new cycle window opens
      const dec24 = new Date('2026-12-24T10:00:00Z')
      const nextWin = RentSavingsCalculatorEngine.getCurrentCycleWindowUtc(dec24, 28)
      expect(nov28.getTime()).toBeLessThan(nextWin.cycleStartUtc.getTime())
    })

    it('does not truncate DAILY scheduled deposits at maxMonths * 31', () => {
      const startMs = Date.UTC(2026, 0, 1)
      const unlockMs = startMs + 350 * 24 * 60 * 60 * 1000
      const dates = RentSavingsCalculatorEngine.buildScheduledDepositDatesUtc({
        startMs,
        unlockMs,
        cadence: 'DAILY',
        maxMonths: 11,
      })
      expect(dates).toHaveLength(350)
    })

    it('resolves live ARM metrics in AssetManagementProviderRegistry (falling back when isLive=false) and enforces it in CreateRentVaultUseCase', async () => {
      const configService: any = { get: jest.fn().mockReturnValue('ARM') }
      const armProviderLive: any = {
        providerName: 'ARM',
        getYieldMetrics: jest.fn().mockResolvedValue({ annualNetYieldRate: 0.12, isLive: true }),
      }
      const armProviderMock: any = {
        providerName: 'MOCK',
        getYieldMetrics: jest.fn().mockResolvedValue({ annualNetYieldRate: 0.16, isLive: false }),
      }
      const registry = new AssetManagementProviderRegistry(
        configService,
        armProviderLive,
        armProviderMock,
      )
      await expect(registry.resolveArmGrossAnnualRatePct(16.0)).resolves.toBe(12)

      armProviderLive.getYieldMetrics.mockResolvedValueOnce({
        annualNetYieldRate: 0.16,
        isLive: false,
      })
      await expect(registry.resolveArmGrossAnnualRatePct(16.0)).resolves.toBe(16.55)

      const rentVaultRepo: any = { findActiveByUserId: jest.fn().mockResolvedValue(null) }
      const userRepo: any = {
        findById: jest.fn().mockResolvedValue({
          id: 5,
          isIdentityVerified: true,
          firstName: 'Ada',
          lastName: 'Test',
        }),
      }
      const prisma: any = {
        upward_user_property: { findFirst: jest.fn().mockResolvedValue(null) },
        upward_kyc_verification: { findFirst: jest.fn().mockResolvedValue(null) },
        upward_rent_vault: { findFirst: jest.fn().mockResolvedValue(null) },
      }
      const platformRates: any = {
        getRates: jest.fn().mockResolvedValue({
          savingsEnabled: true,
          savingsMode: 'LIVE',
          savingsAnnualRatePct: 16.0,
          flexibleSavingsAnnualRatePct: 12.0,
          rentProtecRatePct: 10.0,
          insurancePremiumPct: 2.0,
          rentProtecMinMonths: 6,
          maxSavingsMonths: 11,
        }),
      }
      const createUseCase = new CreateRentVaultUseCase(
        rentVaultRepo,
        userRepo,
        prisma,
        platformRates,
        undefined,
        undefined,
        registry,
      )
      const dueIn10Mo = new Date(Date.now() + 300 * 24 * 60 * 60 * 1000).toISOString()

      await expect(
        createUseCase.execute(5, {
          target_amount_kobo: 200_000_000,
          cadence: 'MONTHLY',
          preferred_funding_method: 'DVA',
          product_option: 'RENT_PROTEC',
          contractual_due_date: dueIn10Mo,
        }),
      ).rejects.toThrow('temporarily unavailable')
    })

    it('uses live ARM ARMMMF yield for Full Lock in PlatformRatesService and falls back to DB config offline', async () => {
      const prisma: any = {
        upward_platform_rate_config: {
          findUnique: jest.fn().mockResolvedValue({
            savingsEnabled: true,
            savingsMode: 'LIVE',
            savingsAnnualRatePct: 16.0,
            flexibleSavingsAnnualRatePct: 12.0,
            rentProtecRatePct: 10.0,
            insurancePremiumPct: 2.0,
            rentProtecMinMonths: 6,
            maxSavingsMonths: 11,
            updatedAt: new Date('2026-12-01T00:00:00Z'),
          }),
        },
      }
      const configService: any = { get: jest.fn().mockReturnValue('ARM') }
      const armProviderLive: any = {
        providerName: 'ARM',
        getYieldMetrics: jest.fn().mockResolvedValue({
          annualNetYieldRate: 0.1745,
          dailyYieldRate: Math.pow(1.1745, 1 / 365) - 1,
          isLive: true,
        }),
      }
      const mockProvider: any = {
        providerName: 'MOCK',
        getYieldMetrics: jest.fn().mockResolvedValue({ annualNetYieldRate: 0.16, isLive: false }),
      }
      const registry = new AssetManagementProviderRegistry(
        configService,
        armProviderLive,
        mockProvider,
      )
      const service = new PlatformRatesService(prisma, registry)

      const liveRates = await service.getRates()
      expect(liveRates.savingsAnnualRatePct).toBe(17.45)
      expect(liveRates.savingsRateSource).toBe('ARM_LIVE')
      expect(liveRates.flexibleSavingsAnnualRatePct).toBe(12.0)
      expect(liveRates.rentProtecRatePct).toBe(10.0)
      expect(liveRates.withdrawalFeeRatePct).toBe(1.0)
      expect(liveRates.withdrawalFeeRateDecimal).toBe(0.01)

      // When ARM reports isLive=false (e.g. offline/fallback), fall back cleanly to DB config (16.0%)
      armProviderLive.getYieldMetrics.mockResolvedValueOnce({
        annualNetYieldRate: 0.16,
        isLive: false,
      })
      const fallbackRates = await service.getRates()
      expect(fallbackRates.savingsAnnualRatePct).toBe(16.0)
      expect(fallbackRates.savingsRateSource).toBe('CONFIG')
    })
  })
})
