export interface EstateDeliverySlot {
  configuredDay: number
  ordinalDay: string
  cycleKey: string // YYYY-MM-DD in Africa/Lagos
  deliveryAt: Date
  cutoffAt: Date
  isNextMonth: boolean
  isNextYear: boolean
  shortDateLabel: string // e.g. "Thu, Dec 17" or "Sun, Jan 17, 2027"
  compactChipLabel: string // e.g. "Dec 17" or "Jan 17, 2027"
  fullDateLabel: string // e.g. "Thursday, Dec 17, 2026"
  cutoffShortLabel: string // e.g. "Mon, Dec 14"
}

const LAGOS_OFFSET_MS = 60 * 60 * 1000 // WAT = UTC+1
const DEFAULT_DELIVERY_DAYS = [17, 30]
const DEFAULT_CUTOFF_HOURS = 72
const DELIVERY_HOUR_WAT = 9 // 09:00 WAT
const STORAGE_KEY = 'upward_preferred_delivery_cycle_v1'
export const DELIVERY_CYCLE_CHANGE_EVENT = 'upward-delivery-cycle-changed'

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  const mod10 = day % 10
  if (mod10 === 1) return `${day}st`
  if (mod10 === 2) return `${day}nd`
  if (mod10 === 3) return `${day}rd`
  return `${day}th`
}

export function formatDeliveryDaysSummary(days?: number[] | null): string {
  const normalized = normalizeDays(days)
  if (normalized.length === 0) return '17th & 30th'
  const ordinals = normalized.map(formatOrdinalDay)
  if (ordinals.length === 1) return ordinals[0]!
  if (ordinals.length === 2) return `${ordinals[0]} & ${ordinals[1]}`
  return `${ordinals.slice(0, -1).join(', ')} & ${ordinals[ordinals.length - 1]}`
}

function normalizeDays(days?: number[] | null): number[] {
  if (!Array.isArray(days) || days.length === 0) return []
  return Array.from(
    new Set(
      days
        .map((d) => Math.floor(Number(d)))
        .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31),
    ),
  ).sort((a, b) => a - b)
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate()
}

function makeDeliveryDateUtc(year: number, monthIndex0: number, requestedDay: number) {
  const maxDay = daysInMonth(year, monthIndex0)
  const clampedDay = Math.max(1, Math.min(requestedDay, maxDay))
  const m = String(monthIndex0 + 1).padStart(2, '0')
  const d = String(clampedDay).padStart(2, '0')
  const utcMs =
    Date.UTC(year, monthIndex0, clampedDay, DELIVERY_HOUR_WAT, 0, 0, 0) - LAGOS_OFFSET_MS
  return {
    cycleKey: `${year}-${m}-${d}`,
    deliveryAt: new Date(utcMs),
    clampedDay,
  }
}

function parseScheduledDateUtc(isoDate: string) {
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

/**
 * Resolves upcoming open delivery slots (cutoffAt > now).
 * Priority 1: Explicit `scheduledDeliveryDates` (YYYY-MM-DD in Africa/Lagos) when present and open.
 * Priority 2: Recurring `deliveryDaysOfMonth` (with 72h cutoff rollover, short months, and year rollovers).
 * Sorted chronologically (soonest open delivery date first).
 */
export function resolveUpcomingEstateSlots(params: {
  deliveryDaysOfMonth?: number[] | null
  scheduledDeliveryDates?: string[] | null
  cutoffHoursBeforeDelivery?: number | null
  now?: Date
}): EstateDeliverySlot[] {
  const now = params.now ?? new Date()
  const cutoffHours =
    params.cutoffHoursBeforeDelivery && params.cutoffHoursBeforeDelivery > 0
      ? params.cutoffHoursBeforeDelivery
      : DEFAULT_CUTOFF_HOURS

  const lagosNow = new Date(now.getTime() + LAGOS_OFFSET_MS)
  const currentYear = lagosNow.getUTCFullYear()
  const currentMonth = lagosNow.getUTCMonth()

  const buildSlot = (
    year: number,
    monthIndex0: number,
    day: number,
    cycleKey: string,
    deliveryAt: Date,
    cutoffAt: Date,
  ): EstateDeliverySlot => {
    const isNextYear = year !== currentYear
    const isNextMonth = isNextYear || monthIndex0 !== currentMonth

    const shortDateLabel = deliveryAt.toLocaleDateString('en-NG', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(isNextYear ? { year: 'numeric' } : {}),
      timeZone: 'Africa/Lagos',
    })

    const compactChipLabel = deliveryAt.toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      ...(isNextYear ? { year: 'numeric' } : {}),
      timeZone: 'Africa/Lagos',
    })

    const fullDateLabel = deliveryAt.toLocaleDateString('en-NG', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Africa/Lagos',
    })

    const cutoffShortLabel = cutoffAt.toLocaleDateString('en-NG', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(cutoffAt.getUTCFullYear() !== currentYear ? { year: 'numeric' } : {}),
      timeZone: 'Africa/Lagos',
    })

    return {
      configuredDay: day,
      ordinalDay: formatOrdinalDay(day),
      cycleKey,
      deliveryAt,
      cutoffAt,
      isNextMonth,
      isNextYear,
      shortDateLabel,
      compactChipLabel,
      fullDateLabel,
      cutoffShortLabel,
    }
  }

  // Priority 1: Explicit scheduledDeliveryDates (YYYY-MM-DD) whose cutoffAt > now
  if (Array.isArray(params.scheduledDeliveryDates) && params.scheduledDeliveryDates.length > 0) {
    const explicitSlots: EstateDeliverySlot[] = []
    const seenExplicit = new Set<string>()
    for (const raw of params.scheduledDeliveryDates) {
      const parsed = parseScheduledDateUtc(raw)
      if (!parsed || seenExplicit.has(parsed.cycleKey)) continue
      seenExplicit.add(parsed.cycleKey)
      const cutoffAt = new Date(parsed.deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)
      if (cutoffAt.getTime() > now.getTime()) {
        explicitSlots.push(
          buildSlot(
            parsed.year,
            parsed.monthIndex0,
            parsed.day,
            parsed.cycleKey,
            parsed.deliveryAt,
            cutoffAt,
          ),
        )
      }
    }
    if (explicitSlots.length > 0) {
      return explicitSlots.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
    }
  }

  const normalized = normalizeDays(params.deliveryDaysOfMonth)
  const effectiveDays = normalized.length > 0 ? normalized : DEFAULT_DELIVERY_DAYS

  const slots: EstateDeliverySlot[] = []
  const seenKeys = new Set<string>()

  for (const day of effectiveDays) {
    for (let mOffset = 0; mOffset < 4; mOffset++) {
      const totalMonths = currentMonth + mOffset
      const year = currentYear + Math.floor(totalMonths / 12)
      const month = totalMonths % 12
      const { cycleKey, deliveryAt } = makeDeliveryDateUtc(year, month, day)
      const cutoffAt = new Date(deliveryAt.getTime() - cutoffHours * 60 * 60 * 1000)

      if (cutoffAt.getTime() > now.getTime()) {
        if (!seenKeys.has(cycleKey)) {
          seenKeys.add(cycleKey)
          slots.push(buildSlot(year, month, day, cycleKey, deliveryAt, cutoffAt))
        }
        break
      }
    }
  }

  return slots.sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
}

export function getStoredPreferredCycleKey(zoneTag?: string | null): string | null {
  if (typeof window === 'undefined' || !zoneTag) return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed[zoneTag.toUpperCase()] || null
  } catch {
    return null
  }
}

export function savePreferredCycleKey(zoneTag: string, cycleKey: string): void {
  if (typeof window === 'undefined' || !zoneTag) return
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed: Record<string, string> = raw ? JSON.parse(raw) : {}
    parsed[zoneTag.toUpperCase()] = cycleKey
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
    window.dispatchEvent(
      new CustomEvent(DELIVERY_CYCLE_CHANGE_EVENT, {
        detail: { zoneTag: zoneTag.toUpperCase(), cycleKey },
      }),
    )
  } catch {
    // Ignore storage quota errors
  }
}
