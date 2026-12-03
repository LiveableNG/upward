import { RentSavingsCalculatorEngine } from '../../../src/domains/rent-savings/rent-savings-calculator.engine'

describe('RentSavingsCalculatorEngine', () => {
  const baseDate = new Date('2026-01-01T00:00:00Z')

  describe('Work-Backwards Runway Calculations', () => {
    it('M-03: should calculate 11-month runway (335 calendar days) with T-30 release for ₦2.4M target', () => {
      const dueDate = new Date('2027-01-01T00:00:00Z') // 365 days
      const targetAmountKobo = 240_000_000n // ₦2,400,000

      // Monthly option (max 10 payments with N-1 cutoff >= 1 month before T-30 unlock)
      const monthlyRes = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        asOfDate: baseDate,
      })

      expect(monthlyRes.daysRemaining).toBe(335)
      expect(monthlyRes.numberOfPayments).toBe(10)
      // Expect periodic deposit to cover 10 N-1 monthly payments (~₦220k - ₦235k)
      expect(Number(monthlyRes.periodicDepositKobo)).toBeGreaterThan(21_500_000)
      expect(Number(monthlyRes.periodicDepositKobo)).toBeLessThan(24_000_000)

      // Weekly option (11 * 4 = 44 payments)
      const weeklyRes = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'WEEKLY',
        asOfDate: baseDate,
      })
      expect(weeklyRes.numberOfPayments).toBe(44)
      expect(Number(weeklyRes.periodicDepositKobo)).toBeGreaterThan(4_500_000)
      expect(Number(weeklyRes.periodicDepositKobo)).toBeLessThan(5_500_000)

      // Daily option (335 exact calendar days)
      const dailyRes = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'DAILY',
        asOfDate: baseDate,
      })
      expect(dailyRes.numberOfPayments).toBe(335)
      expect(Number(dailyRes.periodicDepositKobo)).toBeGreaterThan(600_000)
      expect(Number(dailyRes.periodicDepositKobo)).toBeLessThan(750_000)
    })

    it('M-04: should calculate 5-month runway (150 days) with T-30 release for ₦2.4M target', () => {
      const dueDate = new Date('2026-06-30T00:00:00Z') // 180 days
      const targetAmountKobo = 240_000_000n

      const res = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        asOfDate: baseDate,
      })

      expect(res.daysRemaining).toBe(150)
      expect(res.numberOfPayments).toBe(4)
      // N-1 cuts off May 28 (3d before May 31 unlock); 4 monthly deposits around ₦560k - ₦600k
      expect(Number(res.periodicDepositKobo)).toBeGreaterThan(55_000_000)
      expect(Number(res.periodicDepositKobo)).toBeLessThan(61_000_000)
    })

    it('M-05: should calculate 57-day runway with T-30 release for ₦1.2M target', () => {
      const dueDate = new Date('2026-03-29T00:00:00Z') // 87 days
      const targetAmountKobo = 120_000_000n

      const res = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        asOfDate: baseDate,
      })

      expect(res.daysRemaining).toBe(57)
      expect(res.numberOfPayments).toBe(1)
      expect(Number(res.periodicDepositKobo)).toBeGreaterThan(100_000_000)
    })

    it('M-06: should calculate 15-day runway with T-30 release for ₦1.2M target', () => {
      const dueDate = new Date('2026-02-15T00:00:00Z') // 45 days
      const targetAmountKobo = 120_000_000n

      const res = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        asOfDate: baseDate,
      })

      expect(res.daysRemaining).toBe(15)
      expect(res.numberOfPayments).toBe(1)
      expect(Number(res.periodicDepositKobo)).toBeGreaterThan(100_000_000)
    })

    it('M-06b: should enforce Rent Protec eligibility (>= 6 months advance notice) and rate differentiation', () => {
      const targetAmountKobo = 240_000_000n // ₦2.4M

      // Eligible: 7 months (210 days) runway
      const eligibleDueDate = new Date('2026-07-30T00:00:00Z')
      const eligibleRes = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: eligibleDueDate,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        asOfDate: baseDate,
      })
      expect(eligibleRes.isRentProtecEligible).toBe(true)
      expect(eligibleRes.rentProtecIneligibilityReason).toBeUndefined()
      expect(eligibleRes.daysRemaining).toBe(180) // 210 - 30
      expect(eligibleRes.numberOfPayments).toBe(5) // N-1 ends 1 month before Jun 30 unlock

      // Ineligible: 4 months (120 days) runway (< 6 months)
      const ineligibleDueDate = new Date('2026-05-01T00:00:00Z')
      const ineligibleRes = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: ineligibleDueDate,
        cadence: 'MONTHLY',
        productOption: 'RENT_PROTEC',
        asOfDate: baseDate,
      })
      expect(ineligibleRes.isRentProtecEligible).toBe(false)
      expect(ineligibleRes.rentProtecIneligibilityReason).toMatch(/requires at least 6 months/)
    })

    it('M-07: should trigger affordability alert when monthly deposit exceeds 50% income', () => {
      const dueDate = new Date('2026-06-30T00:00:00Z') // 180 days
      const targetAmountKobo = 240_000_000n // ~₦382,200/mo

      // Declared income ₦500,000 (deposit is ~76% of income)
      const res = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        monthlyIncomeKobo: 50_000_000n, // ₦500,000
        asOfDate: baseDate,
      })

      expect(res.affordability.isOverThreshold).toBe(true)
      expect(res.affordability.rentToIncomeRatio).toBeGreaterThan(0.5)
      expect(res.affordability.advisoryMessage).toBeDefined()
    })

    it('should NOT trigger affordability alert when monthly deposit is within 50% income', () => {
      const dueDate = new Date('2026-06-30T00:00:00Z')
      const targetAmountKobo = 240_000_000n

      // Declared income ₦1,500,000 (4 N-1 monthly payments of ~₦575k is ~38% of income)
      const res = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo,
        contractualDueDate: dueDate,
        cadence: 'MONTHLY',
        monthlyIncomeKobo: 150_000_000n, // ₦1,500,000
        asOfDate: baseDate,
      })

      expect(res.affordability.isOverThreshold).toBe(false)
      expect(res.affordability.rentToIncomeRatio).toBeLessThanOrEqual(0.5)
    })

    it('enforces N-1 cutoff (Oct 31 rent finishes Aug 28) and custom shorter targetSavingMonths compounding to unlock', () => {
      const startNov1 = new Date('2026-11-01T00:00:00Z')
      const dueOct31 = new Date('2027-10-31T00:00:00Z') // Unlock = Oct 1, 2027

      const fullPlan = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 400_000_000n,
        contractualDueDate: dueOct31,
        initialDepositKobo: 120_000_000n,
        cadence: 'MONTHLY',
        asOfDate: startNov1,
        paydayDayOfMonth: 28,
      })
      // Nov 28 .. Aug 28 (10 paydays); Sep 28 is strictly excluded (< 1 month before Oct 1 unlock)
      expect(fullPlan.maxAvailableMonths).toBe(10)
      expect(fullPlan.numberOfPayments).toBe(10)
      expect(fullPlan.lastScheduledDepositDate).toBe('2027-08-28')

      // User chooses a custom 5-month active saving window inside the same 10-month rent runway
      const shortPlan = RentSavingsCalculatorEngine.simulate({
        targetAmountKobo: 400_000_000n,
        contractualDueDate: dueOct31,
        initialDepositKobo: 120_000_000n,
        cadence: 'MONTHLY',
        asOfDate: startNov1,
        paydayDayOfMonth: 28,
        targetSavingMonths: 5,
      })
      expect(shortPlan.maxAvailableMonths).toBe(10)
      expect(shortPlan.selectedSavingMonths).toBe(5)
      expect(shortPlan.numberOfPayments).toBe(5)
      expect(shortPlan.lastScheduledDepositDate).toBe('2027-03-28')
      expect(shortPlan.periodicDepositKobo > fullPlan.periodicDepositKobo).toBe(true)

      // Once Month 6 arrives after the 5th payday, remaining scheduled deposits = 0 while balance keeps earning yield
      const afterCompletion = RentSavingsCalculatorEngine.resolveRemainingScheduledDatesUtc({
        startMs: Date.UTC(2027, 3, 5), // Apr 5, 2027
        unlockMs: Date.UTC(2027, 9, 1), // Oct 1, 2027
        paydayDayOfMonth: 28,
        targetSavingMonths: 5,
        vaultCreatedAt: startNov1,
      })
      expect(afterCompletion).toHaveLength(0)
    })
  })

  describe('M-08: Daily Compounding Yield', () => {
    it('should calculate daily interest accurately at 16.0% effective p.a.', () => {
      const balanceKobo = 100_000_000n // ₦1,000,000
      const dailyInterest = RentSavingsCalculatorEngine.calculateDailyYield(balanceKobo)
      // Effective daily rate: (1 + 0.16)^(1/365) - 1 ≈ 0.000406713 => ₦406.71 (40,671 kobo)
      expect(Number(dailyInterest)).toBe(40_671)
    })
  })

  describe('Emergency Advance Line (40% Borrowing)', () => {
    it('M-09: should strictly cap maximum advance to 40% of balance', () => {
      const balanceKobo = 100_000_000n // ₦1,000,000
      const maxBorrowable = RentSavingsCalculatorEngine.calculateMaxAdvanceBorrowable(balanceKobo)
      expect(maxBorrowable).toBe(40_000_000n) // ₦400,000
    })

    it('M-10: should calculate 3.5% facility fee and total repayable', () => {
      const currentBalanceKobo = 100_000_000n
      const requestedKobo = 40_000_000n // ₦400,000
      const terms = RentSavingsCalculatorEngine.calculateAdvanceTerms(
        requestedKobo,
        currentBalanceKobo,
      )

      expect(terms.borrowedAmountKobo).toBe(40_000_000n)
      expect(terms.facilityFeeKobo).toBe(1_400_000n) // 3.5% of ₦400,000 = ₦14,000
      expect(terms.totalRepayableKobo).toBe(41_400_000n) // ₦414,000
    })

    it('should reject advance request exceeding 40%', () => {
      const currentBalanceKobo = 100_000_000n
      const requestedKobo = 50_000_000n // 50%
      expect(() => {
        RentSavingsCalculatorEngine.calculateAdvanceTerms(requestedKobo, currentBalanceKobo)
      }).toThrow(/exceeds maximum 40% borrowing limit/)
    })

    it('M-11: should calculate 0.1%/day late penalty when overdue', () => {
      const unpaidKobo = 40_000_000n
      const penalty10Days = RentSavingsCalculatorEngine.calculateAdvanceLatePenalty(unpaidKobo, 10)
      // 0.1% * 10 = 1% of ₦400,000 = ₦4,000 (400,000 kobo)
      expect(penalty10Days).toBe(400_000n)
    })
  })

  describe('M-13: Fair Exit Breakout Recalculation', () => {
    it('should recalculate interest to base 7.0% p.a. and deduct default 1% admin fee', () => {
      const principalKobo = 100_000_000n // ₦1,000,000
      const daysHeld = 90 // 3 months

      const breakout = RentSavingsCalculatorEngine.calculateFairBreakout(principalKobo, daysHeld)

      expect(breakout.principalKobo).toBe(100_000_000n)
      // 7.0% p.a. for 90 days: ~₦1,000,000 * (0.07 / 365 * 90) = ~₦17,260 (1,726,000 kobo)
      expect(Number(breakout.recalculatedYieldKobo)).toBeGreaterThan(1_600_000)
      expect(Number(breakout.recalculatedYieldKobo)).toBeLessThan(1_900_000)

      // 1% admin fee on ₦1,000,000: ₦10,000 (1,000,000 kobo)
      expect(breakout.adminFeeKobo).toBe(1_000_000n)

      // Net payout should be principal + yield - fee
      const expectedNet = principalKobo + breakout.recalculatedYieldKobo - breakout.adminFeeKobo
      expect(breakout.netPayoutKobo).toBe(expectedNet)
    })
  })

  describe('M-14: Gamified Rent Cashback', () => {
    it('should apply 0.65% base cashback for Everyday saver and 1.2x early bird bonus', () => {
      const targetKobo = 100_000_000n // ₦1,000,000
      // 25 days before due date (within first 10 days of T-30)
      const res = RentSavingsCalculatorEngine.calculateCashback(targetKobo, 25)

      expect(res.earlyBirdApplied).toBe(true)
      // 0.65% * 1.2 = 0.78% of ₦1,000,000 = ₦7,800 (780,000 kobo)
      expect(res.cashbackKobo).toBe(780_000n)
    })

    it('should apply standard rate without early bird bonus when settled past first 10 days', () => {
      const targetKobo = 100_000_000n
      // 5 days before due date (outside early bird 20-30 day window)
      const res = RentSavingsCalculatorEngine.calculateCashback(targetKobo, 5)

      expect(res.earlyBirdApplied).toBe(false)
      // 0.65% of ₦1,000,000 = ₦6,500 (650,000 kobo)
      expect(res.cashbackKobo).toBe(650_000n)
    })
  })
})
