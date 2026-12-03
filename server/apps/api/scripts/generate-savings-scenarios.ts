import * as path from 'path'
import ExcelJS from 'exceljs'

interface DepositEvent {
  day: number
  amountNgn: number
}

type AxaTimingMode = 'UPFRONT_ON_ACTIVATION' | 'T_MINUS_6_MONTHS'

interface DailyRow {
  day: number
  month: number
  depositNgn: number
  coverageActive: boolean
  customerPrincipalNgn: number
  customerDailyYieldNgn: number
  customerCumulativeYieldNgn: number
  customerTotalBalanceNgn: number
  grossArmDailyYieldNgn: number
  grossArmCumulativeYieldNgn: number
  dailySpreadNgn: number
  cumulativeSpreadNgn: number
  premiumRecoveredTodayNgn: number
  unrecoveredPremiumNgn: number
  netPlatformMarginNgn: number
}

interface ScenarioConfig {
  name: string
  sheetName: string
  productOption: 'SAVE_AND_EARN' | 'RENT_PROTEC'
  lockMode?: 'LOCKED' | 'FLEXIBLE'
  targetRentNgn: number
  daysToDueDate: number
  customerAnnualRatePct: number
  grossArmAnnualRatePct: number
  upfrontPremiumPct: number
  axaTiming?: AxaTimingMode
  deposits: DepositEvent[]
  earlyExitDay?: number
}

function getEffectiveDailyRate(annualRateDecimal: number): number {
  return Math.pow(1 + Math.max(0, annualRateDecimal), 1 / 365) - 1
}

function getActiveCompoundingDays(daysToDueDate: number): number {
  return Math.max(1, Math.round(daysToDueDate) - 30)
}

/**
 * Hardened algebraic breakeven deposit ratio over ACTUAL active compounding days (T_active = daysToDueDate - 30):
 *   d_min(T_active) = clamp((2 * c_target) / (s * (T_active / 365)) - 1, 0.20, 0.60)
 *   Ineligible when s < 2.5% OR activeDays < 150 OR raw > 60% cap.
 *
 * At s = 6.55% spread and c_target = 2.45%:
 *   9-11 months (>= 240 active days) -> 20%
 *   8 months    (210 active days)    -> 30%
 *   7 months    (180 active days)    -> 52%
 *   6 months    (150 active days)    -> Blocked (raw 82% > 60% cap)
 */
function getActivationThresholdPct(
  activeCompoundingDays: number,
  spreadRateDecimal = 0.0655,
  targetCostDecimal = 0.0245,
): number {
  const safeDays = Math.max(1, activeCompoundingDays)
  if (spreadRateDecimal <= 0) return 100
  const rawRatio = (2 * targetCostDecimal) / (spreadRateDecimal * (safeDays / 365)) - 1
  const clamped = Math.min(0.6, Math.max(0.2, rawRatio))
  return Math.round(clamped * 100)
}

function isRentProtecEligible(
  activeCompoundingDays: number,
  spreadRateDecimal = 0.0655,
  targetCostDecimal = 0.0245,
): boolean {
  if (spreadRateDecimal < 0.025 || activeCompoundingDays < 150) return false
  const rawRatio = (2 * targetCostDecimal) / (spreadRateDecimal * (activeCompoundingDays / 365)) - 1
  return rawRatio <= 0.6
}

/**
 * Solves exact equal monthly deposit so upfront + periodic monthly deposits + exact daily compounding
 * hit `targetRentNgn` on `activeCompoundingDays`.
 */
function solveMonthlyDepositNgn(
  targetRentNgn: number,
  upfrontNgn: number,
  activeCompoundingDays: number,
  annualRateDecimal: number,
): { monthlyNgn: number; numMonthlyDeposits: number; deposits: DepositEvent[] } {
  const dailyRate = getEffectiveDailyRate(annualRateDecimal)
  const numMonthlyDeposits = Math.max(1, Math.min(11, Math.floor(activeCompoundingDays / 30)))
  const fvUpfront = upfrontNgn * Math.pow(1 + dailyRate, activeCompoundingDays)
  const gap = Math.max(0, targetRentNgn - fvUpfront)

  const depositDays: number[] = []
  for (let i = 1; i <= numMonthlyDeposits; i++) {
    const day = Math.min(activeCompoundingDays, i * 30)
    depositDays.push(day)
  }

  let annuityFactor = 0
  for (const d of depositDays) {
    const daysLeft = Math.max(0, activeCompoundingDays - d)
    annuityFactor += Math.pow(1 + dailyRate, daysLeft)
  }

  const monthlyNgn = annuityFactor > 0 ? Math.ceil(gap / annuityFactor) : 0
  const deposits: DepositEvent[] = []
  if (upfrontNgn > 0) deposits.push({ day: 1, amountNgn: upfrontNgn })
  for (const d of depositDays) {
    if (monthlyNgn > 0) deposits.push({ day: d, amountNgn: monthlyNgn })
  }

  return { monthlyNgn, numMonthlyDeposits, deposits }
}

function simulateScenario(cfg: ScenarioConfig) {
  const activeCompoundingDays = getActiveCompoundingDays(cfg.daysToDueDate)
  const depositsByDay = new Map<number, number>()
  for (const d of cfg.deposits) {
    depositsByDay.set(d.day, (depositsByDay.get(d.day) || 0) + d.amountNgn)
  }

  const spreadRateDecimal =
    (cfg.grossArmAnnualRatePct - cfg.customerAnnualRatePct) / 100
  const eligible =
    cfg.productOption === 'RENT_PROTEC'
      ? isRentProtecEligible(activeCompoundingDays, spreadRateDecimal)
      : true
  const activationPct =
    cfg.productOption === 'RENT_PROTEC'
      ? getActivationThresholdPct(activeCompoundingDays, spreadRateDecimal)
      : 0
  const activationThresholdNgn = (cfg.targetRentNgn * activationPct) / 100
  const fullPremiumNgn =
    cfg.productOption === 'RENT_PROTEC' && eligible
      ? Number(((cfg.targetRentNgn * cfg.upfrontPremiumPct) / 100).toFixed(2))
      : 0

  const custDailyRate = getEffectiveDailyRate(cfg.customerAnnualRatePct / 100)
  const armDailyRate = getEffectiveDailyRate(cfg.grossArmAnnualRatePct / 100)

  let principal = 0
  let custYield = 0
  let grossArmYield = 0
  let cumSpread = 0
  let coverageActivated = false
  let activationDay: number | null = null
  let upfrontPremiumBooked = 0
  let unrecoveredPremium = 0
  let netMargin = 0
  let breakevenDay: number | null = cfg.productOption === 'SAVE_AND_EARN' ? 0 : null

  const rows: DailyRow[] = []
  const effectiveDays = cfg.earlyExitDay
    ? Math.min(cfg.earlyExitDay, activeCompoundingDays)
    : activeCompoundingDays

  const realizedDeposits: DepositEvent[] = []

  for (let day = 1; day <= effectiveDays; day++) {
    const dep = depositsByDay.get(day) || 0
    if (dep > 0) {
      principal += dep
      realizedDeposits.push({ day, amountNgn: dep })
    }

    // Activation guardrail: only bind coverage & book 2% insurer premium once funded >= d_min(T_active)
    if (
      cfg.productOption === 'RENT_PROTEC' &&
      eligible &&
      !coverageActivated &&
      principal >= activationThresholdNgn
    ) {
      coverageActivated = true
      activationDay = day
      upfrontPremiumBooked = fullPremiumNgn
      const offsetFromPriorSpread = Math.min(upfrontPremiumBooked, Math.max(0, netMargin))
      netMargin -= offsetFromPriorSpread
      unrecoveredPremium = upfrontPremiumBooked - offsetFromPriorSpread
    }

    const balanceBeforeYield = principal + custYield
    const dailyCustYield = balanceBeforeYield > 0 ? balanceBeforeYield * custDailyRate : 0
    const dailyArmYield = balanceBeforeYield > 0 ? balanceBeforeYield * armDailyRate : 0
    // True signed spread (never clamped upward)
    const dailySpread = dailyArmYield - dailyCustYield

    custYield += dailyCustYield
    grossArmYield += dailyArmYield
    cumSpread += dailySpread

    const positiveSpread = Math.max(0, dailySpread)
    const recoveredToday =
      unrecoveredPremium > 0 && positiveSpread > 0
        ? Math.min(unrecoveredPremium, positiveSpread)
        : 0
    unrecoveredPremium = Math.max(0, unrecoveredPremium - recoveredToday)
    const marginToday = dailySpread - recoveredToday
    netMargin += marginToday

    if (coverageActivated && breakevenDay === null && unrecoveredPremium <= 0.01) {
      breakevenDay = day
    }

    rows.push({
      day,
      month: Math.ceil(day / 30),
      depositNgn: dep,
      coverageActive: coverageActivated,
      customerPrincipalNgn: principal,
      customerDailyYieldNgn: dailyCustYield,
      customerCumulativeYieldNgn: custYield,
      customerTotalBalanceNgn: principal + custYield,
      grossArmDailyYieldNgn: dailyArmYield,
      grossArmCumulativeYieldNgn: grossArmYield,
      dailySpreadNgn: dailySpread,
      cumulativeSpreadNgn: cumSpread,
      premiumRecoveredTodayNgn: recoveredToday,
      unrecoveredPremiumNgn: unrecoveredPremium,
      netPlatformMarginNgn: netMargin,
    })
  }

  // Foregone ARM yield on Upward's own working capital used to pay AXA
  const axaTiming: AxaTimingMode = cfg.axaTiming ?? 'UPFRONT_ON_ACTIVATION'
  let axaCashOutDay = activationDay ?? 1
  if (axaTiming === 'T_MINUS_6_MONTHS') {
    // Pay AXA at T-180 days before rent due date (= activeDays - 150, minimum activationDay)
    const tMinus6Day = Math.max(1, cfg.daysToDueDate - 180)
    axaCashOutDay = Math.max(activationDay ?? 1, Math.min(effectiveDays, tMinus6Day))
  }
  const axaWorkingCapitalDays =
    coverageActivated && upfrontPremiumBooked > 0
      ? Math.max(0, effectiveDays - axaCashOutDay)
      : 0
  const axaOpportunityCostNgn =
    coverageActivated && upfrontPremiumBooked > 0
      ? upfrontPremiumBooked * (Math.pow(1 + armDailyRate, axaWorkingCapitalDays) - 1)
      : 0

  let settlementRecoveryNgn = 0
  let exitAdminFeeNgn = 0
  let forfeitedSpreadNgn = 0
  let finalPayoutNgn = principal + custYield

  if (cfg.earlyExitDay) {
    const isFlexible = cfg.productOption === 'SAVE_AND_EARN' && cfg.lockMode === 'FLEXIBLE'
    const isFullLock = cfg.productOption === 'SAVE_AND_EARN' && !isFlexible
    if (isFlexible) {
      finalPayoutNgn = principal + custYield
    } else {
      // Exact per-deposit transaction replay (Track 3 rule):
      // Full Lock = 10.0% p.a. + 0% fee | Rent Protec = 7.0% p.a. + 1.5% fee
      const recalcAnnualRate = isFullLock ? 0.1 : 0.07
      const recalcDailyRate = getEffectiveDailyRate(recalcAnnualRate)
      let replayedYield = 0
      for (const dep of realizedDeposits) {
        const heldDays = Math.max(0, effectiveDays - dep.day)
        replayedYield += dep.amountNgn * (Math.pow(1 + recalcDailyRate, heldDays) - 1)
      }
      const cappedRecalcYield = Math.min(custYield, replayedYield)
      forfeitedSpreadNgn = Math.max(0, custYield - cappedRecalcYield)
      exitAdminFeeNgn = isFullLock ? 0 : principal * 0.015
      const basePayout = Math.max(0, principal + cappedRecalcYield - exitAdminFeeNgn)
      settlementRecoveryNgn =
        cfg.productOption === 'RENT_PROTEC' ? Math.min(basePayout, unrecoveredPremium) : 0
      unrecoveredPremium = Math.max(0, unrecoveredPremium - settlementRecoveryNgn)
      finalPayoutNgn = Math.max(0, basePayout - settlementRecoveryNgn)
      netMargin += forfeitedSpreadNgn + exitAdminFeeNgn
    }
  } else if (cfg.productOption === 'RENT_PROTEC' && unrecoveredPremium > 0) {
    // Under-funded maturity guardrail: recover any remaining unrecovered premium at settlement
    settlementRecoveryNgn = Math.min(finalPayoutNgn, unrecoveredPremium)
    unrecoveredPremium = Math.max(0, unrecoveredPremium - settlementRecoveryNgn)
    finalPayoutNgn = Math.max(0, finalPayoutNgn - settlementRecoveryNgn)
  }

  return {
    config: cfg,
    activeCompoundingDays,
    activationPct,
    coverageActivated,
    activationDay,
    upfrontPremiumBooked,
    finalPrincipalNgn: principal,
    finalCustomerYieldNgn: custYield,
    finalCustomerBalanceNgn: principal + custYield,
    finalGrossArmYieldNgn: grossArmYield,
    finalSpreadNgn: cumSpread,
    forfeitedSpreadNgn,
    exitAdminFeeNgn,
    settlementRecoveryNgn,
    finalUnrecoveredPremiumNgn: unrecoveredPremium,
    finalNetMarginNgn: netMargin,
    axaCashOutDay,
    axaWorkingCapitalDays,
    axaOpportunityCostNgn,
    netMarginAfterAxaCarryNgn: netMargin - axaOpportunityCostNgn,
    breakevenDay,
    finalPayoutNgn,
    rows,
  }
}

async function main() {
  const targetRent = 2_000_000 // NGN 2,000,000 annual rent
  const grossArmPct = 16.55

  // Build exact formula-solved deposit schedules for key horizons
  const planSaveAndEarn11m = solveMonthlyDepositNgn(targetRent, 0, getActiveCompoundingDays(360), 0.16)
  const planRp10m = solveMonthlyDepositNgn(
    targetRent,
    targetRent * (getActivationThresholdPct(getActiveCompoundingDays(300)) / 100),
    getActiveCompoundingDays(300),
    0.1,
  )
  const planRp8m = solveMonthlyDepositNgn(
    targetRent,
    targetRent * (getActivationThresholdPct(getActiveCompoundingDays(240)) / 100),
    getActiveCompoundingDays(240),
    0.1,
  )
  const planRp7m = solveMonthlyDepositNgn(
    targetRent,
    targetRent * (getActivationThresholdPct(getActiveCompoundingDays(210)) / 100),
    getActiveCompoundingDays(210),
    0.1,
  )

  const scenarios: ScenarioConfig[] = [
    {
      name: '1. Save & Earn Full Lock (16% vs 16.55% ARM, 12m Due / 330d Active)',
      sheetName: 'S1_SaveEarn_FullLock',
      productOption: 'SAVE_AND_EARN',
      lockMode: 'LOCKED',
      targetRentNgn: targetRent,
      daysToDueDate: 360,
      customerAnnualRatePct: 16.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 0,
      deposits: planSaveAndEarn11m.deposits,
    },
    {
      name: '2. Save & Earn Full Lock Early Exit @ Day 150 (10% Replay, ₦0 Fee)',
      sheetName: 'S2_FullLock_Exit150',
      productOption: 'SAVE_AND_EARN',
      lockMode: 'LOCKED',
      targetRentNgn: targetRent,
      daysToDueDate: 360,
      customerAnnualRatePct: 16.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 0,
      deposits: planSaveAndEarn11m.deposits,
      earlyExitDay: 150,
    },
    {
      name: '3. Rent Protec 10m Due / 270d Active (20% Day 1, Full Plan)',
      sheetName: 'S3_RP_10Mo_20pct',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 300,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: planRp10m.deposits,
    },
    {
      name: '4. Rent Protec 7m Due / 180d Active (52% Day 1, Full Plan)',
      sheetName: 'S4_RP_7Mo_52pct',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 210,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: planRp7m.deposits,
    },
    {
      name: '5. Rent Protec 8m Due / 210d Active (30% Day 1, Full Plan)',
      sheetName: 'S5_RP_8Mo_30pct',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 240,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: planRp8m.deposits,
    },
    {
      name: '6. Rent Protec Early Exit @ Day 90 (7% Replay + 1.5% Fee + Offset)',
      sheetName: 'S6_RP_Exit_Day90',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 300,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: planRp10m.deposits,
      earlyExitDay: 90,
    },
    {
      name: '7. Rent Protec Early Exit @ Day 180 (7% Replay + 1.5% Fee)',
      sheetName: 'S7_RP_Exit_Day180',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 300,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: planRp10m.deposits,
      earlyExitDay: 180,
    },
    {
      name: '8. Rent Protec Under-Funded (20% Day 1 Only, Stops Saving)',
      sheetName: 'S8_RP_UnderFunded',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 300,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: [{ day: 1, amountNgn: 400_000 }],
    },
    {
      name: '9. Rent Protec Ghost (<20% Funded — Unbound Guardrail)',
      sheetName: 'S9_RP_Ghost_Unbound',
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: 300,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      deposits: [{ day: 1, amountNgn: 100_000 }],
    },
  ]

  const results = scenarios.map(simulateScenario)

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Upward Savings Economics Engine (Hardened T-30 Effective Daily)'
  wb.created = new Date()

  // Sheet 1: Executive Summary
  const summarySheet = wb.addWorksheet('Executive_Summary')
  summarySheet.columns = [
    { header: 'Scenario', key: 'name', width: 52 },
    { header: 'Product', key: 'product', width: 14 },
    { header: 'Active Days (T-30)', key: 'activeDays', width: 17 },
    { header: 'Activation Min', key: 'actMin', width: 15 },
    { header: 'Coverage Bound', key: 'bound', width: 18 },
    { header: 'Deposited (NGN)', key: 'deposited', width: 17 },
    { header: 'Cust Yield (NGN)', key: 'custYield', width: 17 },
    { header: 'Gross ARM (NGN)', key: 'armYield', width: 17 },
    { header: 'Spread (NGN)', key: 'spread', width: 16 },
    { header: '2% Prem Booked (NGN)', key: 'premium', width: 20 },
    { header: 'Exit/Mat Offset (NGN)', key: 'offset', width: 20 },
    { header: 'Upward Loss (NGN)', key: 'loss', width: 17 },
    { header: 'Breakeven Day', key: 'breakeven', width: 16 },
    { header: 'Net Margin (NGN)', key: 'margin', width: 18 },
    { header: 'AXA Carry Cost (NGN)', key: 'axaCarry', width: 20 },
    { header: 'Net After AXA Carry', key: 'netAfterCarry', width: 20 },
    { header: 'Final Payout (NGN)', key: 'payout', width: 18 },
  ]
  summarySheet.getRow(1).font = { bold: true }

  for (const r of results) {
    summarySheet.addRow({
      name: r.config.name,
      product: r.config.productOption,
      activeDays: r.activeCompoundingDays,
      actMin: r.activationPct > 0 ? `${r.activationPct}%` : 'N/A',
      bound: r.coverageActivated ? `Day ${r.activationDay}` : 'Unbound (₦0 risk)',
      deposited: Number(r.finalPrincipalNgn.toFixed(2)),
      custYield: Number(r.finalCustomerYieldNgn.toFixed(2)),
      armYield: Number(r.finalGrossArmYieldNgn.toFixed(2)),
      spread: Number(r.finalSpreadNgn.toFixed(2)),
      premium: Number(r.upfrontPremiumBooked.toFixed(2)),
      offset: Number(r.settlementRecoveryNgn.toFixed(2)),
      loss: Number(r.finalUnrecoveredPremiumNgn.toFixed(2)),
      breakeven:
        r.breakevenDay !== null
          ? `Day ${r.breakevenDay}`
          : r.coverageActivated
            ? 'Offset at Exit/Mat'
            : 'N/A',
      margin: Number(r.finalNetMarginNgn.toFixed(2)),
      axaCarry: Number(r.axaOpportunityCostNgn.toFixed(2)),
      netAfterCarry: Number(r.netMarginAfterAxaCarryNgn.toFixed(2)),
      payout: Number(r.finalPayoutNgn.toFixed(2)),
    })
  }

  // Sheet 2: Horizon Sensitivity Matrix (6, 7, 8, 9, 10, 11 months to due date)
  const matrixSheet = wb.addWorksheet('Horizon_Sensitivity_Matrix')
  matrixSheet.columns = [
    { header: 'Months to Due', key: 'monthsToDue', width: 15 },
    { header: 'Raw Days (T)', key: 'rawDays', width: 14 },
    { header: 'Active Days (T-30)', key: 'activeDays', width: 18 },
    { header: 'Min Upfront %', key: 'minPct', width: 15 },
    { header: 'Min Upfront (NGN)', key: 'minNgn', width: 18 },
    { header: 'Monthly Deposit (NGN)', key: 'monthlyNgn', width: 20 },
    { header: 'Full-Plan Spread (NGN)', key: 'spread', width: 21 },
    { header: '2% Premium (NGN)', key: 'premium', width: 18 },
    { header: 'Breakeven Day', key: 'breakeven', width: 15 },
    { header: 'Full-Plan Net Margin', key: 'netMargin', width: 20 },
    { header: 'Underfunded Spread Only', key: 'ufSpread', width: 22 },
    { header: 'Underfunded Mat Offset', key: 'ufOffset', width: 22 },
    { header: 'Upward Loss (Both)', key: 'loss', width: 18 },
  ]
  matrixSheet.getRow(1).font = { bold: true }

  // Sheet 3: AXA Payment Timing Comparison (Upfront on Activation vs T-6 Months)
  const axaSheet = wb.addWorksheet('AXA_Timing_Comparison')
  axaSheet.columns = [
    { header: 'Months to Due', key: 'monthsToDue', width: 15 },
    { header: 'Active Days (T-30)', key: 'activeDays', width: 18 },
    { header: '2% AXA Premium (NGN)', key: 'premium', width: 20 },
    { header: 'Upfront Carry Days', key: 'upDays', width: 18 },
    { header: 'Upfront Carry Cost (NGN)', key: 'upCarry', width: 22 },
    { header: 'T-6m Carry Days', key: 't6Days', width: 17 },
    { header: 'T-6m Carry Cost (NGN)', key: 't6Carry', width: 21 },
    { header: 'Carry Savings w/ T-6m (NGN)', key: 'savings', width: 25 },
    { header: 'Net Margin (Upfront AXA)', key: 'netUpfront', width: 22 },
    { header: 'Net Margin (T-6m AXA)', key: 'netT6', width: 22 },
  ]
  axaSheet.getRow(1).font = { bold: true }

  for (const months of [6, 7, 8, 9, 10, 11]) {
    const rawDays = months * 30
    const activeDays = getActiveCompoundingDays(rawDays)
    const minPct = getActivationThresholdPct(activeDays)
    const minNgn = Math.round((targetRent * minPct) / 100)
    const solved = solveMonthlyDepositNgn(targetRent, minNgn, activeDays, 0.1)

    const fullUpfront = simulateScenario({
      name: `RP ${months}m Full (Upfront AXA)`,
      sheetName: `RP_${months}m`,
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: rawDays,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      axaTiming: 'UPFRONT_ON_ACTIVATION',
      deposits: solved.deposits,
    })

    const fullT6 = simulateScenario({
      name: `RP ${months}m Full (T-6m AXA)`,
      sheetName: `RP_${months}m_T6`,
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: rawDays,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      axaTiming: 'T_MINUS_6_MONTHS',
      deposits: solved.deposits,
    })

    const underfunded = simulateScenario({
      name: `RP ${months}m Underfunded`,
      sheetName: `RP_${months}m_UF`,
      productOption: 'RENT_PROTEC',
      targetRentNgn: targetRent,
      daysToDueDate: rawDays,
      customerAnnualRatePct: 10.0,
      grossArmAnnualRatePct: grossArmPct,
      upfrontPremiumPct: 2.0,
      axaTiming: 'UPFRONT_ON_ACTIVATION',
      deposits: [{ day: 1, amountNgn: minNgn }],
    })

    matrixSheet.addRow({
      monthsToDue: `${months} months`,
      rawDays,
      activeDays,
      minPct: `${minPct}%`,
      minNgn,
      monthlyNgn: solved.monthlyNgn,
      spread: Number(fullUpfront.finalSpreadNgn.toFixed(2)),
      premium: Number(fullUpfront.upfrontPremiumBooked.toFixed(2)),
      breakeven: fullUpfront.breakevenDay !== null ? `Day ${fullUpfront.breakevenDay}` : 'Offset',
      netMargin: Number(fullUpfront.finalNetMarginNgn.toFixed(2)),
      ufSpread: Number(underfunded.finalSpreadNgn.toFixed(2)),
      ufOffset: Number(underfunded.settlementRecoveryNgn.toFixed(2)),
      loss: 0,
    })

    axaSheet.addRow({
      monthsToDue: `${months} months`,
      activeDays,
      premium: Number(fullUpfront.upfrontPremiumBooked.toFixed(2)),
      upDays: fullUpfront.axaWorkingCapitalDays,
      upCarry: Number(fullUpfront.axaOpportunityCostNgn.toFixed(2)),
      t6Days: fullT6.axaWorkingCapitalDays,
      t6Carry: Number(fullT6.axaOpportunityCostNgn.toFixed(2)),
      savings: Number((fullUpfront.axaOpportunityCostNgn - fullT6.axaOpportunityCostNgn).toFixed(2)),
      netUpfront: Number(fullUpfront.netMarginAfterAxaCarryNgn.toFixed(2)),
      netT6: Number(fullT6.netMarginAfterAxaCarryNgn.toFixed(2)),
    })
  }

  for (const r of results) {
    const ws = wb.addWorksheet(r.config.sheetName)
    ws.columns = [
      { header: 'Day', key: 'day', width: 8 },
      { header: 'Month', key: 'month', width: 8 },
      { header: 'Deposit (NGN)', key: 'deposit', width: 15 },
      { header: 'Coverage', key: 'cov', width: 12 },
      { header: 'Cust Principal', key: 'principal', width: 18 },
      { header: 'Cust Cum Yield', key: 'custCum', width: 18 },
      { header: 'Gross ARM Cum', key: 'armCum', width: 18 },
      { header: 'Daily Spread', key: 'spread', width: 15 },
      { header: 'Prem Recovered', key: 'recToday', width: 18 },
      { header: 'Unrecovered Prem', key: 'unrec', width: 18 },
      { header: 'Net Upward Margin', key: 'margin', width: 18 },
    ]
    ws.getRow(1).font = { bold: true }

    for (const row of r.rows) {
      ws.addRow({
        day: row.day,
        month: row.month,
        deposit: Number(row.depositNgn.toFixed(2)),
        cov: row.coverageActive ? 'ACTIVE' : 'PENDING',
        principal: Number(row.customerPrincipalNgn.toFixed(2)),
        custCum: Number(row.customerCumulativeYieldNgn.toFixed(2)),
        armCum: Number(row.grossArmCumulativeYieldNgn.toFixed(2)),
        spread: Number(row.dailySpreadNgn.toFixed(2)),
        recToday: Number(row.premiumRecoveredTodayNgn.toFixed(2)),
        unrec: Number(row.unrecoveredPremiumNgn.toFixed(2)),
        margin: Number(row.netPlatformMarginNgn.toFixed(2)),
      })
    }
  }

  const outPath = path.resolve(__dirname, '../../../../docs/rent_protec_scenarios.xlsx')
  await wb.xlsx.writeFile(outPath)
  console.log(`Generated hardened multi-sheet workbook at: ${outPath}`)
  for (const r of results) {
    console.log(
      `- ${r.config.name}: Active=${r.activeCompoundingDays}d, Floor=${r.activationPct}%, Spread=₦${Math.round(r.finalSpreadNgn).toLocaleString()}, Prem=₦${Math.round(r.upfrontPremiumBooked).toLocaleString()}, Offset=₦${Math.round(r.settlementRecoveryNgn).toLocaleString()}, Loss=₦${Math.round(r.finalUnrecoveredPremiumNgn).toLocaleString()}, NetMargin=₦${Math.round(r.finalNetMarginNgn).toLocaleString()}, AXACarry=₦${Math.round(r.axaOpportunityCostNgn).toLocaleString()}`,
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
