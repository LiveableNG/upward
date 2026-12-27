import { request } from '@/lib/api-client'

export type SavingsCadence = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY'
export type SavingsProductOption = 'SAVE_AND_EARN' | 'RENT_PROTEC'
export type SavingsLockMode = 'LOCKED' | 'FLEXIBLE'
export type SavingsPlanPattern = 'EQUAL' | 'INITIAL_DEPOSIT' | 'STEP_UP' | 'ACCELERATED'
export type VaultOnTrackStatus = 'TARGET_REACHED' | 'AHEAD' | 'ON_TRACK' | 'BEHIND'
export type MeansOfIdentificationType = 'NIN' | 'INTERNATIONAL_PASSPORT' | 'DRIVERS_LICENSE'
export type SavingsKycDocumentKind = 'id_card' | 'utility_bill'

export interface UploadedKycDocument {
  doc_key: string
  file_name: string
  mime_type: string
  size_bytes: number
  kind: SavingsKycDocumentKind
}

export interface SimulateRentSavingsPayload {
  target_amount_kobo: number
  contractual_due_date: string
  initial_deposit_kobo?: number
  cadence: SavingsCadence
  product_option?: SavingsProductOption
  lock_mode?: SavingsLockMode
  plan_pattern?: SavingsPlanPattern
  monthly_income_kobo?: number
  payday_day_of_month?: number
  target_saving_months?: number
}

export interface CreateVaultPayload {
  target_amount_kobo: number
  contractual_due_date: string
  cadence: SavingsCadence
  preferred_funding_method: 'DVA' | 'CARD_TOKEN' | 'DIRECT_DEBIT'
  product_option?: SavingsProductOption
  lock_mode?: SavingsLockMode
  plan_pattern?: SavingsPlanPattern
  initial_deposit_kobo?: number
  planned_monthly_deposit_kobo?: number
  payday_day_of_month?: number
  target_saving_months?: number
  card_authorization_code?: string
  consent_accepted?: boolean
  terms_version?: string
  consent_doc_version?: string
}

export interface DisburseAdvancePayload {
  amount_kobo: number
  destination_bank_code: string
  destination_account_number: string
  destination_account_name?: string
}

export interface ExecuteSettlementPayload {
  landlord_bank_code: string
  landlord_account_number: string
  landlord_name: string
  property_address?: string
  disburse_surplus_to_wallet?: boolean
}

export interface SimulateRentSavingsData {
  days_remaining: number
  active_compounding_days?: number
  months_remaining?: number
  periodic_deposit_kobo: number
  first_period_deposit_kobo?: number
  last_period_deposit_kobo?: number
  required_initial_deposit_kobo?: number
  minimum_initial_deposit_kobo?: number
  minimum_initial_deposit_pct?: number
  number_of_payments: number
  max_available_months?: number
  selected_saving_months?: number | null
  last_scheduled_deposit_date?: string | null
  total_tenant_contribution_kobo: number
  projected_yield_kobo: number
  net_annual_yield_rate: number
  daily_yield_rate?: number
  product_option?: SavingsProductOption
  lock_mode?: SavingsLockMode
  plan_pattern?: SavingsPlanPattern
  is_rent_protec_eligible?: boolean
  rent_protec_ineligibility_reason?: string | null
  insurance_premium_kobo?: number
  affordability: {
    rent_to_income_ratio: number
    is_over_threshold?: boolean
    isOverThreshold?: boolean
    advisory_message?: string
    advisoryMessage?: string
  }
}

export interface BreakoutPayoutDestination {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
}

export interface BreakoutPreviewData {
  vault_id: string
  tier: 'FLEXIBLE' | 'FULL_LOCK' | 'RENT_PROTEC'
  lock_mode: SavingsLockMode
  product_option: SavingsProductOption
  is_matured: boolean
  days_remaining: number
  original_principal_kobo: number
  accrued_yield_kobo: number
  forfeited_yield_kobo: number
  recalculated_base_yield_kobo: number
  recalculation_rate_pct: number
  admin_fee_rate_pct: number
  admin_fee_kobo: number
  advance_deduction_kobo: number
  premium_recovery_deduction_kobo: number
  unrecovered_premium_kobo?: number
  early_withdrawal_locked?: boolean
  early_withdrawal_lock_reason?: string | null
  net_payout_kobo: number
  deposit_count: number
  weighted_days_held: number
  score_penalty_points: number
  payout_destination: BreakoutPayoutDestination | null
}

export interface BreakoutResultData {
  breakout_reference: string
  tier?: 'FLEXIBLE' | 'FULL_LOCK' | 'RENT_PROTEC'
  lock_mode?: SavingsLockMode
  payout_status?: string
  estimated_settlement_window?: string
  original_principal_kobo: number
  forfeited_yield_kobo: number
  forfeited_spread_kobo?: number
  recalculated_base_yield_kobo: number
  recalculation_rate_pct?: number
  admin_fee_rate_pct?: number
  admin_fee_kobo: number
  advance_deduction_kobo: number
  premium_recovery_deduction_kobo?: number
  net_payout_kobo: number
  arm_redemption_kobo?: number
  deposit_count?: number
  weighted_days_held?: number
  score_penalty_points?: number
  payout_destination?: BreakoutPayoutDestination | null
}

export interface MaturedWithdrawalResultData {
  withdrawal_reference: string
  nip_session_id?: string
  principal_kobo: number
  accrued_yield_kobo: number
  admin_fee_rate_pct?: number
  admin_fee_kobo?: number
  advance_deduction_kobo: number
  premium_recovery_deduction_kobo: number
  net_payout_kobo: number
  arm_redemption_kobo?: number
  destination_bank_code: string
  destination_bank_name: string
  destination_account_number: string
  destination_account_name: string
  payout_status: string
  estimated_settlement_window?: string
}

export interface EmergencyAdvanceResultData {
  advance_id: string
  borrowed_amount_kobo: number
  facility_fee_kobo: number
  total_repayable_kobo: number
  repayment_due_date: string
  remaining_vault_balance_kobo: number
  payout_transfer_reference: string
}

export interface SettlementResultData {
  settlement_reference: string
  nip_session_id: string
  amount_paid_to_landlord_kobo: number
  target_rent_kobo?: number
  remaining_balance_kobo?: number
  is_partial_settlement?: boolean
  balance_payment_request_uuid?: string | null
  cashback_credited_kobo: number
  early_bird_bonus_applied: boolean
  settlement_status: string
  receipt_download_url: string
  sms_alert_dispatched: boolean
  upward_score_delta: string
  surplus_to_wallet_kobo?: number
}

export interface VaultTransactionItem {
  id: string
  uuid?: string
  type: string
  deposit_classification?: string | null
  direction: 'CREDIT' | 'DEBIT'
  amount_kobo: number
  source_label: string
  narration?: string | null
  reference?: string | null
  receipt_url?: string | null
  created_at: string
}

export interface RentVaultData {
  vault_id: string
  is_co_resident_vault?: boolean
  can_withdraw_matured_to_personal_bank?: boolean
  household_savings_summary?: {
    user_property_uuid: string
    unit_rent_target_kobo: number
    combined_saved_kobo: number
    contributors: Array<{
      first_name: string
      role: 'MAIN_RESIDENT' | 'CO_RESIDENT'
      saved_kobo: number
      target_kobo: number
    }>
  } | null
  lock_status: string
  cadence?: SavingsCadence
  product_option?: SavingsProductOption
  lock_mode?: SavingsLockMode
  plan_pattern?: SavingsPlanPattern
  initial_deposit_kobo?: number
  minimum_initial_deposit_kobo?: number
  minimum_initial_deposit_pct?: number
  planned_monthly_deposit_kobo?: number
  current_month_paid_kobo?: number
  current_month_remaining_kobo?: number
  current_month_fulfilled?: boolean
  suggested_deposit_today_kobo?: number
  catch_up_today_kobo?: number
  on_track_status?: VaultOnTrackStatus
  is_target_reached_early?: boolean
  remaining_scheduled_deposits?: number
  active_compounding_days?: number
  preferred_payday_day?: number
  target_saving_months?: number | null
  is_rent_protec?: boolean
  insurance_premium_pct?: number
  unrecovered_premium_kobo?: number
  premium_recovered_kobo?: number
  upfront_premium_obligation_kobo?: number
  is_early_withdrawal_locked?: boolean
  early_withdrawal_lock_reason?: string | null
  withdrawal_fee_rate_pct?: number
  has_completed_arm_kyc?: boolean
  address_verification_status?: string | null
  consent?: {
    consent_uuid: string
    terms_version: string
    consent_doc_version: string
    fund_code: string
    fund_name: string
    accepted_at: string
    has_document: boolean
  } | null
  current_balance_kobo: number
  principal_kobo: number
  vault_principal_kobo?: number
  deposit_balance_kobo?: number
  accrued_yield_kobo: number
  annual_yield_rate_pct?: number
  daily_yield_rate: number
  days_to_unlock: number
  days_remaining: number
  target_amount_kobo: number
  target_completion_percentage: number
  contractual_due_date: string
  unlock_date: string
  pay_less_projection?: {
    cadence: 'DAILY' | 'WEEKLY' | 'MONTHLY'
    periodic_deposit_kobo: number
    number_of_payments: number
    total_tenant_contribution_kobo: number
    projected_yield_kobo: number
    rent_discount_pct: number
  } | null
  dedicated_account: {
    bank_name: string
    account_number: string
    account_name: string
    assignment_status: string
  } | null
  emergency_advance?: {
    has_active_loan: boolean
    active_loan_details: {
      advance_id: string
      borrowed_amount_kobo: number
      total_repayable_kobo: number
      repayment_due_date: string
      status: string
    } | null
    max_borrowable_kobo: number
  } | null
  savings_score: {
    total_score: number
    cadence_points?: number
    velocity_points?: number
    loan_discipline_points?: number
    consistency_points?: number
    goal_points?: number
  }
  transactions?: VaultTransactionItem[]
}

export interface SavingsOnboardingPrefillData {
  is_verified: boolean
  has_verified_bvn: boolean
  has_verified_nin?: boolean
  has_completed_arm_kyc?: boolean
  is_repeat_saver?: boolean
  has_previous_vault?: boolean
  available_cashback_kobo?: number
  available_cashback_ngn?: number
  available_cashback_source?: 'SETTLEMENT_CASHBACK' | 'ACTIVATION_BONUS' | null
  previous_product_option?: SavingsProductOption | null
  previous_lock_mode?: SavingsLockMode | null
  previous_plan_pattern?: SavingsPlanPattern | null
  previous_payday_day?: number | null
  previous_dva?: {
    bank_name: string
    account_number: string
    account_name: string
  } | null
  has_signed_consent?: boolean
  consent_accepted_at?: string | null
  account_holder_first_name?: string | null
  account_holder_last_name?: string | null
  account_holder_full_name?: string | null
  strict_bank_name_match?: boolean
  bvn: string | null
  masked_bvn: string | null
  nin?: string | null
  masked_nin?: string | null
  means_of_id_type?: MeansOfIdentificationType
  means_of_id_number_masked?: string | null
  means_of_id_issue_date?: string | null
  means_of_id_expiry_date?: string | null
  means_of_id_doc_key?: string | null
  means_of_id_file_name?: string | null
  means_of_id_mime_type?: string | null
  residential_address_number?: string | null
  residential_street?: string | null
  residential_town?: string | null
  residential_state?: string | null
  utility_bill_issue_date?: string | null
  utility_bill_doc_key?: string | null
  utility_bill_file_name?: string | null
  utility_bill_mime_type?: string | null
  mothers_maiden_name: string | null
  occupation: string | null
  source_of_funds: 'Salary' | 'Business' | 'Savings' | 'Investment' | null
  income_range: string | null
  next_of_kin_name: string | null
  next_of_kin_relationship: string | null
  next_of_kin_phone: string | null
  next_of_kin_email: string | null
  next_of_kin_address: string | null
  settlement_bank?: {
    bank_code: string
    bank_name: string
    account_number: string
    account_name: string
  } | null
  settlement_bank_code?: string | null
  settlement_account_number?: string | null
  settlement_account_name?: string | null
  settlement_bank_name?: string | null
  kyc_address?: string | null
  target_rent?: number | null
  rent_due_date?: string | null
  property: {
    uuid: string
    name?: string
    address: string | null
    rent_amount: number | null
    rent_end_date: string | null
    landlord_name: string | null
    landlord_bank_code: string | null
    landlord_bank_name: string | null
    landlord_account_number: string | null
    membership_role?: 'MAIN_RESIDENT' | 'CO_RESIDENT'
    landlord_locked?: boolean
    landlord_setup_required?: boolean
  } | null
}

export interface OnboardInvestorData {
  is_verified: boolean
  has_completed_arm_kyc?: boolean
  masked_bvn: string
  masked_nin?: string
  provider: string
  consent_uuid?: string | null
  consent_accepted_at?: string | null
  dedicated_account: {
    bank_name: string
    account_number: string
    account_name: string
    assignment_status?: string
  } | null
}

export async function simulateRentSavings(
  payload: SimulateRentSavingsPayload,
): Promise<SimulateRentSavingsData> {
  const res = await request<{ status: string; data: SimulateRentSavingsData }>(
    '/rent-calculator/simulate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export async function createRentVault(payload: CreateVaultPayload) {
  const res = await request<{ status: string; data: Record<string, unknown> }>('/rent-vaults', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.data
}

export async function getMyRentVault(): Promise<RentVaultData> {
  const res = await request<{ status: string; data: RentVaultData }>('/rent-vaults/me', {
    method: 'GET',
  })
  return res.data
}

export async function updateVaultSchedule(paydayDayOfMonth: number): Promise<{
  vault_id: string
  preferred_payday_day: number
}> {
  const res = await request<{
    status: string
    data: { vault_id: string; preferred_payday_day: number }
  }>('/rent-vaults/me/schedule', {
    method: 'PATCH',
    body: JSON.stringify({ payday_day_of_month: paydayDayOfMonth }),
  })
  return res.data
}

export async function consentToSavings(
  cadence?: SavingsCadence,
  extra?: {
    consent_accepted?: boolean
    accepted_terms?: boolean
    accepted_arm_mandate?: boolean
    accepted_lock_policy?: boolean
    terms_version?: string
    consent_doc_version?: string
    product_option?: SavingsProductOption
    lock_mode?: SavingsLockMode
    plan_pattern?: SavingsPlanPattern
    initial_deposit_kobo?: number
    payday_day_of_month?: number
    target_saving_months?: number
  },
) {
  const payload = {
    consent_accepted: extra?.consent_accepted ?? true,
    accepted_terms: extra?.accepted_terms ?? true,
    accepted_arm_mandate: extra?.accepted_arm_mandate ?? true,
    accepted_lock_policy: extra?.accepted_lock_policy ?? true,
    ...(cadence ? { cadence } : {}),
    ...(extra || {}),
  }
  const res = await request<{
    status: string
    message: string
    data?: {
      consent_uuid: string
      terms_version: string
      consent_doc_version: string
      accepted_at: string
      has_document: boolean
    }
  }>('/rent-vaults/consent', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res
}

export const RENT_PROTEC_DEFAULT_ARM_GROSS_PCT = 16.55
export const RENT_PROTEC_DEFAULT_SPREAD_DECIMAL = 0.0655
export const RENT_PROTEC_BUFFER_DECIMAL = 0.0045
export const RENT_PROTEC_DEFAULT_TARGET_COST_DECIMAL = 0.0245 // 2.0% AXA + 0.45% buffer
export const RENT_PROTEC_MIN_SUSTAINABLE_SPREAD_DECIMAL = 0.025
export const RENT_PROTEC_MIN_UPFRONT_RATIO = 0.2
export const RENT_PROTEC_MAX_UPFRONT_RATIO = 0.6

/**
 * Active compounding days before the 30-day pre-rent unlock window.
 * Matches backend RentSavingsCalculatorEngine.getRentProtecActiveCompoundingDays().
 */
export function getRentProtecActiveCompoundingDays(daysToDueDate: number): number {
  return Math.max(1, Math.round(daysToDueDate) - 30)
}

/**
 * Hardened algebraic breakeven deposit percentage for Rent Protec coverage activation:
 *   raw(T_active) = (2 * c_target) / (s * (T_active / 365)) - 1
 *   d_min(T_active) = clamp(raw(T_active), 0.20, 0.60)
 *
 * Evaluated over actual active compounding days (due date minus 30-day unlock):
 *   9-11 months (>= 240 active days) -> 20%
 *   8 months    (210 active days)    -> 30%
 *   7 months    (180 active days)    -> 52%
 *   6 months    (150 active days)    -> 82% raw (> 60% cap -> blocked at 16.55% ARM)
 */
export function getRentProtecMinimumDepositPct(
  activeCompoundingDays: number,
  spreadRateDecimal = RENT_PROTEC_DEFAULT_SPREAD_DECIMAL,
  targetCostDecimal = RENT_PROTEC_DEFAULT_TARGET_COST_DECIMAL,
): number {
  const safeDays = Math.max(1, activeCompoundingDays)
  if (!Number.isFinite(spreadRateDecimal) || spreadRateDecimal <= 0) {
    return 100
  }
  const rawRatio = (2 * targetCostDecimal) / (spreadRateDecimal * (safeDays / 365)) - 1
  const clampedRatio = Math.min(
    RENT_PROTEC_MAX_UPFRONT_RATIO,
    Math.max(RENT_PROTEC_MIN_UPFRONT_RATIO, rawRatio),
  )
  return Math.round(clampedRatio * 1000) / 10
}

export function assessRentProtecEligibility(params: {
  rawDaysToDueDate: number
  spreadRateDecimal?: number
  targetCostDecimal?: number
  minMonths?: number
}): {
  eligible: boolean
  reason?: string
  activeCompoundingDays: number
  rawRatio: number
  activationThresholdPct: number
} {
  const minMonths = Math.max(1, params.minMonths ?? 6)
  const spread = params.spreadRateDecimal ?? RENT_PROTEC_DEFAULT_SPREAD_DECIMAL
  const targetCost = params.targetCostDecimal ?? RENT_PROTEC_DEFAULT_TARGET_COST_DECIMAL
  const activeCompoundingDays = getRentProtecActiveCompoundingDays(params.rawDaysToDueDate)

  if (params.rawDaysToDueDate < minMonths * 28 || activeCompoundingDays < 150) {
    return {
      eligible: false,
      reason: `Rent Protec requires at least ${minMonths} months before your rent due date.`,
      activeCompoundingDays,
      rawRatio: 1,
      activationThresholdPct: 100,
    }
  }

  if (!Number.isFinite(spread) || spread < RENT_PROTEC_MIN_SUSTAINABLE_SPREAD_DECIMAL) {
    return {
      eligible: false,
      reason: 'Rent Protec is temporarily unavailable at current money market yields.',
      activeCompoundingDays,
      rawRatio: 1,
      activationThresholdPct: 100,
    }
  }

  const rawRatio = (2 * targetCost) / (spread * (activeCompoundingDays / 365)) - 1
  if (rawRatio > RENT_PROTEC_MAX_UPFRONT_RATIO) {
    return {
      eligible: false,
      reason:
        'At current rates, your timeline needs over 60% upfront to cover Rent Protec. Extend your timeline or use Save & Earn.',
      activeCompoundingDays,
      rawRatio,
      activationThresholdPct: 100,
    }
  }

  const clampedRatio = Math.min(
    RENT_PROTEC_MAX_UPFRONT_RATIO,
    Math.max(RENT_PROTEC_MIN_UPFRONT_RATIO, rawRatio),
  )
  return {
    eligible: true,
    activeCompoundingDays,
    rawRatio,
    activationThresholdPct: Math.round(clampedRatio * 1000) / 10,
  }
}

/**
 * Resolves the effective minimum whole months required for Rent Protec eligibility
 * under current ARM spread conditions (e.g. 7 months at ~16.55% ARM yield).
 */
export function getEffectiveRentProtecMinMonths(params?: {
  spreadRateDecimal?: number
  targetCostDecimal?: number
  minMonths?: number
}): number {
  const floorMonths = Math.max(1, params?.minMonths ?? 6)
  for (let months = floorMonths; months <= 11; months++) {
    const check = assessRentProtecEligibility({
      rawDaysToDueDate: months * 30,
      spreadRateDecimal: params?.spreadRateDecimal,
      targetCostDecimal: params?.targetCostDecimal,
      minMonths: floorMonths,
    })
    if (check.eligible) {
      return months
    }
  }
  return Math.max(floorMonths, 7)
}

const DAY_MS = 86_400_000

/**
 * Canonical effective daily compounding rate:
 *   r_d = (1 + r_a)^(1/365) - 1
 * Guarantees 365 days of daily compounding equals exactly r_a effective p.a.
 */
export function getEffectiveDailyRate(annualRateDecimal: number): number {
  return Math.pow(1 + Math.max(0, annualRateDecimal), 1 / 365) - 1
}

function toUtcMidnightMs(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

function parseDueDateUtcMs(dueDateIso?: string, fallbackRunwayDays = 330): number {
  if (dueDateIso) {
    const parsed = new Date(dueDateIso)
    if (!Number.isNaN(parsed.getTime())) {
      return toUtcMidnightMs(parsed)
    }
  }
  const todayUtc = toUtcMidnightMs(new Date())
  return todayUtc + (Math.max(1, Math.round(fallbackRunwayDays)) + 30) * DAY_MS
}

/**
 * Computes the N-1 contribution cutoff timestamp (1 calendar month before T-30 unlock).
 */
export function getOneMonthBeforeUnlockUtcMs(unlockMs: number): number {
  const unlockDate = new Date(unlockMs)
  const targetMonthIndex = unlockDate.getUTCMonth() - 1
  const lastDayOfTargetMonth = new Date(
    Date.UTC(unlockDate.getUTCFullYear(), targetMonthIndex + 1, 0),
  ).getUTCDate()
  const day = Math.min(unlockDate.getUTCDate(), lastDayOfTargetMonth)
  return Date.UTC(unlockDate.getUTCFullYear(), targetMonthIndex, day)
}

/**
 * Generates exact UTC calendar deposit timestamps between startMs and `unlockMs - 1 month`
 * (N-1 rule for MONTHLY/QUARTERLY cadences), anchored to paydayDayOfMonth (1..28), and optionally
 * sliced to a user-chosen shorter contribution window (`targetSavingMonths`).
 */
export function buildScheduledDepositDatesUtc(params: {
  startMs: number
  unlockMs: number
  cadence: SavingsCadence
  paydayDayOfMonth?: number
  maxMonths?: number
  targetSavingMonths?: number | null
}): number[] {
  const {
    startMs,
    unlockMs,
    cadence,
    paydayDayOfMonth = 28,
    maxMonths = 11,
    targetSavingMonths = null,
  } = params
  const safeUnlockMs = Math.max(startMs, unlockMs)

  if (cadence === 'DAILY') {
    const days = Math.max(1, Math.round((safeUnlockMs - startMs) / DAY_MS))
    const dates: number[] = []
    for (let i = 1; i <= days; i++) {
      dates.push(Math.min(safeUnlockMs, startMs + i * DAY_MS))
    }
    return dates
  }

  if (cadence === 'WEEKLY') {
    const effectiveMaxMonths =
      targetSavingMonths && targetSavingMonths > 0
        ? Math.min(maxMonths, Math.max(1, Math.round(targetSavingMonths)))
        : maxMonths
    const maxWeeks = Math.max(1, effectiveMaxMonths * 4)
    const dates: number[] = []
    for (let i = 1; i <= maxWeeks; i++) {
      const candidate = startMs + i * 7 * DAY_MS
      if (candidate > safeUnlockMs) break
      dates.push(candidate)
    }
    return dates.length > 0 ? dates : [safeUnlockMs]
  }

  const startDate = new Date(startMs)
  const startYear = startDate.getUTCFullYear()
  const startMonth = startDate.getUTCMonth()
  const startDay = startDate.getUTCDate()
  const clampedDay = Math.min(28, Math.max(1, Math.round(paydayDayOfMonth || 28)))
  const firstMonthOffset = clampedDay > startDay ? 0 : 1
  const monthStep = cadence === 'QUARTERLY' ? 3 : 1
  const maxCount =
    cadence === 'QUARTERLY'
      ? Math.max(1, Math.floor(maxMonths / 3))
      : Math.min(11, Math.max(1, maxMonths))

  // Enforce N-1 rule: final monthly/quarterly deposit lands >= 1 calendar month before T-30 unlock
  const nMinusOneCutoffMs = getOneMonthBeforeUnlockUtcMs(safeUnlockMs)
  const dates: number[] = []
  for (let i = 0; i < 24 && dates.length < maxCount; i++) {
    const candidateMs = Date.UTC(startYear, startMonth + firstMonthOffset + i * monthStep, clampedDay)
    if (candidateMs < startMs) continue
    if (candidateMs > nMinusOneCutoffMs) break
    dates.push(candidateMs)
  }

  if (dates.length === 0) {
    for (let i = 0; i < 3; i++) {
      const candidateMs = Date.UTC(startYear, startMonth + firstMonthOffset + i * monthStep, clampedDay)
      if (candidateMs < startMs) continue
      if (candidateMs <= safeUnlockMs) {
        dates.push(candidateMs)
        break
      }
    }
  }

  const available = dates.length > 0 ? dates : [safeUnlockMs]
  if (targetSavingMonths && targetSavingMonths > 0) {
    const customCap =
      cadence === 'QUARTERLY'
        ? Math.max(1, Math.floor(Math.round(targetSavingMonths) / 3))
        : Math.max(1, Math.round(targetSavingMonths))
    return available.slice(0, Math.min(available.length, customCap))
  }

  return available
}

/**
 * Recomputes the remaining periodic contribution using exact calendar-day effective compounding:
 *   r_d = (1 + r_a)^(1/365) - 1
 * By default never increases above currentPlannedMonthlyNaira on Extra Top-Ups.
 */
export function recalculateReducedMonthlyNaira(params: {
  targetRentNaira: number
  newBalanceNaira: number
  activeDaysRemaining: number
  annualRatePct: number
  currentPlannedMonthlyNaira?: number
  maxMonths?: number
  currentMonthAlreadyFulfilled?: boolean
  contractualDueDate?: string
  paydayDayOfMonth?: number
  allowIncrease?: boolean
}): number {
  const {
    targetRentNaira,
    newBalanceNaira,
    activeDaysRemaining,
    annualRatePct,
    currentPlannedMonthlyNaira = 0,
    maxMonths = 11,
    currentMonthAlreadyFulfilled = false,
    contractualDueDate,
    paydayDayOfMonth = 28,
    allowIncrease = false,
  } = params

  if (newBalanceNaira >= targetRentNaira) return 0

  const startUtcMs = toUtcMidnightMs(new Date())
  const dueUtcMs = parseDueDateUtcMs(contractualDueDate, activeDaysRemaining)
  const unlockUtcMs = Math.max(startUtcMs, dueUtcMs - 30 * DAY_MS)
  const activeDays = Math.max(0, Math.round((unlockUtcMs - startUtcMs) / DAY_MS))
  const dailyRate = getEffectiveDailyRate(annualRatePct / 100)

  const fvCurrent = newBalanceNaira * Math.pow(1 + dailyRate, activeDays)
  const deficit = Math.max(0, targetRentNaira - fvCurrent)
  if (deficit <= 0) return 0

  const allDates = buildScheduledDepositDatesUtc({
    startMs: startUtcMs,
    unlockMs: unlockUtcMs,
    cadence: 'MONTHLY',
    paydayDayOfMonth,
    maxMonths: Math.min(11, Math.max(1, maxMonths)),
  })
  const futureDates =
    currentMonthAlreadyFulfilled && allDates.length > 1 ? allDates.slice(1) : allDates

  let discountSum = 0
  for (const depMs of futureDates) {
    const daysToUnlock = Math.max(0, Math.round((unlockUtcMs - depMs) / DAY_MS))
    discountSum += Math.pow(1 + dailyRate, daysToUnlock)
  }

  const recomputed = discountSum > 0 ? Math.ceil(deficit / discountSum) : 0
  if (!allowIncrease && currentPlannedMonthlyNaira > 0 && recomputed > currentPlannedMonthlyNaira) {
    return currentPlannedMonthlyNaira
  }
  return recomputed
}

/**
 * Rent Protec / Save & Earn exact calendar-day effective compound yield calculator.
 * Uses canonical effective daily rate r_d = (1 + r_a)^(1/365) - 1 and releases 30 days before due date.
 */
export function calculatePayLessPlan(
  targetRentNaira: number,
  runwayDays: number,
  cadence: SavingsCadence = 'MONTHLY',
  initialSavedNaira = 0,
  annualRatePct = 16.0,
  options?: {
    productOption?: SavingsProductOption
    planPattern?: SavingsPlanPattern
    maxMonths?: number
    minRentProtecMonths?: number
    insurancePremiumPct?: number
    rawDaysToDueDate?: number
    contractualDueDate?: string
    paydayDayOfMonth?: number
    targetSavingMonths?: number | null
    customStepStartNaira?: number
    customStepIncrementNaira?: number
  },
) {
  const maxMonths = Math.min(11, Math.max(1, options?.maxMonths ?? 11))
  const minRentProtecMonths = Math.max(1, options?.minRentProtecMonths ?? 6)
  const productOption: SavingsProductOption = options?.productOption ?? 'SAVE_AND_EARN'
  const planPattern: SavingsPlanPattern = options?.planPattern ?? 'INITIAL_DEPOSIT'

  const startUtcMs = toUtcMidnightMs(new Date())
  const dueUtcMs = parseDueDateUtcMs(options?.contractualDueDate, runwayDays)
  const unlockUtcMs = Math.max(startUtcMs, dueUtcMs - 30 * DAY_MS)
  const activeCompoundingDays = Math.max(1, Math.round((unlockUtcMs - startUtcMs) / DAY_MS))

  const rawDays = Math.max(1, Math.round(runwayDays))
  const daysUntilDueDate =
    options?.rawDaysToDueDate ??
    Math.max(1, Math.round((dueUtcMs - startUtcMs) / DAY_MS) || rawDays + 30)
  const premiumPct = productOption === 'RENT_PROTEC' ? (options?.insurancePremiumPct ?? 2.0) : 0
  const liveSpreadDecimal =
    (Math.max(RENT_PROTEC_DEFAULT_ARM_GROSS_PCT, annualRatePct + 6.55) - annualRatePct) / 100
  const liveTargetCostDecimal =
    premiumPct > 0 ? premiumPct / 100 + RENT_PROTEC_BUFFER_DECIMAL : RENT_PROTEC_DEFAULT_TARGET_COST_DECIMAL
  const rpEligibility = assessRentProtecEligibility({
    rawDaysToDueDate: daysUntilDueDate,
    spreadRateDecimal: liveSpreadDecimal,
    targetCostDecimal: liveTargetCostDecimal,
    minMonths: minRentProtecMonths,
  })
  const isRentProtecEligible = rpEligibility.eligible

  const annualRateDecimal = annualRatePct / 100
  const dailyRate = getEffectiveDailyRate(annualRateDecimal)

  const minimumInitialDepositPct =
    productOption === 'RENT_PROTEC' ? rpEligibility.activationThresholdPct : 0
  const requiredInitialDepositNaira =
    productOption === 'RENT_PROTEC'
      ? Math.round(targetRentNaira * (minimumInitialDepositPct / 100))
      : 0
  const effectiveInitialNaira =
    planPattern === 'INITIAL_DEPOSIT'
      ? productOption === 'RENT_PROTEC'
        ? Math.max(initialSavedNaira, requiredInitialDepositNaira)
        : initialSavedNaira > 0
          ? initialSavedNaira
          : 0
      : initialSavedNaira > 0
        ? initialSavedNaira
        : 0

  const maxAvailableDatesMs = buildScheduledDepositDatesUtc({
    startMs: startUtcMs,
    unlockMs: unlockUtcMs,
    cadence,
    paydayDayOfMonth: options?.paydayDayOfMonth ?? 28,
    maxMonths,
  })
  const scheduledDatesMs =
    options?.targetSavingMonths && options.targetSavingMonths > 0
      ? buildScheduledDepositDatesUtc({
          startMs: startUtcMs,
          unlockMs: unlockUtcMs,
          cadence,
          paydayDayOfMonth: options?.paydayDayOfMonth ?? 28,
          maxMonths,
          targetSavingMonths: options.targetSavingMonths,
        })
      : maxAvailableDatesMs
  const numberOfPayments = scheduledDatesMs.length
  const maxAvailableMonths = maxAvailableDatesMs.length
  const lastScheduledDepositDate =
    scheduledDatesMs.length > 0
      ? new Date(scheduledDatesMs[scheduledDatesMs.length - 1]!).toISOString().split('T')[0]
      : null
  const monthsRemaining =
    cadence === 'MONTHLY'
      ? numberOfPayments
      : Math.min(maxMonths, Math.max(1, Math.floor(activeCompoundingDays / 30)))

  const daysToUnlockPerPayment = scheduledDatesMs.map((depMs) =>
    Math.max(0, Math.round((unlockUtcMs - depMs) / DAY_MS)),
  )

  const fvInitial = effectiveInitialNaira * Math.pow(1 + dailyRate, activeCompoundingDays)
  const deficit = Math.max(0, targetRentNaira - fvInitial)

  let schedule: number[] = []
  let stepIncrementNaira = 0

  if (planPattern === 'STEP_UP') {
    let sumDiscount = 0
    let sumIndexDiscount = 0
    for (let i = 0; i < numberOfPayments; i++) {
      const discountFactor = Math.pow(1 + dailyRate, daysToUnlockPerPayment[i] ?? 0)
      sumDiscount += discountFactor
      sumIndexDiscount += i * discountFactor
    }

    let startNaira = 0
    if (options?.customStepStartNaira !== undefined && options.customStepStartNaira >= 0) {
      startNaira = Math.round(options.customStepStartNaira)
      const rem = Math.max(0, deficit - startNaira * sumDiscount)
      stepIncrementNaira = sumIndexDiscount > 0 ? Math.ceil(rem / sumIndexDiscount) : 0
    } else if (options?.customStepIncrementNaira !== undefined && options.customStepIncrementNaira >= 0) {
      stepIncrementNaira = Math.round(options.customStepIncrementNaira)
      const rem = Math.max(0, deficit - stepIncrementNaira * sumIndexDiscount)
      startNaira = sumDiscount > 0 ? Math.ceil(rem / sumDiscount) : 0
    } else {
      const equalAmt = sumDiscount > 0 ? deficit / sumDiscount : deficit
      startNaira =
        numberOfPayments > 1
          ? Math.max(5_000, Math.round((equalAmt * 0.6) / 5_000) * 5_000)
          : Math.ceil(equalAmt)
      const rem = Math.max(0, deficit - startNaira * sumDiscount)
      stepIncrementNaira = sumIndexDiscount > 0 ? Math.ceil(rem / sumIndexDiscount) : 0
    }

    for (let i = 0; i < numberOfPayments; i++) {
      schedule.push(Math.max(0, startNaira + i * stepIncrementNaira))
    }
  } else {
    const weights: number[] = []
    for (let i = 1; i <= numberOfPayments; i++) {
      if (planPattern === 'ACCELERATED') {
        const taperFactor = cadence === 'WEEKLY' ? 0.015 : 0.06
        weights.push(Math.max(0.4, 1 - taperFactor * (i - 1)))
      } else {
        weights.push(1)
      }
    }

    let denominator = 0
    for (let i = 0; i < numberOfPayments; i++) {
      denominator += weights[i] * Math.pow(1 + dailyRate, daysToUnlockPerPayment[i] ?? 0)
    }

    const basePayment = deficit > 0 && denominator > 0 ? Math.ceil(deficit / denominator) : 0
    schedule = weights.map((w) => Math.max(0, Math.ceil(basePayment * w)))
  }

  const periodicDepositNaira = schedule[0] ?? 0
  const lastPeriodDepositNaira = schedule[schedule.length - 1] ?? 0
  const totalPeriodicContributionNaira = schedule.reduce((sum, p) => sum + p, 0)
  const totalTenantContributionNaira = effectiveInitialNaira + totalPeriodicContributionNaira

  let futureValue = fvInitial
  for (let i = 0; i < numberOfPayments; i++) {
    futureValue += (schedule[i] ?? 0) * Math.pow(1 + dailyRate, daysToUnlockPerPayment[i] ?? 0)
  }
  const projectedYieldNaira = Math.max(0, Math.round(futureValue - totalTenantContributionNaira))
  const rentDiscountPct =
    targetRentNaira > 0
      ? Math.round((projectedYieldNaira / targetRentNaira) * 1000) / 10
      : 0

  return {
    cadence,
    productOption,
    planPattern,
    monthsRemaining,
    activeCompoundingDays,
    dailyRate,
    isRentProtecEligible,
    requiredInitialDepositNaira: effectiveInitialNaira,
    minimumInitialDepositNaira: requiredInitialDepositNaira,
    minimumInitialDepositPct,
    periodicDepositNaira,
    firstPeriodDepositNaira: periodicDepositNaira,
    lastPeriodDepositNaira,
    stepIncrementNaira,
    numberOfPayments,
    maxAvailableMonths,
    lastScheduledDepositDate,
    totalTenantContributionNaira,
    projectedYieldNaira,
    rentDiscountPct,
  }
}

export async function disburseEmergencyAdvance(
  vaultId: string,
  payload: DisburseAdvancePayload,
): Promise<EmergencyAdvanceResultData> {
  const res = await request<{ status: string; data: EmergencyAdvanceResultData }>(
    `/rent-vaults/${vaultId}/advance/disburse`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export async function executeLandlordSettlement(
  vaultId: string,
  payload: ExecuteSettlementPayload,
): Promise<SettlementResultData> {
  const res = await request<{ status: string; data: SettlementResultData }>(
    `/rent-vaults/${vaultId}/settlement/execute`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export interface WithdrawalDestinationBankPayload {
  destination_bank_code: string
  destination_bank_name?: string
  destination_account_number: string
  destination_account_name?: string
}

export interface WithdrawMaturedPayload extends Partial<WithdrawalDestinationBankPayload> {
  reason?: string
}

export async function getBreakoutPreview(vaultId: string): Promise<BreakoutPreviewData> {
  const res = await request<{ status: string; data: BreakoutPreviewData }>(
    `/rent-vaults/${vaultId}/breakout/preview`,
    {
      method: 'GET',
    },
  )
  return res.data
}

export async function breakoutRentVault(
  vaultId: string,
  payload?: Partial<WithdrawalDestinationBankPayload>,
): Promise<BreakoutResultData> {
  const res = await request<{ status: string; data: BreakoutResultData }>(
    `/rent-vaults/${vaultId}/breakout`,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  )
  return res.data
}

export async function withdrawMaturedRentVault(
  vaultId: string,
  payloadOrReason?: string | WithdrawMaturedPayload,
): Promise<MaturedWithdrawalResultData> {
  const bodyObj: WithdrawMaturedPayload =
    typeof payloadOrReason === 'string'
      ? { reason: payloadOrReason }
      : payloadOrReason || {}
  const res = await request<{ status: string; data: MaturedWithdrawalResultData }>(
    `/rent-vaults/${vaultId}/withdraw-matured`,
    {
      method: 'POST',
      body: JSON.stringify(bodyObj),
    },
  )
  return res.data
}

export async function simulateVaultDeposit(
  accountNumber: string,
  amountKobo: number,
  depositKind?: 'MONTHLY' | 'EXTRA_TOPUP' | 'INITIAL_DEPOSIT',
) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Simulated deposits are only available in non-production environments.')
  }
  const res = await request<{
    status: string
    reference?: string
    arm_job_id?: string | null
    arm_job_status?: string | null
  }>('/rent-vaults/simulate-deposit', {
    method: 'POST',
    body: JSON.stringify({
      account_number: accountNumber,
      amount_kobo: amountKobo,
      ...(depositKind ? { deposit_kind: depositKind } : {}),
    }),
  })
  return res
}

export interface OnboardInvestorPayload {
  bvn?: string
  nin?: string
  means_of_id_type: MeansOfIdentificationType
  means_of_id_number?: string
  means_of_id_issue_date?: string
  means_of_id_expiry_date?: string
  means_of_id_doc_key: string
  means_of_id_mime_type?: string
  means_of_id_file_name?: string
  residential_address_number: string
  residential_street: string
  residential_town: string
  residential_state: string
  utility_bill_issue_date?: string
  utility_bill_doc_key: string
  utility_bill_mime_type?: string
  utility_bill_file_name?: string
  consent_accepted: boolean
  terms_version?: string
  consent_doc_version?: string
  mothers_maiden_name: string
  occupation: string
  source_of_funds: 'Salary' | 'Business' | 'Savings' | 'Investment'
  income_range?: string
  next_of_kin_name: string
  next_of_kin_relationship: string
  next_of_kin_phone: string
  next_of_kin_email?: string
  next_of_kin_address?: string
  settlement_bank_code?: string
  settlement_account_number?: string
  settlement_account_name?: string
  settlement_bank_name?: string
  target_amount?: number
  rent_due_date?: string
  cadence?: SavingsCadence
  product_option?: SavingsProductOption
  lock_mode?: SavingsLockMode
  plan_pattern?: SavingsPlanPattern
  initial_deposit_kobo?: number
  planned_monthly_deposit_kobo?: number
  payday_day_of_month?: number
  target_saving_months?: number
}

export async function uploadSavingsKycDocument(
  kind: SavingsKycDocumentKind,
  file: File,
): Promise<UploadedKycDocument> {
  const formData = new FormData()
  formData.append('kind', kind)
  formData.append('fileName', file.name)
  formData.append('file', file)

  const res = await request<{ status: string; data: UploadedKycDocument }>(
    '/rent-vaults/kyc/upload-document',
    {
      method: 'POST',
      body: formData,
    },
  )
  return res.data
}

export function getSavingsConsentDocumentUrl(): string {
  const apiRoot =
    process.env.NEXT_PUBLIC_API_URL ||
    (typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '')
  return `${apiRoot.replace(/\/$/, '')}/rent-vaults/consent-document`
}

export async function getSavingsOnboardingPrefill(): Promise<SavingsOnboardingPrefillData> {
  const res = await request<{ status: string; data: SavingsOnboardingPrefillData }>(
    '/rent-vaults/prefill',
    {
      method: 'GET',
    },
  )
  return res.data
}

export async function verifyRentVaultFunding(): Promise<{
  detected: boolean
  newly_reconciled: number
  current_balance_kobo: number
}> {
  const res = await request<{
    status: string
    data: { detected: boolean; newly_reconciled: number; current_balance_kobo: number }
  }>('/rent-vaults/me/verify-funding', {
    method: 'POST',
  })
  return res.data
}

export async function onboardSavingsInvestor(
  payload: OnboardInvestorPayload,
): Promise<OnboardInvestorData> {
  const res = await request<{ status: string; message: string; data: OnboardInvestorData }>(
    '/rent-vaults/onboard-investor',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export interface SavingsInterestCampaignSummary {
  code: string
  name?: string
  reward_amount_ngn: number
  can_win_cashback: boolean
  slots_remaining: number
}

export interface SavingsInterestStatusData {
  has_indicated_interest: boolean
  grant_status: 'RESERVED' | 'CREDITED' | 'WAITLISTED' | 'REVERSED' | null
  allocated_amount_ngn: number
  reference: string | null
  claimed_at: string | null
  campaign: SavingsInterestCampaignSummary
}

export interface IndicateSavingsInterestResult extends SavingsInterestStatusData {
  already_claimed: boolean
  won_cashback: boolean
}

export async function getSavingsInterestStatus(): Promise<SavingsInterestStatusData> {
  const res = await request<{ status: string; data: SavingsInterestStatusData }>(
    '/rent-vaults/interest/status',
    {
      method: 'GET',
    },
  )
  return res.data
}

export async function indicateSavingsInterest(
  source?: string,
): Promise<IndicateSavingsInterestResult> {
  const res = await request<{ status: string; data: IndicateSavingsInterestResult }>(
    '/rent-vaults/interest',
    {
      method: 'POST',
      body: JSON.stringify(source ? { source } : {}),
    },
  )
  return res.data
}
