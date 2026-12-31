import { BadRequestException } from '@nestjs/common';
import type { AllianceShortletConfig } from '../../../domains/alliance/alliance.entity';

export interface NormalizedShortletConfig {
  minNights: number;
  maxGuests: number;
  checkInTime: string;
  checkOutTime: string;
  houseRules: string | null;
}

export interface ParsedShortletDates {
  checkInDate: Date;
  checkOutDate: Date;
  nightsCount: number;
}

export interface ShortletDateRange {
  checkInDate: string;
  checkOutDate: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Normalizes raw JSON or DTO shortletConfig into clean bounded fields.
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

  return {
    minNights,
    maxGuests,
    checkInTime,
    checkOutTime,
    houseRules: houseRulesRaw.length > 0 ? houseRulesRaw : null,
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
 * Returns confirmed (PAID) shortlet date ranges ending today or later for a listing.
 */
export async function getConfirmedShortletDateRanges(
  prisma: any,
  listingId: number,
  excludeOfferId?: number,
): Promise<ShortletDateRange[]> {
  if (!prisma?.upward_alliance_offer?.findMany) return [];
  const today = toUtcDayStart(new Date());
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

  return (rows || [])
    .filter((r: any) => r.checkInDate && r.checkOutDate)
    .map((r: any) => ({
      checkInDate: new Date(r.checkInDate).toISOString().slice(0, 10),
      checkOutDate: new Date(r.checkOutDate).toISOString().slice(0, 10),
    }));
}

/**
 * Throws BadRequestException if any confirmed (PAID) shortlet booking overlaps [checkInDate, checkOutDate).
 */
export async function assertNoShortletOverlap(
  prisma: any,
  listingId: number,
  checkInDate: Date,
  checkOutDate: Date,
  excludeOfferId?: number,
): Promise<void> {
  if (!prisma?.upward_alliance_offer?.findFirst) return;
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
  raw?: AllianceShortletConfig | null,
): NormalizedShortletConfig | null {
  if (intent !== 'SHORTLET') return null;
  return sanitizeShortletConfig(raw);
}
