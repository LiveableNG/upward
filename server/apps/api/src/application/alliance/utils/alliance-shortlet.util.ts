import { BadRequestException } from '@nestjs/common';
import type {
  AllianceShortletBlockedRange,
  AllianceShortletCancellationPolicy,
  AllianceShortletConfig,
} from '../../../domains/alliance/alliance.entity';

export interface NormalizedShortletConfig {
  minNights: number;
  maxGuests: number;
  checkInTime: string;
  checkOutTime: string;
  houseRules: string | null;
  requireHostApproval: boolean;
  amenities: string[];
  cancellationPolicy: AllianceShortletCancellationPolicy;
  cautionRefundNote: string | null;
  blockedDates: AllianceShortletBlockedRange[];
  photoLabels: Record<string, string>;
}

export interface ParsedShortletDates {
  checkInDate: Date;
  checkOutDate: Date;
  nightsCount: number;
}

export interface ShortletDateRange {
  checkInDate: string;
  checkOutDate: string;
  source?: 'BOOKING' | 'HOST_BLOCK';
}

export interface HostShortletBookingSummary {
  offerUuid: string;
  referralUuid: string;
  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  checkInDate: string;
  checkOutDate: string;
  nightsCount: number;
  guestsCount: number;
  totalPackageAmount: number;
  currency: string;
  status: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CANCELLATION_POLICIES = new Set<AllianceShortletCancellationPolicy>([
  'FLEXIBLE',
  'MODERATE',
  'STRICT',
  'NON_REFUNDABLE',
]);

/**
 * Normalizes raw JSON or DTO shortletConfig into clean bounded fields.
 * Instant Book is enabled by default (`requireHostApproval = false`).
 */
export function sanitizeShortletConfig(raw: unknown): NormalizedShortletConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const minNightsRaw = Number(obj.minNights);
  const maxGuestsRaw = Number(obj.maxGuests);
  const minNights =
    Number.isFinite(minNightsRaw) && minNightsRaw >= 1
      ? Math.min(365, Math.floor(minNightsRaw))
      : 1;
  const maxGuests =
    Number.isFinite(maxGuestsRaw) && maxGuestsRaw >= 1
      ? Math.min(50, Math.floor(maxGuestsRaw))
      : 2;

  const checkInTime = String(obj.checkInTime || '').trim().slice(0, 40) || '2:00 PM';
  const checkOutTime = String(obj.checkOutTime || '').trim().slice(0, 40) || '12:00 PM';
  const houseRulesRaw =
    obj.houseRules != null ? String(obj.houseRules).trim().slice(0, 4000) : '';

  const requireHostApproval = Boolean(obj.requireHostApproval === true);

  const rawAmenities = Array.isArray(obj.amenities) ? obj.amenities : [];
  const amenitiesSet = new Set<string>();
  for (const item of rawAmenities) {
    const cleaned = String(item || '').trim().slice(0, 60);
    if (cleaned) amenitiesSet.add(cleaned);
    if (amenitiesSet.size >= 40) break;
  }

  const rawPolicy = String(obj.cancellationPolicy || 'FLEXIBLE').toUpperCase() as AllianceShortletCancellationPolicy;
  const cancellationPolicy: AllianceShortletCancellationPolicy = VALID_CANCELLATION_POLICIES.has(rawPolicy)
    ? rawPolicy
    : 'FLEXIBLE';

  const cautionRefundNoteRaw =
    obj.cautionRefundNote != null ? String(obj.cautionRefundNote).trim().slice(0, 500) : '';

  const rawBlocked = Array.isArray(obj.blockedDates) ? obj.blockedDates : [];
  const blockedDates: AllianceShortletBlockedRange[] = [];
  const seenBlocked = new Set<string>();
  for (const entry of rawBlocked) {
    if (!entry || typeof entry !== 'object') continue;
    const startDate = String((entry as any).startDate || '').trim().slice(0, 10);
    const endDate = String((entry as any).endDate || '').trim().slice(0, 10);
    if (!ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate)) continue;
    if (endDate <= startDate) continue;
    const dedupKey = `${startDate}:${endDate}`;
    if (seenBlocked.has(dedupKey)) continue;
    seenBlocked.add(dedupKey);
    const id =
      String((entry as any).id || '').trim().slice(0, 64) ||
      `blk_${startDate}_${endDate}`;
    const noteRaw = (entry as any).note != null ? String((entry as any).note).trim().slice(0, 200) : '';
    blockedDates.push({
      id,
      startDate,
      endDate,
      note: noteRaw.length > 0 ? noteRaw : null,
    });
    if (blockedDates.length >= 120) break;
  }
  blockedDates.sort((a, b) => a.startDate.localeCompare(b.startDate));

  const photoLabels: Record<string, string> = {};
  if (obj.photoLabels && typeof obj.photoLabels === 'object' && !Array.isArray(obj.photoLabels)) {
    let count = 0;
    for (const [key, val] of Object.entries(obj.photoLabels as Record<string, any>)) {
      const k = String(key || '').trim().slice(0, 250);
      const v = String(val || '').trim().slice(0, 60);
      if (k && v) {
        photoLabels[k] = v;
        count += 1;
        if (count >= 40) break;
      }
    }
  }

  return {
    minNights,
    maxGuests,
    checkInTime,
    checkOutTime,
    houseRules: houseRulesRaw.length > 0 ? houseRulesRaw : null,
    requireHostApproval,
    amenities: Array.from(amenitiesSet),
    cancellationPolicy,
    cautionRefundNote: cautionRefundNoteRaw.length > 0 ? cautionRefundNoteRaw : null,
    blockedDates,
    photoLabels,
  };
}

/**
 * Normalizes a date string or Date to UTC midnight for consistent day-diff & overlap checks.
 */
export function toUtcDayStart(value: string | Date): Date {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    }
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return d;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Parses and validates shortlet check-in/check-out dates (checkOut must be strictly after checkIn).
 */
export function parseShortletDates(
  checkInRaw?: string | Date | null,
  checkOutRaw?: string | Date | null,
): ParsedShortletDates {
  if (!checkInRaw || !checkOutRaw) {
    throw new BadRequestException('Please select both check-in and check-out dates.');
  }
  const checkInDate = toUtcDayStart(checkInRaw);
  const checkOutDate = toUtcDayStart(checkOutRaw);
  if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime())) {
    throw new BadRequestException('Invalid check-in or check-out date.');
  }
  const diffDays = Math.round((checkOutDate.getTime() - checkInDate.getTime()) / MS_PER_DAY);
  if (diffDays < 1) {
    throw new BadRequestException('Check-out date must be at least 1 night after check-in.');
  }
  return {
    checkInDate,
    checkOutDate,
    nightsCount: diffDays,
  };
}

/**
 * Returns unavailable shortlet date ranges ending today or later for a listing,
 * merging BOTH confirmed (PAID) guest bookings AND host-blocked offline dates.
 */
export async function getConfirmedShortletDateRanges(
  prisma: any,
  listingId: number,
  excludeOfferId?: number,
  shortletConfigRaw?: unknown,
): Promise<ShortletDateRange[]> {
  const today = toUtcDayStart(new Date());
  const todayIso = today.toISOString().slice(0, 10);
  const ranges: ShortletDateRange[] = [];

  if (prisma?.upward_alliance_offer?.findMany) {
    const rows = await prisma.upward_alliance_offer.findMany({
      where: {
        listingId,
        status: 'PAID',
        checkInDate: { not: null },
        checkOutDate: { gte: today },
        ...(excludeOfferId ? { id: { not: excludeOfferId } } : {}),
      },
      select: {
        checkInDate: true,
        checkOutDate: true,
      },
      orderBy: { checkInDate: 'asc' },
    });

    for (const r of rows || []) {
      if (r.checkInDate && r.checkOutDate) {
        ranges.push({
          checkInDate: new Date(r.checkInDate).toISOString().slice(0, 10),
          checkOutDate: new Date(r.checkOutDate).toISOString().slice(0, 10),
          source: 'BOOKING',
        });
      }
    }
  }

  const cfg = shortletConfigRaw ? sanitizeShortletConfig(shortletConfigRaw) : null;
  if (cfg?.blockedDates?.length) {
    for (const blk of cfg.blockedDates) {
      if (blk.endDate >= todayIso) {
        ranges.push({
          checkInDate: blk.startDate,
          checkOutDate: blk.endDate,
          source: 'HOST_BLOCK',
        });
      }
    }
  }

  ranges.sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
  return ranges;
}

/**
 * Returns upcoming confirmed (PAID) guest bookings for the host's shortlet management view.
 */
export async function getHostShortletBookings(
  prisma: any,
  listingId: number,
): Promise<HostShortletBookingSummary[]> {
  if (!prisma?.upward_alliance_offer?.findMany) return [];
  const today = toUtcDayStart(new Date());
  const rows = await prisma.upward_alliance_offer.findMany({
    where: {
      listingId,
      status: 'PAID',
      checkInDate: { not: null },
      checkOutDate: { gte: today },
    },
    select: {
      uuid: true,
      checkInDate: true,
      checkOutDate: true,
      nightsCount: true,
      guestsCount: true,
      totalPackageAmount: true,
      currency: true,
      status: true,
      referral: {
        select: {
          uuid: true,
          clientName: true,
          clientPhone: true,
          clientEmail: true,
        },
      },
    },
    orderBy: { checkInDate: 'asc' },
  });

  return (rows || [])
    .filter((r: any) => r.checkInDate && r.checkOutDate)
    .map((r: any) => ({
      offerUuid: r.uuid,
      referralUuid: r.referral?.uuid || '',
      guestName: r.referral?.clientName || 'Guest',
      guestPhone: r.referral?.clientPhone || null,
      guestEmail: r.referral?.clientEmail || null,
      checkInDate: new Date(r.checkInDate).toISOString().slice(0, 10),
      checkOutDate: new Date(r.checkOutDate).toISOString().slice(0, 10),
      nightsCount: Number(r.nightsCount || 1),
      guestsCount: Number(r.guestsCount || 1),
      totalPackageAmount: Number(r.totalPackageAmount || 0),
      currency: r.currency || 'NGN',
      status: r.status || 'PAID',
    }));
}

/**
 * Throws BadRequestException if any confirmed (PAID) shortlet booking OR host-blocked date range
 * overlaps [checkInDate, checkOutDate).
 */
export async function assertNoShortletOverlap(
  prisma: any,
  listingId: number,
  checkInDate: Date,
  checkOutDate: Date,
  excludeOfferId?: number,
  shortletConfigRaw?: unknown,
): Promise<void> {
  if (prisma?.upward_alliance_offer?.findFirst) {
    const conflict = await prisma.upward_alliance_offer.findFirst({
      where: {
        listingId,
        status: 'PAID',
        checkInDate: { lt: checkOutDate },
        checkOutDate: { gt: checkInDate },
        ...(excludeOfferId ? { id: { not: excludeOfferId } } : {}),
      },
      select: {
        id: true,
        checkInDate: true,
        checkOutDate: true,
      },
    });

    if (conflict) {
      const startLabel = new Date(conflict.checkInDate).toISOString().slice(0, 10);
      const endLabel = new Date(conflict.checkOutDate).toISOString().slice(0, 10);
      throw new BadRequestException(
        `Those dates overlap an existing confirmed booking (${startLabel} to ${endLabel}). Please choose different dates.`,
      );
    }
  }

  let rawCfg = shortletConfigRaw;
  if (rawCfg === undefined && prisma?.upward_alliance_listing?.findUnique) {
    const row = await prisma.upward_alliance_listing
      .findUnique({
        where: { id: listingId },
        select: { shortletConfig: true },
      })
      .catch(() => null);
    rawCfg = row?.shortletConfig;
  }

  if (rawCfg) {
    const cfg = sanitizeShortletConfig(rawCfg);
    const reqStart = checkInDate.toISOString().slice(0, 10);
    const reqEnd = checkOutDate.toISOString().slice(0, 10);
    const blockedConflict = cfg.blockedDates.find(
      (b) => b.startDate < reqEnd && b.endDate > reqStart,
    );
    if (blockedConflict) {
      throw new BadRequestException(
        `Those dates are unavailable (${blockedConflict.startDate} to ${blockedConflict.endDate} blocked by host). Please choose different dates.`,
      );
    }
  }
}

export function formatShortletDateLabel(value?: string | Date | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function sanitizeShortletConfigOrNull(
  intent: string | undefined | null,
  raw?: unknown,
): NormalizedShortletConfig | null {
  if (intent !== 'SHORTLET') return null;
  return sanitizeShortletConfig(raw);
}
