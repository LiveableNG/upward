export interface ResolvedMarketCycle {
  cycleKey: string // YYYY-MM-DD (delivery date in Africa/Lagos)
  deliveryAt: Date // UTC timestamp corresponding to 09:00 WAT on delivery date
  cutoffAt: Date // UTC timestamp = deliveryAt - cutoffHoursBeforeDelivery
  nextCycleKey: string
  nextDeliveryAt: Date
  nextCutoffAt: Date
  cutoffHoursBeforeDelivery: number
  deliveryDaysOfMonth: number[]
}

export interface UpcomingDeliverySlot {
  configuredDay: number // e.g. 12, 18, 30
  cycleKey: string // YYYY-MM-DD (actual clamped delivery date in Africa/Lagos)
  deliveryAt: Date
  cutoffAt: Date
  isNextMonth: boolean
}

export type MarketListItemPriceStatus =
  | 'UNCHANGED'
  | 'LOCKED_PROTECTED'
  | 'PRICE_DROPPED'
  | 'PRICE_UPDATED_AFTER_CUTOFF'

export interface MarketListItemPricingResult {
  effectiveLockedQuantity: number
  overflowQuantity: number
  effectiveLockedUnitPriceKobo: bigint
  currentCatalogUnitPriceKobo: bigint
  lineTotalKobo: bigint
  catalogLineTotalKobo: bigint
  savingsKobo: bigint
  priceStatus: MarketListItemPriceStatus
  shouldDropLockedPriceToKobo: bigint | null
  isExpiredCycle: boolean
}

const LAGOS_OFFSET_MS = 60 * 60 * 1000 // WAT = UTC+1
const DEFAULT_DELIVERY_DAYS = [17, 30]
const DEFAULT_CUTOFF_HOURS = 72
const DELIVERY_HOUR_WAT = 9 // 09:00 WAT

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate()
}

function formatCycleKey(year: number, monthIndex0: number, day: number): string {
  const m = String(monthIndex0 + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

function makeDeliveryDateUtc(year: number, monthIndex0: number, requestedDay: number): {
  cycleKey: string
  deliveryAt: Date
} {
  const maxDay = daysInMonth(year, monthIndex0)
  const clampedDay = Math.max(1, Math.min(requestedDay, maxDay))
  // 09:00 WAT = 08:00 UTC
  const utcMs = Date.UTC(year, monthIndex0, clampedDay, DELIVERY_HOUR_WAT, 0, 0, 0) - LAGOS_OFFSET_MS
  return {
    cycleKey: formatCycleKey(year, monthIndex0, clampedDay),
    deliveryAt: new Date(utcMs),
  }
}

function parseScheduledDateUtc(isoDate: string): {
  year: number
  monthIndex0: number
  day: number
  cycleKey: string
  deliveryAt: Date
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim())
  if (!match) return null
  const year = Number(match[1])
  const monthIndex0 = Number(match[2]) - 1
  const day = Number(match[3])
  if (monthIndex0 < 0 || monthIndex0 > 11 || day < 1 || day > daysInMonth(year, monthIndex0)) {
    return null
  }
  const { cycleKey, deliveryAt } = makeDeliveryDateUtc(year, monthIndex0, day)
  return { year, monthIndex0, day, cycleKey, deliveryAt }
}

export class MarketCycleResolver {
  /**
   * Resolves the current open delivery cycle (whose cutoffAt > now) and the following cycle.
   * When explicit `scheduledDeliveryDates` (YYYY-MM-DD) are provided and have open slots,
   * those take priority; otherwise falls back to `deliveryDaysOfMonth` (default [17, 30]) with 72h cutoff.
   */
  public static resolveActiveCycle(params: {
    deliveryDaysOfMonth?: number[] | null
    scheduledDeliveryDates?: string[] | null
    cutoffHoursBeforeDelivery?: number | null
    now?: Date
  }): ResolvedMarketCycle {
    const now = params.now ?? new Date()
    const cutoffHours =
      params.cutoffHoursBeforeDelivery && params.cutoffHoursBeforeDelivery > 0
        ? params.cutoffHoursBeforeDelivery
        : DEFAULT_CUTOFF_HOURS

    const rawDays =
      Array.isArray(params.deliveryDaysOfMonth) && params.deliveryDaysOfMonth.length > 0
        ? params.deliveryDaysOfMonth
        : DEFAULT_DELIVERY_DAYS

    const normalizedDays = Array.from(
      new Set(
        rawDays
          .map((d) => Math.floor(Number(d)))
          .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31),
      ),
    ).sort((a, b) => a - b)

    const effectiveDays = normalizedDays.length > 0 ? normalizedDays : DEFAULT_DELIVERY_DAYS

    // Priority 1: Explicit scheduledDeliveryDates (YYYY-MM-DD) whose cutoffAt > now
    if (Array.isArray(params.scheduledDeliveryDates) && params.scheduledDeliveryDates.length > 0) {
      const explicitCandidates: Array<{ cycleKey: string; deliveryAt: Date; cutoffAt: Date }> = []
      const seenExplicit = new Set<string>()
      for (const raw of params.scheduledDeliveryDates) {
        const parsed = parseScheduledDateUtc(raw)
        if (!parsed || seenExplicit.has(parsed.cycleKey)) continue
        seenExplicit.add(parsed.cycleKey)
        const cutoffAt = new Date(parsed.deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)
        if (cutoffAt.getTime() > now.getTime()) {
          explicitCandidates.push({
            cycleKey: parsed.cycleKey,
            deliveryAt: parsed.deliveryAt,
            cutoffAt,
          })
        }
      }
      explicitCandidates.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
      if (explicitCandidates.length > 0) {
        const active = explicitCandidates[0]!
        const next = explicitCandidates[1] ?? active
        return {
          cycleKey: active.cycleKey,
          deliveryAt: active.deliveryAt,
          cutoffAt: active.cutoffAt,
          nextCycleKey: next.cycleKey,
          nextDeliveryAt: next.deliveryAt,
          nextCutoffAt: next.cutoffAt,
          cutoffHoursBeforeDelivery: cutoffHours,
          deliveryDaysOfMonth: effectiveDays,
        }
      }
    }

    // Convert `now` into Lagos local calendar date
    const lagosNow = new Date(now.getTime() + LAGOS_OFFSET_MS)
    const startYear = lagosNow.getUTCFullYear()
    const startMonth = lagosNow.getUTCMonth()

    const candidates: Array<{ cycleKey: string; deliveryAt: Date; cutoffAt: Date }> = []
    const seenKeys = new Set<string>()

    // Generate candidates across current month + next 3 months
    for (let mOffset = 0; mOffset < 4; mOffset++) {
      const totalMonths = startMonth + mOffset
      const year = startYear + Math.floor(totalMonths / 12)
      const month = totalMonths % 12

      for (const day of effectiveDays) {
        const { cycleKey, deliveryAt } = makeDeliveryDateUtc(year, month, day)
        if (seenKeys.has(cycleKey)) continue
        seenKeys.add(cycleKey)
        const cutoffAt = new Date(deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)
        if (cutoffAt.getTime() > now.getTime()) {
          candidates.push({ cycleKey, deliveryAt, cutoffAt })
        }
      }
    }

    candidates.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())

    const active = candidates[0]!
    const next = candidates[1] ?? active

    return {
      cycleKey: active.cycleKey,
      deliveryAt: active.deliveryAt,
      cutoffAt: active.cutoffAt,
      nextCycleKey: next.cycleKey,
      nextDeliveryAt: next.deliveryAt,
      nextCutoffAt: next.cutoffAt,
      cutoffHoursBeforeDelivery: cutoffHours,
      deliveryDaysOfMonth: effectiveDays,
    }
  }

  /**
   * Returns one upcoming open delivery slot (cutoffAt > now) for EACH configured
   * delivery day of the month, sorted chronologically (soonest first).
   * Example: If estate has [17, 28] and today is Dec 15 (72h cutoff):
   *   - 28 -> Dec 28 (this month, cutoff Dec 25)
   *   - 17 -> Jan 17 next year (Dec 17 cutoff was Dec 14, so it rolls to next month)
   * Clamps 29/30/31 cleanly for shorter months (e.g. Feb 28/29, Apr 30).
   */
  public static resolveUpcomingSlots(params: {
    deliveryDaysOfMonth?: number[] | null
    scheduledDeliveryDates?: string[] | null
    cutoffHoursBeforeDelivery?: number | null
    now?: Date
  }): UpcomingDeliverySlot[] {
    const now = params.now ?? new Date()
    const cutoffHours =
      params.cutoffHoursBeforeDelivery && params.cutoffHoursBeforeDelivery > 0
        ? params.cutoffHoursBeforeDelivery
        : DEFAULT_CUTOFF_HOURS

    const lagosNow = new Date(now.getTime() + LAGOS_OFFSET_MS)
    const currentYear = lagosNow.getUTCFullYear()
    const currentMonth = lagosNow.getUTCMonth()

    // Priority 1: Explicit scheduledDeliveryDates (YYYY-MM-DD) whose cutoffAt > now
    if (Array.isArray(params.scheduledDeliveryDates) && params.scheduledDeliveryDates.length > 0) {
      const explicitSlots: UpcomingDeliverySlot[] = []
      const seenExplicit = new Set<string>()
      for (const raw of params.scheduledDeliveryDates) {
        const parsed = parseScheduledDateUtc(raw)
        if (!parsed || seenExplicit.has(parsed.cycleKey)) continue
        seenExplicit.add(parsed.cycleKey)
        const cutoffAt = new Date(parsed.deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)
        if (cutoffAt.getTime() > now.getTime()) {
          explicitSlots.push({
            configuredDay: parsed.day,
            cycleKey: parsed.cycleKey,
            deliveryAt: parsed.deliveryAt,
            cutoffAt,
            isNextMonth: parsed.year !== currentYear || parsed.monthIndex0 !== currentMonth,
          })
        }
      }
      if (explicitSlots.length > 0) {
        return explicitSlots.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
      }
    }

    const rawDays =
      Array.isArray(params.deliveryDaysOfMonth) && params.deliveryDaysOfMonth.length > 0
        ? params.deliveryDaysOfMonth
        : DEFAULT_DELIVERY_DAYS

    const effectiveDays = Array.from(
      new Set(
        rawDays
          .map((d) => Math.floor(Number(d)))
          .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31),
      ),
    ).sort((a, b) => a - b)

    const daysToUse = effectiveDays.length > 0 ? effectiveDays : DEFAULT_DELIVERY_DAYS

    const slots: UpcomingDeliverySlot[] = []
    const seenCycleKeys = new Set<string>()

    for (const day of daysToUse) {
      for (let mOffset = 0; mOffset < 4; mOffset++) {
        const totalMonths = currentMonth + mOffset
        const year = currentYear + Math.floor(totalMonths / 12)
        const month = totalMonths % 12
        const { cycleKey, deliveryAt } = makeDeliveryDateUtc(year, month, day)
        const cutoffAt = new Date(deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)
        if (cutoffAt.getTime() > now.getTime()) {
          if (!seenCycleKeys.has(cycleKey)) {
            seenCycleKeys.add(cycleKey)
            slots.push({
              configuredDay: day,
              cycleKey,
              deliveryAt,
              cutoffAt,
              isNextMonth: year !== currentYear || month !== currentMonth,
            })
          }
          break
        }
      }
    }

    return slots.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
  }

  /**
   * Computes authoritative pricing for a Market List item:
   * - Before cycleCutoffAt:
   *   - Original `lockedQuantity` is protected at `min(lockedUnitPriceKobo, currentCatalogUnitPriceKobo)`.
   *   - If catalog price drops below locked price, ALL units get the lower catalog price.
   *   - If catalog price rises above locked price, `lockedQuantity` keeps the locked price while
   *     extra units (`quantity - lockedQuantity`) pay the current catalog price.
   * - After cycleCutoffAt:
   *   - Item is marked `isExpiredCycle = true` and should be rolled over to the next cycle
   *     at the current catalog price.
   */
  public static calculateItemPricing(params: {
    quantity: number
    lockedQuantity: number
    lockedUnitPriceKobo: bigint
    currentCatalogUnitPriceKobo: bigint
    previousUnitPriceKobo?: bigint | null
    priceChangeDirection?: string | null
    cycleCutoffAt: Date
    now?: Date
  }): MarketListItemPricingResult {
    const now = params.now ?? new Date()
    const qty = Math.max(1, Math.floor(params.quantity))
    const rawLockedQty = Math.max(0, Math.min(qty, Math.floor(params.lockedQuantity)))
    const currentPrice = params.currentCatalogUnitPriceKobo
    const lockedPrice = params.lockedUnitPriceKobo
    const isExpiredCycle = params.cycleCutoffAt.getTime() <= now.getTime()

    const catalogLineTotalKobo = currentPrice * BigInt(qty)

    if (isExpiredCycle) {
      const priceStatus: MarketListItemPriceStatus =
        currentPrice !== lockedPrice
          ? 'PRICE_UPDATED_AFTER_CUTOFF'
          : params.priceChangeDirection === 'UP'
            ? 'PRICE_UPDATED_AFTER_CUTOFF'
            : params.priceChangeDirection === 'DOWN'
              ? 'PRICE_DROPPED'
              : 'UNCHANGED'

      return {
        effectiveLockedQuantity: qty,
        overflowQuantity: 0,
        effectiveLockedUnitPriceKobo: currentPrice,
        currentCatalogUnitPriceKobo: currentPrice,
        lineTotalKobo: catalogLineTotalKobo,
        catalogLineTotalKobo,
        savingsKobo: 0n,
        priceStatus,
        shouldDropLockedPriceToKobo: null,
        isExpiredCycle: true,
      }
    }

    // Active cycle: catalog price dropped below user's locked price -> pass savings to all units!
    if (currentPrice < lockedPrice) {
      return {
        effectiveLockedQuantity: qty,
        overflowQuantity: 0,
        effectiveLockedUnitPriceKobo: currentPrice,
        currentCatalogUnitPriceKobo: currentPrice,
        lineTotalKobo: catalogLineTotalKobo,
        catalogLineTotalKobo,
        savingsKobo: (lockedPrice - currentPrice) * BigInt(qty),
        priceStatus: 'PRICE_DROPPED',
        shouldDropLockedPriceToKobo: currentPrice,
        isExpiredCycle: false,
      }
    }

    // Active cycle: catalog price increased -> protect original lockedQuantity only
    if (currentPrice > lockedPrice && rawLockedQty > 0) {
      const overflowQty = qty - rawLockedQty
      const lineTotalKobo =
        lockedPrice * BigInt(rawLockedQty) + currentPrice * BigInt(overflowQty)
      const savingsKobo = (currentPrice - lockedPrice) * BigInt(rawLockedQty)

      return {
        effectiveLockedQuantity: rawLockedQty,
        overflowQuantity: overflowQty,
        effectiveLockedUnitPriceKobo: lockedPrice,
        currentCatalogUnitPriceKobo: currentPrice,
        lineTotalKobo,
        catalogLineTotalKobo,
        savingsKobo,
        priceStatus: 'LOCKED_PROTECTED',
        shouldDropLockedPriceToKobo: null,
        isExpiredCycle: false,
      }
    }

    // Active cycle: price unchanged vs lockedPrice (check if previously updated after last cutoff)
    let priceStatus: MarketListItemPriceStatus = 'UNCHANGED'
    if (params.previousUnitPriceKobo && params.previousUnitPriceKobo !== lockedPrice) {
      if (params.priceChangeDirection === 'UP') {
        priceStatus = 'PRICE_UPDATED_AFTER_CUTOFF'
      } else if (params.priceChangeDirection === 'DOWN') {
        priceStatus = 'PRICE_DROPPED'
      }
    }

    return {
      effectiveLockedQuantity: qty,
      overflowQuantity: 0,
      effectiveLockedUnitPriceKobo: currentPrice,
      currentCatalogUnitPriceKobo: currentPrice,
      lineTotalKobo: catalogLineTotalKobo,
      catalogLineTotalKobo,
      savingsKobo: 0n,
      priceStatus,
      shouldDropLockedPriceToKobo: null,
      isExpiredCycle: false,
    }
  }
}
