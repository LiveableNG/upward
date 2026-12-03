import {
  RENT_PROTEC_BUFFER_DECIMAL,
  assessRentProtecEligibility,
  getEffectiveDailyRate,
  getRentProtecActiveCompoundingDays,
} from '../services/savingsService'

export type AxaTimingMode = 'UPFRONT_ON_ACTIVATION' | 'T_MINUS_6_MONTHS'

export type EconomicsBehaviorMode =
  | 'FULL_PLAN'
  | 'EARLY_EXIT_90'
  | 'EARLY_EXIT_180'
  | 'UNDER_FUNDED'
  | 'GHOST_UNBOUND'

export interface RentProtecEconomicsInputs {
  targetRentNaira: number
  monthsToDueDate: number // 6..11 (used when startDateIso/rentDueDateIso are not provided)
  startDateIso?: string
  rentDueDateIso?: string
  targetSavingMonths?: number | null
  armGrossAnnualRatePct: number // default 16.55
  rentProtecAnnualRatePct: number // default 10.0
  fullLockAnnualRatePct: number // default 16.0
  insurancePremiumPct: number // default 2.0
  withdrawalFeeRatePct?: number // default 1.0
  customUpfrontPct: number | null // null = use formula floor
  axaTiming: AxaTimingMode
  behavior: EconomicsBehaviorMode
}

export interface RentProtecSimulationSummary {
  monthsToDueDate: number
  rawDaysToDueDate: number
  activeCompoundingDays: number
  isEligible: boolean
  ineligibilityReason: string | null
  rawFormulaPct: number
  formulaMinUpfrontPct: number
  appliedUpfrontPct: number
  upfrontDepositNaira: number
  monthlyDepositNaira: number
  numMonthlyDeposits: number
  maxMonthlyDeposits: number
  lastDepositDay: number
  coverageActivated: boolean
  activationDay: number | null
  effectiveDaysSimulated: number
  totalDepositedNaira: number
  customerYieldNaira: number
  customerBalanceNaira: number
  grossArmYieldNaira: number
  totalSpreadNaira: number
  isNegativeSpread: boolean
  premiumBookedNaira: number
  spreadRecoveredNaira: number
  exitOrMaturityOffsetNaira: number
  forfeitedSpreadNaira: number
  exitAdminFeeNaira: number
  upwardLossNaira: number
  breakevenDay: number | null
  netMarginBeforeCarryNaira: number
  axaCashOutDay: number
  axaWorkingCapitalDays: number
  axaCarryCostNaira: number
  netMarginAfterCarryNaira: number
  finalCustomerPayoutNaira: number
  // Comparison vs Full Lock early exit at same exit day (when applicable)
  fullLockEarlyExitPayoutNaira: number | null
  fullLockEarlyExitNetMarginNaira: number | null
}

export interface HorizonMatrixRow {
  monthsToDueDate: number
  rawDays: number
  activeDays: number
  isEligible: boolean
  rawFormulaPct: number
  minUpfrontPct: number
  minUpfrontNaira: number
  monthlyDepositNaira: number
  fullPlanSpreadNaira: number
  premiumNaira: number
  breakevenDay: number | null
  fullPlanOffsetNaira: number
  fullPlanNetMarginNaira: number
  underFundedSpreadNaira: number
  underFundedOffsetNaira: number
  upfrontAxaCarryDays: number
  upfrontAxaCarryNaira: number
  t6AxaCarryDays: number
  t6AxaCarryNaira: number
  axaCarrySavingsNaira: number
  netAfterUpfrontAxaNaira: number
  netAfterT6AxaNaira: number
}

interface DepositEvent {
  day: number
  amountNaira: number
}

const DAY_MS = 86_400_000

function parseUtcDateMs(iso?: string): number | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isFinite(ms) ? ms : null
}

function solveMonthlySchedule(
  targetRentNaira: number,
  upfrontNaira: number,
  activeDays: number,
  annualRateDecimal: number,
  targetSavingMonths: number | null = null,
): {
  monthlyNaira: number
  numMonthlyDeposits: number
  maxMonthlyDeposits: number
  lastDepositDay: number
  deposits: DepositEvent[]
} {
  const dailyRate = getEffectiveDailyRate(annualRateDecimal)
  // Enforce N-1 cutoff: stop scheduled monthly deposits >= 1 month (30d) before T-30 unlock
  const maxMonthlyDeposits = Math.max(1, Math.min(11, Math.floor(activeDays / 30) - 1))
  const numMonthlyDeposits =
    targetSavingMonths && targetSavingMonths > 0
      ? Math.min(maxMonthlyDeposits, Math.max(1, Math.round(targetSavingMonths)))
      : maxMonthlyDeposits

  const fvUpfront = upfrontNaira * Math.pow(1 + dailyRate, activeDays)
  const gap = Math.max(0, targetRentNaira - fvUpfront)

  const depositDays: number[] = []
  for (let i = 1; i <= numMonthlyDeposits; i++) {
    depositDays.push(Math.min(Math.max(1, activeDays - 30), i * 30))
  }

  let annuityFactor = 0
  for (const d of depositDays) {
    annuityFactor += Math.pow(1 + dailyRate, Math.max(0, activeDays - d))
  }

  const monthlyNaira = annuityFactor > 0 ? Math.ceil(gap / annuityFactor) : 0
  const deposits: DepositEvent[] = []
  if (upfrontNaira > 0) deposits.push({ day: 1, amountNaira: upfrontNaira })
  for (const d of depositDays) {
    if (monthlyNaira > 0) deposits.push({ day: d, amountNaira: monthlyNaira })
  }

  return {
    monthlyNaira,
    numMonthlyDeposits,
    maxMonthlyDeposits,
    lastDepositDay: depositDays[depositDays.length - 1] ?? 1,
    deposits,
  }
}

export function simulateRentProtecScenario(
  inputs: RentProtecEconomicsInputs,
): RentProtecSimulationSummary {
  const targetRentNaira = Math.max(100_000, Math.round(inputs.targetRentNaira))
  const startMs = parseUtcDateMs(inputs.startDateIso)
  const rentDueMs = parseUtcDateMs(inputs.rentDueDateIso)
  const hasDatePair = startMs !== null && rentDueMs !== null && rentDueMs > startMs + 30 * DAY_MS

  const rawDaysToDueDate = hasDatePair
    ? Math.max(60, Math.round((rentDueMs - startMs) / DAY_MS))
    : Math.min(11, Math.max(6, Math.round(inputs.monthsToDueDate))) * 30
  const monthsToDueDate = hasDatePair
    ? Math.max(1, Math.round(rawDaysToDueDate / 30))
    : Math.min(11, Math.max(6, Math.round(inputs.monthsToDueDate)))
  const activeCompoundingDays = getRentProtecActiveCompoundingDays(rawDaysToDueDate)

  const spreadRateDecimal =
    (inputs.armGrossAnnualRatePct - inputs.rentProtecAnnualRatePct) / 100
  const targetCostDecimal = inputs.insurancePremiumPct / 100 + RENT_PROTEC_BUFFER_DECIMAL
  const eligibility = assessRentProtecEligibility({
    rawDaysToDueDate,
    spreadRateDecimal,
    targetCostDecimal,
    minMonths: 6,
  })
  const rawFormulaPct =
    spreadRateDecimal > 0
      ? Math.round(
          ((2 * targetCostDecimal) / (spreadRateDecimal * (activeCompoundingDays / 365)) - 1) *
            1000,
        ) / 10
      : 100
  const formulaMinUpfrontPct = eligibility.eligible
    ? eligibility.activationThresholdPct
    : Math.min(60, Math.max(20, rawFormulaPct))

  const appliedUpfrontPct =
    inputs.behavior === 'GHOST_UNBOUND'
      ? Math.max(5, Math.min(10, formulaMinUpfrontPct - 10))
      : inputs.customUpfrontPct !== null
        ? Math.min(90, Math.max(formulaMinUpfrontPct, Math.round(inputs.customUpfrontPct)))
        : formulaMinUpfrontPct

  const upfrontDepositNaira = Math.round((targetRentNaira * appliedUpfrontPct) / 100)
  const solved = solveMonthlySchedule(
    targetRentNaira,
    upfrontDepositNaira,
    activeCompoundingDays,
    inputs.rentProtecAnnualRatePct / 100,
    inputs.targetSavingMonths ?? null,
  )

  const deposits: DepositEvent[] =
    inputs.behavior === 'UNDER_FUNDED' || inputs.behavior === 'GHOST_UNBOUND'
      ? [{ day: 1, amountNaira: upfrontDepositNaira }]
      : solved.deposits

  const earlyExitDay =
    inputs.behavior === 'EARLY_EXIT_90'
      ? Math.min(90, activeCompoundingDays)
      : inputs.behavior === 'EARLY_EXIT_180'
        ? Math.min(180, activeCompoundingDays)
        : undefined

  const depositsByDay = new Map<number, number>()
  for (const d of deposits) {
    depositsByDay.set(d.day, (depositsByDay.get(d.day) || 0) + d.amountNaira)
  }

  const activationThresholdNaira = Math.round((targetRentNaira * formulaMinUpfrontPct) / 100)
  const fullPremiumNaira = (targetRentNaira * inputs.insurancePremiumPct) / 100
  const custDailyRate = getEffectiveDailyRate(inputs.rentProtecAnnualRatePct / 100)
  const armDailyRate = getEffectiveDailyRate(inputs.armGrossAnnualRatePct / 100)

  let principal = 0
  let custYield = 0
  let grossArmYield = 0
  let cumSpread = 0
  let coverageActivated = false
  let activationDay: number | null = null
  let premiumBooked = 0
  let unrecoveredPremium = 0
  let spreadRecovered = 0
  let netMargin = 0
  let breakevenDay: number | null = null

  const effectiveDaysSimulated = earlyExitDay ?? activeCompoundingDays
  const realizedDeposits: DepositEvent[] = []

  for (let day = 1; day <= effectiveDaysSimulated; day++) {
    const dep = depositsByDay.get(day) || 0
    if (dep > 0) {
      principal += dep
      realizedDeposits.push({ day, amountNaira: dep })
    }

    if (eligibility.eligible && !coverageActivated && principal >= activationThresholdNaira) {
      coverageActivated = true
      activationDay = day
      premiumBooked = fullPremiumNaira
      const priorOffset = Math.min(premiumBooked, Math.max(0, netMargin))
      netMargin -= priorOffset
      spreadRecovered += priorOffset
      unrecoveredPremium = premiumBooked - priorOffset
    }

    const bal = principal + custYield
    const dailyCust = bal > 0 ? bal * custDailyRate : 0
    const dailyArm = bal > 0 ? bal * armDailyRate : 0
    const dailySpread = dailyArm - dailyCust

    custYield += dailyCust
    grossArmYield += dailyArm
    cumSpread += dailySpread

    const posSpread = Math.max(0, dailySpread)
    const recoveredToday =
      unrecoveredPremium > 0 && posSpread > 0 ? Math.min(unrecoveredPremium, posSpread) : 0
    unrecoveredPremium = Math.max(0, unrecoveredPremium - recoveredToday)
    spreadRecovered += recoveredToday
    netMargin += dailySpread - recoveredToday

    if (coverageActivated && breakevenDay === null && unrecoveredPremium <= 0.01) {
      breakevenDay = day
    }
  }

  let axaCashOutDay = activationDay ?? 1
  if (inputs.axaTiming === 'T_MINUS_6_MONTHS') {
    const tMinus6Day = Math.max(1, rawDaysToDueDate - 180)
    axaCashOutDay = Math.max(activationDay ?? 1, Math.min(effectiveDaysSimulated, tMinus6Day))
  }
  const axaWorkingCapitalDays =
    coverageActivated && premiumBooked > 0
      ? Math.max(0, effectiveDaysSimulated - axaCashOutDay)
      : 0
  const axaCarryCostNaira =
    coverageActivated && premiumBooked > 0
      ? premiumBooked * (Math.pow(1 + armDailyRate, axaWorkingCapitalDays) - 1)
      : 0

  let exitOrMaturityOffsetNaira = 0
  let forfeitedSpreadNaira = 0
  let exitAdminFeeNaira = 0
  let finalCustomerPayoutNaira = principal + custYield
  let fullLockEarlyExitPayoutNaira: number | null = null
  let fullLockEarlyExitNetMarginNaira: number | null = null

  if (earlyExitDay) {
    const recalcDaily7 = getEffectiveDailyRate(0.07)
    let replayed7 = 0
    for (const dep of realizedDeposits) {
      const heldDays = Math.max(0, effectiveDaysSimulated - dep.day)
      replayed7 += dep.amountNaira * (Math.pow(1 + recalcDaily7, heldDays) - 1)
    }
    const capped7 = Math.min(custYield, replayed7)
    forfeitedSpreadNaira = Math.max(0, custYield - capped7)
    const withdrawalFeeDecimal = Math.max(0, (inputs.withdrawalFeeRatePct ?? 1.0) / 100)
    exitAdminFeeNaira = principal * withdrawalFeeDecimal
    const basePayout = Math.max(0, principal + capped7 - exitAdminFeeNaira)
    exitOrMaturityOffsetNaira = Math.min(basePayout, unrecoveredPremium)
    unrecoveredPremium = Math.max(0, unrecoveredPremium - exitOrMaturityOffsetNaira)
    finalCustomerPayoutNaira = Math.max(0, basePayout - exitOrMaturityOffsetNaira)
    netMargin += forfeitedSpreadNaira + exitAdminFeeNaira

    // Side-by-side Full Lock (16% -> 10% per-deposit replay, ₦0 fee) benchmark on the same deposits
    const flDaily16 = getEffectiveDailyRate(inputs.fullLockAnnualRatePct / 100)
    const flDaily10 = getEffectiveDailyRate(0.1)
    let flAccrued = 0
    let flArm = 0
    let flBal = 0
    let flReplayed10 = 0
    for (let day = 1; day <= effectiveDaysSimulated; day++) {
      const dep = depositsByDay.get(day) || 0
      flBal += dep
      const dCust = flBal * flDaily16
      const dArm = flBal * armDailyRate
      flAccrued += dCust
      flArm += dArm
      flBal += dCust
    }
    for (const dep of realizedDeposits) {
      const heldDays = Math.max(0, effectiveDaysSimulated - dep.day)
      flReplayed10 += dep.amountNaira * (Math.pow(1 + flDaily10, heldDays) - 1)
    }
    const flCapped10 = Math.min(flAccrued, flReplayed10)
    fullLockEarlyExitPayoutNaira = principal + flCapped10
    fullLockEarlyExitNetMarginNaira = flArm - flCapped10
  } else if (unrecoveredPremium > 0) {
    exitOrMaturityOffsetNaira = Math.min(finalCustomerPayoutNaira, unrecoveredPremium)
    unrecoveredPremium = Math.max(0, unrecoveredPremium - exitOrMaturityOffsetNaira)
    finalCustomerPayoutNaira = Math.max(0, finalCustomerPayoutNaira - exitOrMaturityOffsetNaira)
  }

  return {
    monthsToDueDate,
    rawDaysToDueDate,
    activeCompoundingDays,
    isEligible: eligibility.eligible,
    ineligibilityReason: eligibility.reason ?? null,
    rawFormulaPct,
    formulaMinUpfrontPct,
    appliedUpfrontPct,
    upfrontDepositNaira,
    monthlyDepositNaira: solved.monthlyNaira,
    numMonthlyDeposits: solved.numMonthlyDeposits,
    maxMonthlyDeposits: solved.maxMonthlyDeposits,
    lastDepositDay: solved.lastDepositDay,
    coverageActivated,
    activationDay,
    effectiveDaysSimulated,
    totalDepositedNaira: principal,
    customerYieldNaira: custYield,
    customerBalanceNaira: principal + custYield,
    grossArmYieldNaira: grossArmYield,
    totalSpreadNaira: cumSpread,
    isNegativeSpread: inputs.armGrossAnnualRatePct < inputs.rentProtecAnnualRatePct,
    premiumBookedNaira: premiumBooked,
    spreadRecoveredNaira: spreadRecovered,
    exitOrMaturityOffsetNaira,
    forfeitedSpreadNaira,
    exitAdminFeeNaira,
    upwardLossNaira: unrecoveredPremium,
    breakevenDay,
    netMarginBeforeCarryNaira: netMargin,
    axaCashOutDay,
    axaWorkingCapitalDays,
    axaCarryCostNaira,
    netMarginAfterCarryNaira: netMargin - axaCarryCostNaira,
    finalCustomerPayoutNaira,
    fullLockEarlyExitPayoutNaira,
    fullLockEarlyExitNetMarginNaira,
  }
}

export function buildHorizonSensitivityMatrix(
  baseInputs: Omit<
    RentProtecEconomicsInputs,
    | 'monthsToDueDate'
    | 'startDateIso'
    | 'rentDueDateIso'
    | 'targetSavingMonths'
    | 'behavior'
    | 'axaTiming'
    | 'customUpfrontPct'
  >,
): HorizonMatrixRow[] {
  return [6, 7, 8, 9, 10, 11].map((months) => {
    const fullUpfront = simulateRentProtecScenario({
      ...baseInputs,
      monthsToDueDate: months,
      customUpfrontPct: null,
      axaTiming: 'UPFRONT_ON_ACTIVATION',
      behavior: 'FULL_PLAN',
    })
    const fullT6 = simulateRentProtecScenario({
      ...baseInputs,
      monthsToDueDate: months,
      customUpfrontPct: null,
      axaTiming: 'T_MINUS_6_MONTHS',
      behavior: 'FULL_PLAN',
    })
    const underFunded = simulateRentProtecScenario({
      ...baseInputs,
      monthsToDueDate: months,
      customUpfrontPct: null,
      axaTiming: 'UPFRONT_ON_ACTIVATION',
      behavior: 'UNDER_FUNDED',
    })

    return {
      monthsToDueDate: months,
      rawDays: fullUpfront.rawDaysToDueDate,
      activeDays: fullUpfront.activeCompoundingDays,
      isEligible: fullUpfront.isEligible,
      rawFormulaPct: fullUpfront.rawFormulaPct,
      minUpfrontPct: fullUpfront.formulaMinUpfrontPct,
      minUpfrontNaira: fullUpfront.upfrontDepositNaira,
      monthlyDepositNaira: fullUpfront.monthlyDepositNaira,
      fullPlanSpreadNaira: fullUpfront.totalSpreadNaira,
      premiumNaira: fullUpfront.premiumBookedNaira,
      breakevenDay: fullUpfront.breakevenDay,
      fullPlanOffsetNaira: fullUpfront.exitOrMaturityOffsetNaira,
      fullPlanNetMarginNaira: fullUpfront.netMarginBeforeCarryNaira,
      underFundedSpreadNaira: underFunded.totalSpreadNaira,
      underFundedOffsetNaira: underFunded.exitOrMaturityOffsetNaira,
      upfrontAxaCarryDays: fullUpfront.axaWorkingCapitalDays,
      upfrontAxaCarryNaira: fullUpfront.axaCarryCostNaira,
      t6AxaCarryDays: fullT6.axaWorkingCapitalDays,
      t6AxaCarryNaira: fullT6.axaCarryCostNaira,
      axaCarrySavingsNaira: Math.max(0, fullUpfront.axaCarryCostNaira - fullT6.axaCarryCostNaira),
      netAfterUpfrontAxaNaira: fullUpfront.netMarginAfterCarryNaira,
      netAfterT6AxaNaira: fullT6.netMarginAfterCarryNaira,
    }
  })
}
