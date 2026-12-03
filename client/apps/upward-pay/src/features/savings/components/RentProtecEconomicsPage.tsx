'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
} from 'lucide-react'
import { UpwardLogo } from '@/components/PoweredByUpward'
import { usePlatformRates } from '@/features/payments/hooks/usePlatformRates'
import { addDaysToIso, formatNaira } from '../utils/savingsFormulaEngine'
import {
  buildHorizonSensitivityMatrix,
  simulateRentProtecScenario,
  type AxaTimingMode,
  type EconomicsBehaviorMode,
} from '../utils/rentProtecEconomicsEngine'
import '../styles/savings-engine.css'
import '../styles/rent-protec-economics.css'

const DEFAULT_START_ISO = '2026-12-01'

const economicsFormSchema = z.object({
  targetRentNaira: z.number().min(100_000).max(50_000_000),
  monthsToDueDate: z.number().min(2).max(12),
  startDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rentDueDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetSavingMonths: z.number().min(0).max(11),
  armGrossAnnualRatePct: z.number().min(8).max(25),
  rentProtecAnnualRatePct: z.number().min(5).max(15),
  insurancePremiumPct: z.number().min(0.5).max(5),
  useCustomUpfront: z.boolean(),
  customUpfrontPct: z.number().min(20).max(90),
  axaTiming: z.enum(['UPFRONT_ON_ACTIVATION', 'T_MINUS_6_MONTHS']),
  behavior: z.enum([
    'FULL_PLAN',
    'EARLY_EXIT_90',
    'EARLY_EXIT_180',
    'UNDER_FUNDED',
    'GHOST_UNBOUND',
  ]),
})

type EconomicsFormValues = z.infer<typeof economicsFormSchema>

const DEFAULT_VALUES: EconomicsFormValues = {
  targetRentNaira: 2_000_000,
  monthsToDueDate: 10,
  startDateIso: DEFAULT_START_ISO,
  rentDueDateIso: addDaysToIso(DEFAULT_START_ISO, 300),
  targetSavingMonths: 0,
  armGrossAnnualRatePct: 16.55,
  rentProtecAnnualRatePct: 10.0,
  insurancePremiumPct: 2.0,
  useCustomUpfront: false,
  customUpfrontPct: 25,
  axaTiming: 'UPFRONT_ON_ACTIVATION',
  behavior: 'FULL_PLAN',
}

const PRESETS: Array<{ id: string; label: string; values: Partial<EconomicsFormValues> }> = [
  {
    id: 'rp-10m',
    label: '10m Plan (20% Start)',
    values: { monthsToDueDate: 10, behavior: 'FULL_PLAN', useCustomUpfront: false, armGrossAnnualRatePct: 16.55 },
  },
  {
    id: 'rp-7m',
    label: '7m Plan (51.7% Start)',
    values: { monthsToDueDate: 7, behavior: 'FULL_PLAN', useCustomUpfront: false, armGrossAnnualRatePct: 16.55 },
  },
  {
    id: 'rp-6m-blocked',
    label: '6m Stress Guard',
    values: { monthsToDueDate: 6, behavior: 'FULL_PLAN', useCustomUpfront: false, armGrossAnnualRatePct: 16.55 },
  },
  {
    id: 'rp-exit90',
    label: 'Stops Early (Day 90)',
    values: { monthsToDueDate: 10, behavior: 'EARLY_EXIT_90', useCustomUpfront: false },
  },
]

const SIMPLE_SCENARIOS: Array<{
  id: 'FULL' | 'EARLY_EXIT' | 'STOP_AFTER_START' | 'BELOW_MIN'
  title: string
  behavior: EconomicsBehaviorMode
}> = [
  { id: 'FULL', title: 'Full Plan', behavior: 'FULL_PLAN' },
  { id: 'EARLY_EXIT', title: 'Early Exit', behavior: 'EARLY_EXIT_90' },
  { id: 'STOP_AFTER_START', title: 'Stops Saving', behavior: 'UNDER_FUNDED' },
  { id: 'BELOW_MIN', title: 'Below Floor', behavior: 'GHOST_UNBOUND' },
]

export function RentProtecEconomicsPage() {
  const { rates: platformRates } = usePlatformRates()
  const [activePreset, setActivePreset] = useState<string>('rp-10m')
  const [activeTab, setActiveTab] = useState<'overview' | 'matrix' | 'axa'>('overview')
  const [showCustomDates, setShowCustomDates] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showFormulas, setShowFormulas] = useState(false)

  const { control, setValue, reset } = useForm<EconomicsFormValues>({
    resolver: zodResolver(economicsFormSchema),
    defaultValues: DEFAULT_VALUES,
  })

  const watched = useWatch({ control })
  const values: EconomicsFormValues = useMemo(
    () => ({
      ...DEFAULT_VALUES,
      ...watched,
    }),
    [watched],
  )

  const sim = useMemo(
    () =>
      simulateRentProtecScenario({
        targetRentNaira: values.targetRentNaira,
        monthsToDueDate: values.monthsToDueDate,
        startDateIso: values.startDateIso,
        rentDueDateIso: values.rentDueDateIso,
        targetSavingMonths: values.targetSavingMonths > 0 ? values.targetSavingMonths : null,
        armGrossAnnualRatePct: values.armGrossAnnualRatePct,
        rentProtecAnnualRatePct: values.rentProtecAnnualRatePct,
        fullLockAnnualRatePct: platformRates.savingsAnnualRatePct,
        insurancePremiumPct: values.insurancePremiumPct,
        withdrawalFeeRatePct: platformRates.withdrawalFeeRatePct,
        customUpfrontPct: values.useCustomUpfront ? values.customUpfrontPct : null,
        axaTiming: values.axaTiming,
        behavior: values.behavior,
      }),
    [values, platformRates.savingsAnnualRatePct, platformRates.withdrawalFeeRatePct],
  )

  const selectMonthsToDueDate = (months: number) => {
    const startIso = values.startDateIso || DEFAULT_START_ISO
    setValue('monthsToDueDate', months)
    setValue('rentDueDateIso', addDaysToIso(startIso, months * 30))
    setValue('targetSavingMonths', 0)
  }

  const effectiveFinishMonths =
    values.targetSavingMonths > 0 && values.targetSavingMonths <= sim.maxMonthlyDeposits
      ? values.targetSavingMonths
      : 0

  const matrix = useMemo(
    () =>
      buildHorizonSensitivityMatrix({
        targetRentNaira: values.targetRentNaira,
        armGrossAnnualRatePct: values.armGrossAnnualRatePct,
        rentProtecAnnualRatePct: values.rentProtecAnnualRatePct,
        fullLockAnnualRatePct: platformRates.savingsAnnualRatePct,
        insurancePremiumPct: values.insurancePremiumPct,
      }),
    [
      values.targetRentNaira,
      values.armGrossAnnualRatePct,
      values.rentProtecAnnualRatePct,
      values.insurancePremiumPct,
      platformRates.savingsAnnualRatePct,
    ],
  )

  const activeMatrixRow =
    matrix.find((r) => r.monthsToDueDate === sim.monthsToDueDate) ?? matrix[4]

  const spreadPctOfPremium =
    sim.premiumBookedNaira > 0
      ? Math.min(100, (sim.spreadRecoveredNaira / sim.premiumBookedNaira) * 100)
      : 100
  const offsetPctOfPremium =
    sim.premiumBookedNaira > 0
      ? Math.min(
          100 - spreadPctOfPremium,
          (sim.exitOrMaturityOffsetNaira / sim.premiumBookedNaira) * 100,
        )
      : 0

  const spreadRatePct = Number(
    (values.armGrossAnnualRatePct - values.rentProtecAnnualRatePct).toFixed(2),
  )

  const selectedSimpleScenario =
    values.behavior === 'EARLY_EXIT_90' || values.behavior === 'EARLY_EXIT_180'
      ? 'EARLY_EXIT'
      : values.behavior === 'UNDER_FUNDED'
        ? 'STOP_AFTER_START'
        : values.behavior === 'GHOST_UNBOUND'
          ? 'BELOW_MIN'
          : 'FULL'

  return (
    <div className="savings-engine">
      {/* Unified Header Switcher across Monthly / Daily / Rent Protec */}
      <header className="savings-engine__topbar">
        <div className="savings-engine__topbar-inner">
          <div className="savings-engine__topbar-left">
            <Link href="/" className="savings-engine__brand">
              <UpwardLogo size={24} color="var(--clay)" />
              <span>Upward</span>
            </Link>

            <nav className="savings-engine__mode-nav" aria-label="Savings engines">
              <Link href="/savings-engine" className="savings-engine__mode-link">
                Monthly
              </Link>
              <Link href="/savings-engine/daily" className="savings-engine__mode-link">
                Daily
              </Link>
              <Link
                href="/savings-engine/rent-protec"
                className="savings-engine__mode-link savings-engine__mode-link--active"
                aria-current="page"
              >
                Rent Protec
              </Link>
            </nav>
          </div>

          <div className="savings-engine__topbar-actions">
            <button
              type="button"
              className="savings-engine__btn savings-engine__btn--ghost"
              onClick={() => {
                setActivePreset('rp-10m')
                reset(DEFAULT_VALUES)
              }}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
            <Link
              href="/dashboard/savings"
              className="savings-engine__btn savings-engine__btn--primary"
            >
              <span>Open App</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main className="savings-engine__container">
        <section className="savings-engine__hero">
          <div>
            <div className="savings-engine__hero-badge">
              <ShieldCheck size={12} />
              <span>Rent Protec Economics</span>
            </div>
            <h1 className="savings-engine__title">How Rent Protec Pays for Itself</h1>
            <p className="savings-engine__subtitle">
              Tenants earn {values.rentProtecAnnualRatePct}% p.a. with rent protection—while ARM
              interest spread covers the {values.insurancePremiumPct}% insurance fee at ₦0 loss risk.
            </p>
          </div>

          <div className="savings-engine__presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`savings-engine__preset ${
                  activePreset === preset.id ? 'savings-engine__preset--active' : ''
                }`}
                onClick={() => {
                  setActivePreset(preset.id)
                  const nextMonths = preset.values.monthsToDueDate ?? DEFAULT_VALUES.monthsToDueDate
                  reset({
                    ...DEFAULT_VALUES,
                    ...preset.values,
                    rentDueDateIso: addDaysToIso(DEFAULT_START_ISO, nextMonths * 30),
                  })
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </section>

        <div className="rp-econ__grid">
          {/* Left Controls: 3 clean choices + collapsed specialist settings */}
          <aside className="rp-econ__panel">
            <h2 className="rp-econ__panel-title">
              <SlidersHorizontal size={16} color="var(--clay)" />
              <span>Plan Setup</span>
            </h2>

            {/* 1. Annual Rent */}
            <div className="rp-econ__field">
              <div className="rp-econ__label-row">
                <label className="rp-econ__label" htmlFor="rp-rent">
                  Annual Rent
                </label>
                <span className="rp-econ__value-pill">{formatNaira(values.targetRentNaira)}</span>
              </div>
              <div className="rp-econ__quick-chips">
                {[1_000_000, 2_000_000, 5_000_000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`rp-econ__chip ${
                      values.targetRentNaira === amt ? 'rp-econ__chip--active' : ''
                    }`}
                    onClick={() => setValue('targetRentNaira', amt)}
                  >
                    ₦{amt / 1_000_000}M
                  </button>
                ))}
              </div>
              <input
                id="rp-rent"
                type="range"
                className="rp-econ__range"
                min={500_000}
                max={10_000_000}
                step={250_000}
                value={values.targetRentNaira}
                onChange={(e) => setValue('targetRentNaira', Number(e.target.value))}
              />
              <div className="rp-econ__range-ticks">
                <span>₦500k</span>
                <span>₦5M</span>
                <span>₦10M</span>
              </div>
            </div>

            {/* 2. Timeline & Saving Months */}
            <div className="rp-econ__field">
              <div className="rp-econ__label-row">
                <span className="rp-econ__label">Months Until Rent</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="rp-econ__value-pill">{sim.activeCompoundingDays}d active</span>
                  <button
                    type="button"
                    onClick={() => setShowCustomDates((prev) => !prev)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--clay)',
                      fontSize: 11.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    {showCustomDates ? 'Hide dates' : 'Dates'}
                  </button>
                </div>
              </div>

              <div className="rp-econ__months-grid">
                {matrix.map((opt) => (
                  <button
                    key={opt.monthsToDueDate}
                    type="button"
                    className={`rp-econ__month-btn ${
                      sim.monthsToDueDate === opt.monthsToDueDate
                        ? 'rp-econ__month-btn--active'
                        : ''
                    }`}
                    onClick={() => {
                      setActivePreset('')
                      selectMonthsToDueDate(opt.monthsToDueDate)
                    }}
                  >
                    <strong>{opt.monthsToDueDate}m</strong>
                    <span>{opt.isEligible ? `${opt.minUpfrontPct}%` : 'Blocked'}</span>
                  </button>
                ))}
              </div>

              {showCustomDates && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <div>
                    <label
                      htmlFor="rp-start-date"
                      style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}
                    >
                      Start Date
                    </label>
                    <input
                      id="rp-start-date"
                      type="date"
                      className="savings-engine__date-input"
                      value={values.startDateIso}
                      onChange={(e) => {
                        if (!e.target.value) return
                        setActivePreset('')
                        setValue('startDateIso', e.target.value)
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="rp-rent-date"
                      style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}
                    >
                      Rent Due Date
                    </label>
                    <input
                      id="rp-rent-date"
                      type="date"
                      className="savings-engine__date-input"
                      value={values.rentDueDateIso}
                      onChange={(e) => {
                        if (!e.target.value) return
                        setActivePreset('')
                        setValue('rentDueDateIso', e.target.value)
                      }}
                    />
                  </div>
                </div>
              )}

              {sim.maxMonthlyDeposits > 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginTop: 10,
                  }}
                >
                  <label className="rp-econ__label" htmlFor="rp-finish-months" style={{ whiteSpace: 'nowrap' }}>
                    Reach target faster
                  </label>
                  <select
                    id="rp-finish-months"
                    className="savings-engine__date-input"
                    style={{ width: 'auto', minWidth: 96 }}
                    value={effectiveFinishMonths || sim.maxMonthlyDeposits}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setValue(
                        'targetSavingMonths',
                        val > 0 && val < sim.maxMonthlyDeposits ? val : 0,
                      )
                    }}
                  >
                    {Array.from(
                      { length: sim.maxMonthlyDeposits },
                      (_, idx) => sim.maxMonthlyDeposits - idx,
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m} {m === 1 ? 'month' : 'months'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 3. Customer Scenario (Compact 2x2 Grid) */}
            <div className="rp-econ__field">
              <div className="rp-econ__label-row">
                <span className="rp-econ__label">Scenario</span>
              </div>
              <div className="rp-econ__segmented">
                {SIMPLE_SCENARIOS.map((item) => {
                  const isActive = selectedSimpleScenario === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`rp-econ__seg-btn ${
                        isActive ? 'rp-econ__seg-btn--active' : ''
                      }`}
                      onClick={() => setValue('behavior', item.behavior)}
                    >
                      {item.title}
                    </button>
                  )
                })}
              </div>

              {selectedSimpleScenario === 'EARLY_EXIT' && (
                <div className="rp-econ__segmented" style={{ marginTop: 8 }}>
                  {[
                    { id: 'EARLY_EXIT_90' as const, label: 'Exit @ Day 90' },
                    { id: 'EARLY_EXIT_180' as const, label: 'Exit @ Day 180' },
                  ].map((exitOpt) => (
                    <button
                      key={exitOpt.id}
                      type="button"
                      className={`rp-econ__seg-btn ${
                        values.behavior === exitOpt.id ? 'rp-econ__seg-btn--active' : ''
                      }`}
                      onClick={() => setValue('behavior', exitOpt.id)}
                    >
                      {exitOpt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Collapsible Specialist Settings */}
            <div className="rp-econ__field">
              <button
                type="button"
                className="rp-econ__accordion-btn"
                onClick={() => setShowAdvanced((prev) => !prev)}
                aria-expanded={showAdvanced}
              >
                <span>Rates &amp; AXA Timing</span>
                {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showAdvanced && (
                <div className="rp-econ__advanced">
                  <div>
                    <div className="rp-econ__label-row">
                      <label className="rp-econ__label" htmlFor="rp-arm-rate">
                        ARM Yield (p.a.)
                      </label>
                      <span className="rp-econ__value-pill">
                        {values.armGrossAnnualRatePct.toFixed(2)}%
                      </span>
                    </div>
                    <input
                      id="rp-arm-rate"
                      type="range"
                      className="rp-econ__range"
                      min={9}
                      max={22}
                      step={0.05}
                      value={values.armGrossAnnualRatePct}
                      onChange={(e) => setValue('armGrossAnnualRatePct', Number(e.target.value))}
                    />
                    <div className="rp-econ__range-ticks">
                      <span>9% stress</span>
                      <span>16.55%</span>
                      <span>22%</span>
                    </div>
                  </div>

                  <div>
                    <div className="rp-econ__label-row">
                      <span className="rp-econ__label">When Upward Pays AXA</span>
                    </div>
                    <div className="rp-econ__segmented">
                      {(
                        [
                          { id: 'UPFRONT_ON_ACTIVATION', label: 'Day 1 (Upfront)' },
                          { id: 'T_MINUS_6_MONTHS', label: '6m Before Due' },
                        ] as Array<{ id: AxaTimingMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rp-econ__seg-btn ${
                            values.axaTiming === opt.id ? 'rp-econ__seg-btn--active' : ''
                          }`}
                          onClick={() => setValue('axaTiming', opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="rp-econ__label-row">
                      <label className="rp-econ__label" htmlFor="rp-upfront-toggle">
                        Custom Upfront Deposit
                      </label>
                      <label
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          display: 'inline-flex',
                          gap: 5,
                          alignItems: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          id="rp-upfront-toggle"
                          type="checkbox"
                          checked={values.useCustomUpfront}
                          onChange={(e) => {
                            setValue('useCustomUpfront', e.target.checked)
                            if (e.target.checked) {
                              setValue(
                                'customUpfrontPct',
                                Math.max(sim.formulaMinUpfrontPct, values.customUpfrontPct),
                              )
                            }
                          }}
                        />
                        <span>{sim.appliedUpfrontPct}%</span>
                      </label>
                    </div>
                    {values.useCustomUpfront && (
                      <input
                        type="range"
                        className="rp-econ__range"
                        min={sim.formulaMinUpfrontPct}
                        max={80}
                        step={1}
                        value={Math.max(sim.formulaMinUpfrontPct, values.customUpfrontPct)}
                        onChange={(e) => setValue('customUpfrontPct', Number(e.target.value))}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* Right Panel: 3 Simple Summary Cards + 3 Clean Views */}
          <div>
            <div className="rp-econ__kpi-grid">
              <div className="rp-econ__kpi rp-econ__kpi--highlight">
                <div className="rp-econ__kpi-label">Tenant Starts With</div>
                <div className="rp-econ__kpi-val">
                  {formatNaira(sim.upfrontDepositNaira)} ({sim.appliedUpfrontPct}%)
                </div>
                <div className="rp-econ__kpi-sub">
                  {sim.coverageActivated
                    ? `Then ${formatNaira(sim.monthlyDepositNaira)}/mo × ${sim.numMonthlyDeposits} months`
                    : 'Below minimum upfront — cover stays off'}
                </div>
              </div>

              <div className="rp-econ__kpi">
                <div className="rp-econ__kpi-label">2% AXA Cover ({formatNaira(sim.premiumBookedNaira)})</div>
                <div
                  className={`rp-econ__kpi-val ${
                    sim.isNegativeSpread
                      ? 'rp-econ__kpi-val--danger'
                      : sim.coverageActivated
                        ? 'rp-econ__kpi-val--positive'
                        : ''
                  }`}
                >
                  {sim.coverageActivated
                    ? sim.breakevenDay !== null
                      ? `Paid by Day ${sim.breakevenDay}`
                      : '100% Covered'
                    : 'Not Activated'}
                </div>
                <div className="rp-econ__kpi-sub">
                  {formatNaira(sim.totalSpreadNaira)} earned from {spreadRatePct}% ARM spread
                </div>
              </div>

              <div className="rp-econ__kpi">
                <div className="rp-econ__kpi-label">Upward Cash Net &amp; Carry</div>
                <div
                  className={`rp-econ__kpi-val ${
                    sim.netMarginBeforeCarryNaira >= 0
                      ? 'rp-econ__kpi-val--positive'
                      : 'rp-econ__kpi-val--danger'
                  }`}
                >
                  {sim.netMarginBeforeCarryNaira >= 0 ? '+' : ''}
                  {formatNaira(sim.netMarginBeforeCarryNaira)} cash
                </div>
                <div className="rp-econ__kpi-sub">
                  <strong>{formatNaira(sim.upwardLossNaira)} loss risk</strong> &middot;{' '}
                  {sim.netMarginAfterCarryNaira >= 0 ? '+' : ''}
                  {formatNaira(sim.netMarginAfterCarryNaira)} after{' '}
                  {formatNaira(sim.axaCarryCostNaira)} AXA carry
                </div>
              </div>
            </div>

            {!sim.isEligible && (
              <div className="rp-econ__callout" style={{ marginBottom: 14, marginTop: 0 }}>
                <AlertTriangle size={18} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Auto-Blocked for Upward Safety:</strong>{' '}
                  {sim.ineligibilityReason ||
                    `This combination requires ${sim.rawFormulaPct}% upfront (>60% ceiling) or lacks >=2.5% yield spread.`}
                </span>
              </div>
            )}

            {sim.isNegativeSpread && sim.isEligible && (
              <div className="rp-econ__callout" style={{ marginBottom: 14, marginTop: 0 }}>
                <AlertTriangle size={18} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Low ARM Yield Stress Test:</strong> At {values.armGrossAnnualRatePct.toFixed(2)}%,
                  ARM earns less than the {values.rentProtecAnnualRatePct}% tenant rate, creating a temporary
                  subsidy instead of positive spread.
                </span>
              </div>
            )}

            <div className="rp-econ__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'overview'}
                className={`rp-econ__tab ${activeTab === 'overview' ? 'rp-econ__tab--active' : ''}`}
                onClick={() => setActiveTab('overview')}
              >
                <ShieldCheck size={14} />
                <span>How It Works</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'matrix'}
                className={`rp-econ__tab ${activeTab === 'matrix' ? 'rp-econ__tab--active' : ''}`}
                onClick={() => setActiveTab('matrix')}
              >
                <Table2 size={14} />
                <span>6&ndash;11m Comparison</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'axa'}
                className={`rp-econ__tab ${activeTab === 'axa' ? 'rp-econ__tab--active' : ''}`}
                onClick={() => setActiveTab('axa')}
              >
                <Clock size={14} />
                <span>AXA Payment Timing</span>
              </button>
            </div>

            {/* Tab 1: Plain-English Flow + Simple Breakdown */}
            {activeTab === 'overview' && (
              <section className="rp-econ__panel">
                <div className="rp-econ__steps">
                  <div className="rp-econ__step">
                    <span className="rp-econ__step-num">1</span>
                    <div className="rp-econ__step-title">
                      Tenant Starts ({sim.formulaMinUpfrontPct}% Min)
                    </div>
                    <p className="rp-econ__step-desc">
                      Plans unlock 30 days before rent is due ({sim.activeCompoundingDays} earning days).
                      Shorter plans need a higher starting deposit ({sim.formulaMinUpfrontPct}%).
                    </p>
                  </div>

                  <div className="rp-econ__step">
                    <span className="rp-econ__step-num">2</span>
                    <div className="rp-econ__step-title">ARM Spread Pays AXA</div>
                    <p className="rp-econ__step-desc">
                      Funds earn {values.armGrossAnnualRatePct.toFixed(2)}% in ARM. Tenant gets{' '}
                      {values.rentProtecAnnualRatePct}%; Upward uses the {spreadRatePct}% difference
                      to pay AXA&apos;s {values.insurancePremiumPct}% fee internally.
                    </p>
                  </div>

                  <div className="rp-econ__step">
                    <span className="rp-econ__step-num">3</span>
                    <div className="rp-econ__step-title">₦0 Loss Protection</div>
                    <p className="rp-econ__step-desc">
                      Cover turns on only at {sim.formulaMinUpfrontPct}%+. If a tenant exits or stops
                      early, unpaid cover cost is settled from accrued yield first.
                    </p>
                  </div>
                </div>

                {/* Simple Recovery Progress Meter */}
                <div className="rp-econ__meter-box">
                  <div className="rp-econ__meter-head">
                    <span>How AXA&apos;s {formatNaira(sim.premiumBookedNaira)} Premium Is Covered</span>
                    <span className="rp-econ__badge rp-econ__badge--green">
                      <CheckCircle2 size={12} />
                      <span>{sim.coverageActivated ? '₦0 Loss Risk' : 'Insurance Inactive (₦0 Cost)'}</span>
                    </span>
                  </div>
                  <div className="rp-econ__meter-bar">
                    <div
                      className="rp-econ__meter-seg--spread"
                      style={{ width: `${spreadPctOfPremium}%` }}
                    />
                    <div
                      className="rp-econ__meter-seg--offset"
                      style={{ width: `${offsetPctOfPremium}%` }}
                    />
                  </div>
                  <div className="rp-econ__meter-legend">
                    <span>
                      <strong style={{ color: '#059669' }}>From ARM Yield Spread:</strong>{' '}
                      {formatNaira(sim.spreadRecoveredNaira)} ({Math.round(spreadPctOfPremium)}%)
                    </span>
                    {sim.exitOrMaturityOffsetNaira > 0 && (
                      <span>
                        <strong style={{ color: '#d97706' }}>From Unlock / Exit Offset:</strong>{' '}
                        {formatNaira(sim.exitOrMaturityOffsetNaira)} ({Math.round(offsetPctOfPremium)}%)
                      </span>
                    )}
                    <span>
                      <strong>Upward Margin Before Carry:</strong>{' '}
                      {sim.netMarginBeforeCarryNaira >= 0 ? '+' : ''}
                      {formatNaira(sim.netMarginBeforeCarryNaira)}
                    </span>
                  </div>
                </div>

                {/* Simple 2-Column Outcome */}
                <div className="rp-econ__compare-grid">
                  <div className="rp-econ__compare-card">
                    <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                      What the Tenant Gets
                    </div>
                    <div className="rp-econ__kv">
                      <span>Total Saved</span>
                      <strong>{formatNaira(sim.totalDepositedNaira)}</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Interest Earned ({values.rentProtecAnnualRatePct}% p.a.)</span>
                      <strong style={{ color: '#059669' }}>+{formatNaira(sim.customerYieldNaira)}</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Insurance Deduction</span>
                      <strong style={{ color: '#059669' }}>₦0 (Paid by Upward)</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Final Tenant Payout</span>
                      <strong>{formatNaira(sim.finalCustomerPayoutNaira)}</strong>
                    </div>
                  </div>

                  <div className="rp-econ__compare-card rp-econ__compare-card--active">
                    <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                      What Upward Earns
                    </div>
                    <div className="rp-econ__kv">
                      <span>ARM Yield Spread ({spreadRatePct}%)</span>
                      <strong>{formatNaira(sim.totalSpreadNaira)}</strong>
                    </div>
                    {sim.exitAdminFeeNaira > 0 && (
                      <div className="rp-econ__kv">
                        <span>
                          Early Exit Fee ({platformRates.withdrawalFeeRatePct}%) + Retained Yield
                        </span>
                        <strong>
                          +{formatNaira(sim.exitAdminFeeNaira + sim.forfeitedSpreadNaira)}
                        </strong>
                      </div>
                    )}
                    <div className="rp-econ__kv">
                      <span>AXA Premium Cost</span>
                      <strong>&minus;{formatNaira(sim.premiumBookedNaira)}</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Working-Capital Carry Cost</span>
                      <strong style={{ color: '#b45309' }}>
                        &minus;{formatNaira(sim.axaCarryCostNaira)}
                      </strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Net Margin</span>
                      <strong
                        style={{ color: sim.netMarginAfterCarryNaira >= 0 ? '#059669' : '#dc2626' }}
                      >
                        {sim.netMarginAfterCarryNaira >= 0 ? '+' : ''}
                        {formatNaira(sim.netMarginAfterCarryNaira)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Collapsible Core Formulas */}
                <button
                  type="button"
                  className="rp-econ__accordion-btn"
                  style={{ marginTop: 14 }}
                  onClick={() => setShowFormulas((prev) => !prev)}
                  aria-expanded={showFormulas}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Calculator size={14} color="var(--clay)" />
                    <span>Show Formula Breakdown</span>
                  </span>
                  {showFormulas ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showFormulas && (
                <div className="rp-econ__formula-card" style={{ marginTop: 10 }}>
                  <div className="rp-econ__formula-title">
                    <Calculator size={15} color="var(--clay)" />
                    <span>Core Formulas</span>
                  </div>

                  <div className="rp-econ__formula-row">
                    <div className="rp-econ__formula-label">
                      1. Active Days &amp; Exact Daily Rate
                    </div>
                    <div className="rp-econ__math-pill">
                      <span>
                        <em>T</em><sub>active</sub> = max(1, <em>T</em><sub>due</sub> &minus; 30) ={' '}
                        <strong>{sim.activeCompoundingDays}d</strong>
                      </span>
                      <span style={{ color: 'var(--clay)', fontWeight: 700 }}>|</span>
                      <span>
                        <em>r</em><sub>d</sub> = (1 + <em>r</em><sub>a</sub>)<sup>1/365</sup> &minus; 1
                      </span>
                      <span
                        style={{
                          fontFamily: 'inherit',
                          fontSize: 12,
                          color: 'var(--text-muted)',
                        }}
                      >
                        ({values.rentProtecAnnualRatePct}% p.a. &rarr;{' '}
                        {((Math.pow(1 + values.rentProtecAnnualRatePct / 100, 1 / 365) - 1) * 100).toFixed(6)}
                        %/day)
                      </span>
                    </div>
                  </div>

                  <div className="rp-econ__formula-row">
                    <div className="rp-econ__formula-label">
                      2. Minimum Upfront Deposit Floor (<em>d</em><sub>min</sub> &le; 60% cap)
                    </div>
                    <div className="rp-econ__math-pill">
                      <span>
                        <em>d</em><sub>min</sub>({sim.activeCompoundingDays}d) = clamp(
                      </span>
                      <span className="rp-econ__frac">
                        <span className="rp-econ__frac-num">
                          2 &times; {(values.insurancePremiumPct + 0.45).toFixed(2)}%
                        </span>
                        <span className="rp-econ__frac-den">
                          {spreadRatePct.toFixed(2)}% &times; ({sim.activeCompoundingDays} / 365)
                        </span>
                      </span>
                      <span>
                        &minus; 1, 20%, 60% ) ={' '}
                        <strong style={{ color: 'var(--clay)' }}>
                          {sim.isEligible
                            ? `${sim.formulaMinUpfrontPct}%`
                            : `Blocked (${sim.rawFormulaPct}% > 60%)`}
                        </strong>
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '6px 0 0',
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.45,
                      }}
                    >
                      At {values.armGrossAnnualRatePct.toFixed(2)}% ARM, shorter plans need a higher
                      upfront deposit; any timeline needing &gt;60% upfront or &lt;2.5% spread is
                      auto-blocked.
                    </p>
                  </div>
                </div>
                )}
              </section>
            )}

            {/* Tab 2: 6-11m Comparison */}
            {activeTab === 'matrix' && (
              <section className="rp-econ__panel">
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>
                  6&ndash;11 Month Plan Comparison ({formatNaira(values.targetRentNaira)} Rent)
                </div>
                <div className="rp-econ__table-wrap">
                  <table className="rp-econ__table">
                    <thead>
                      <tr>
                        <th>Plan Length</th>
                        <th>Min Start</th>
                        <th>Monthly</th>
                        <th>ARM Spread</th>
                        <th>2% AXA</th>
                        <th>Upward Cash Net</th>
                        <th>Loss Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrix.map((row) => (
                        <tr
                          key={row.monthsToDueDate}
                          className={
                            row.monthsToDueDate === sim.monthsToDueDate
                              ? 'rp-econ__row--selected'
                              : undefined
                          }
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setActivePreset('')
                            selectMonthsToDueDate(row.monthsToDueDate)
                          }}
                        >
                          <td>
                            <strong>{row.monthsToDueDate} months</strong> ({row.activeDays}d)
                          </td>
                          <td>
                            {row.isEligible ? (
                              <span className="rp-econ__badge rp-econ__badge--clay">
                                {row.minUpfrontPct}% ({formatNaira(row.minUpfrontNaira)})
                              </span>
                            ) : (
                              <span className="rp-econ__badge rp-econ__badge--amber">
                                Blocked ({row.rawFormulaPct}% &gt; 60%)
                              </span>
                            )}
                          </td>
                          <td>{formatNaira(row.monthlyDepositNaira)}/mo</td>
                          <td>{formatNaira(row.fullPlanSpreadNaira)}</td>
                          <td>{row.isEligible ? formatNaira(row.premiumNaira) : '₦0 (Blocked)'}</td>
                          <td style={{ fontWeight: 700, color: '#059669' }}>
                            +{formatNaira(row.fullPlanNetMarginNaira)}
                          </td>
                          <td>
                            <span className="rp-econ__badge rp-econ__badge--green">₦0</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rp-econ__callout">
                  <ShieldCheck size={16} color="var(--clay)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Click any row to inspect that timeline. Every eligible Rent Protec horizon (where
                    calculated floor &le;60% and spread &ge;2.5%) covers the full 2% AXA cost from
                    ARM yield spread before maturity&mdash;with <strong>₦0 deduction</strong> for
                    on-plan savers and <strong>₦0 loss risk</strong> for Upward.
                  </span>
                </div>
              </section>
            )}

            {/* Tab 3: AXA Payment Timing */}
            {activeTab === 'axa' && (
              <section className="rp-econ__panel">
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>
                  Should Upward Pay AXA on Day 1 or 6 Months Before Rent Is Due?
                </div>

                <div className="rp-econ__compare-grid">
                  <div className="rp-econ__compare-card">
                    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                      Option A: Pay AXA on Day 1 ({activeMatrixRow.monthsToDueDate}m plan)
                    </div>
                    <div className="rp-econ__kv">
                      <span>Days Money Is Tied Up</span>
                      <strong>{activeMatrixRow.upfrontAxaCarryDays} days</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Opportunity Cost (Carry)</span>
                      <strong style={{ color: '#b45309' }}>
                        &minus;{formatNaira(activeMatrixRow.upfrontAxaCarryNaira)}
                      </strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Net Margin After Carry</span>
                      <strong
                        style={{
                          color:
                            activeMatrixRow.netAfterUpfrontAxaNaira >= 0 ? '#059669' : '#b45309',
                        }}
                      >
                        {activeMatrixRow.netAfterUpfrontAxaNaira >= 0 ? '+' : ''}
                        {formatNaira(activeMatrixRow.netAfterUpfrontAxaNaira)}
                      </strong>
                    </div>
                  </div>

                  <div className="rp-econ__compare-card rp-econ__compare-card--active">
                    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                      Option B: Pay AXA at T&minus;6 Months (Recommended)
                    </div>
                    <div className="rp-econ__kv">
                      <span>Days Money Is Tied Up</span>
                      <strong>{activeMatrixRow.t6AxaCarryDays} days</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Opportunity Cost (Carry)</span>
                      <strong>&minus;{formatNaira(activeMatrixRow.t6AxaCarryNaira)}</strong>
                    </div>
                    <div className="rp-econ__kv">
                      <span>Net Margin After Carry</span>
                      <strong
                        style={{
                          color: activeMatrixRow.netAfterT6AxaNaira >= 0 ? '#059669' : '#b45309',
                        }}
                      >
                        {activeMatrixRow.netAfterT6AxaNaira >= 0 ? '+' : ''}
                        {formatNaira(activeMatrixRow.netAfterT6AxaNaira)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="rp-econ__table-wrap">
                  <table className="rp-econ__table">
                    <thead>
                      <tr>
                        <th>Plan</th>
                        <th>Day 1 Carry Cost</th>
                        <th>T&minus;6m Carry Cost</th>
                        <th>Cash Saved</th>
                        <th>Net After T&minus;6m</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrix.map((row) => (
                        <tr
                          key={row.monthsToDueDate}
                          className={
                            row.monthsToDueDate === sim.monthsToDueDate
                              ? 'rp-econ__row--selected'
                              : undefined
                          }
                        >
                          <td>
                            <strong>{row.monthsToDueDate} months</strong>
                          </td>
                          <td>{formatNaira(row.upfrontAxaCarryNaira)}</td>
                          <td>{formatNaira(row.t6AxaCarryNaira)}</td>
                          <td style={{ fontWeight: 700, color: '#059669' }}>
                            +{formatNaira(row.axaCarrySavingsNaira)}
                          </td>
                          <td
                            style={{
                              fontWeight: 700,
                              color: row.netAfterT6AxaNaira >= 0 ? '#059669' : '#b45309',
                            }}
                          >
                            {row.netAfterT6AxaNaira >= 0 ? '+' : ''}
                            {formatNaira(row.netAfterT6AxaNaira)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
