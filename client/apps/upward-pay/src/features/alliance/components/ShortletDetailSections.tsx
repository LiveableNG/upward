'use client';

import React, { useMemo, useState } from 'react';
import {
  Zap,
  Wifi,
  Snowflake,
  UtensilsCrossed,
  Tv,
  ShieldCheck,
  Car,
  KeyRound,
  Briefcase,
  Waves,
  Dumbbell,
  Sparkles,
  Sun,
  Gamepad2,
  PawPrint,
  WashingMachine,
  CalendarCheck2,
  Clock,
  ChevronLeft,
  ChevronRight,
  ScrollText,
  RefreshCcw,
  AlertCircle,
} from 'lucide-react';
import {
  SHORTLET_AMENITY_MAP,
  getShortletCancellationPolicyInfo,
} from '@upward/client-shared';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import type { AllianceShortletConfig } from '../types/alliance.types';

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  power_24_7: <Zap size={20} strokeWidth={1.7} />,
  wifi: <Wifi size={20} strokeWidth={1.7} />,
  ac: <Snowflake size={20} strokeWidth={1.7} />,
  kitchen: <UtensilsCrossed size={20} strokeWidth={1.7} />,
  smart_tv: <Tv size={20} strokeWidth={1.7} />,
  security: <ShieldCheck size={20} strokeWidth={1.7} />,
  parking: <Car size={20} strokeWidth={1.7} />,
  self_checkin: <KeyRound size={20} strokeWidth={1.7} />,
  workspace: <Briefcase size={20} strokeWidth={1.7} />,
  washer: <WashingMachine size={20} strokeWidth={1.7} />,
  housekeeping: <Sparkles size={20} strokeWidth={1.7} />,
  balcony: <Sun size={20} strokeWidth={1.7} />,
  pool: <Waves size={20} strokeWidth={1.7} />,
  gym: <Dumbbell size={20} strokeWidth={1.7} />,
  entertainment: <Gamepad2 size={20} strokeWidth={1.7} />,
  pets_allowed: <PawPrint size={20} strokeWidth={1.7} />,
};

/* ==========================================================================
   1. Scannable 3-Item Highlights (Screenshot 2 style — flat, hairline-divided)
   ========================================================================== */

export function ShortletHighlightsStrip({
  shortletConfig,
}: {
  shortletConfig?: AllianceShortletConfig | null;
}) {
  const isInstantBook = !shortletConfig?.requireHostApproval;
  const minNights = Math.max(1, Number(shortletConfig?.minNights || 1));
  const checkIn = shortletConfig?.checkInTime || '2:00 PM';
  const checkOut = shortletConfig?.checkOutTime || '12:00 PM';
  const policy = getShortletCancellationPolicyInfo(shortletConfig?.cancellationPolicy);
  const amenities = shortletConfig?.amenities || [];
  const hasSelfCheckIn = amenities.includes('self_checkin');
  const hasPowerAndWifi = amenities.includes('power_24_7') && amenities.includes('wifi');

  return (
    <div className="pay-shortlet-highlights">
      <div className="pay-shortlet-highlights__item">
        <div className="pay-shortlet-highlights__icon">
          {isInstantBook ? <Zap size={20} strokeWidth={1.7} /> : <CalendarCheck2 size={20} strokeWidth={1.7} />}
        </div>
        <div>
          <div className="pay-shortlet-highlights__title">
            {isInstantBook ? 'Instant booking confirmation' : 'Host-confirmed availability'}
          </div>
          <p className="pay-shortlet-highlights__desc">
            {isInstantBook
              ? 'Select open dates and lock your stay immediately with protected Paystack checkout.'
              : 'Send your preferred dates first — the host confirms availability before you pay.'}
          </p>
        </div>
      </div>

      <div className="pay-shortlet-highlights__item">
        <div className="pay-shortlet-highlights__icon">
          {hasSelfCheckIn ? (
            <KeyRound size={20} strokeWidth={1.7} />
          ) : hasPowerAndWifi ? (
            <Wifi size={20} strokeWidth={1.7} />
          ) : (
            <Clock size={20} strokeWidth={1.7} />
          )}
        </div>
        <div>
          <div className="pay-shortlet-highlights__title">
            {hasSelfCheckIn
              ? 'Smooth self check-in'
              : hasPowerAndWifi
                ? '24/7 Power & High-speed Wi-Fi'
                : `Check-in from ${checkIn}`}
          </div>
          <p className="pay-shortlet-highlights__desc">
            Check-in {checkIn} · Check-out {checkOut}
            {minNights > 1 ? ` · Minimum ${minNights}-night stay` : ''}
          </p>
        </div>
      </div>

      <div className="pay-shortlet-highlights__item">
        <div className="pay-shortlet-highlights__icon">
          <RefreshCcw size={20} strokeWidth={1.7} />
        </div>
        <div>
          <div className="pay-shortlet-highlights__title">{policy.label} cancellation</div>
          <p className="pay-shortlet-highlights__desc">{policy.shortLabel}</p>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. "What this place offers" — 2-Column Amenity List + Sheet (Screenshot 4)
   ========================================================================== */

export function ShortletAmenitiesSection({
  amenities = [],
}: {
  amenities?: string[];
}) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const resolved = useMemo(
    () =>
      amenities
        .map((id) => SHORTLET_AMENITY_MAP[id])
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [amenities],
  );

  if (resolved.length === 0) return null;

  const visible = resolved.slice(0, 8);
  const hasMore = resolved.length > 8;

  return (
    <section className="pay-editorial-section">
      <h2 className="pay-editorial-section__title">What this place offers</h2>

      <div className="pay-shortlet-amenities__grid">
        {visible.map((item) => (
          <div key={item.id} className="pay-shortlet-amenities__row">
            <span className="pay-shortlet-amenities__icon">
              {AMENITY_ICONS[item.id] || <ShieldCheck size={20} strokeWidth={1.7} />}
            </span>
            <span className="pay-shortlet-amenities__label">{item.label}</span>
          </div>
        ))}
      </div>

      {hasMore && (
        <button
          type="button"
          className="pay-editorial-outline-btn"
          onClick={() => setSheetOpen(true)}
        >
          Show all {resolved.length} amenities
        </button>
      )}

      <BottomSheetModal
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="What this place offers"
        maxWidth="520px"
      >
        <div className="pay-shortlet-amenities__sheet-list">
          {resolved.map((item) => (
            <div key={item.id} className="pay-shortlet-amenities__sheet-row">
              <span className="pay-shortlet-amenities__icon">
                {AMENITY_ICONS[item.id] || <ShieldCheck size={20} strokeWidth={1.7} />}
              </span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </BottomSheetModal>
    </section>
  );
}

/* ==========================================================================
   3. Inline Visual Availability Calendar (Screenshot 5 — 2-month desktop, 1-month mobile)
   ========================================================================== */

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatReadableRange(start?: string, end?: string): string {
  if (!start || !end) return 'Select your check-in and check-out dates';
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

interface ShortletAvailabilityCalendarProps {
  city?: string | null;
  checkInDate: string;
  checkOutDate: string;
  minNights: number;
  bookedDateRanges?: Array<{ checkInDate: string; checkOutDate: string }>;
  onSelectRange: (checkIn: string, checkOut: string) => void;
}

export function ShortletAvailabilityCalendar({
  city,
  checkInDate,
  checkOutDate,
  minNights,
  bookedDateRanges = [],
  onSelectRange,
}: ShortletAvailabilityCalendarProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const now = useMemo(() => new Date(), []);
  const [baseYear, setBaseYear] = useState(now.getUTCFullYear());
  const [baseMonth, setBaseMonth] = useState(now.getUTCMonth());
  const [pickingEnd, setPickingEnd] = useState(false);
  const [selectionWarning, setSelectionWarning] = useState<string | null>(null);

  const nightsCount = useMemo(() => {
    if (!checkInDate || !checkOutDate) return 0;
    const diff = Math.round(
      (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
        (24 * 60 * 60 * 1000),
    );
    return Math.max(0, diff);
  }, [checkInDate, checkOutDate]);

  const isDateUnavailable = (iso: string): boolean => {
    if (iso < todayIso) return true;
    return bookedDateRanges.some((r) => iso >= r.checkInDate && iso < r.checkOutDate);
  };

  const rangeHasBlocked = (startIso: string, endIso: string): boolean =>
    bookedDateRanges.some((r) => r.checkInDate < endIso && r.checkOutDate > startIso);

  const handleDayTap = (iso: string) => {
    if (iso < todayIso) return;
    setSelectionWarning(null);

    // Starting a new selection
    if (!pickingEnd || !checkInDate || iso <= checkInDate) {
      if (isDateUnavailable(iso)) return;
      onSelectRange(iso, '');
      setPickingEnd(true);
      return;
    }

    // Check-out day can be the start of another booking (morning checkout, afternoon check-in),
    // so only verify no booked night overlaps [checkInDate, iso).
    const diff = Math.round(
      (new Date(iso).getTime() - new Date(checkInDate).getTime()) /
        (24 * 60 * 60 * 1000),
    );
    if (diff < minNights) {
      setSelectionWarning(
        `Minimum stay is ${minNights} night${minNights > 1 ? 's' : ''} (selected ${diff} night${diff > 1 ? 's' : ''}). Choose a later check-out date.`,
      );
      return;
    }
    if (rangeHasBlocked(checkInDate, iso)) {
      setSelectionWarning(
        'Selected range includes unavailable dates. Please choose continuous open dates.',
      );
      return;
    }

    onSelectRange(checkInDate, iso);
    setPickingEnd(false);
  };

  const goPrev = () => {
    if (baseYear === now.getUTCFullYear() && baseMonth <= now.getUTCMonth()) return;
    if (baseMonth === 0) {
      setBaseMonth(11);
      setBaseYear((y) => y - 1);
    } else {
      setBaseMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (baseMonth === 11) {
      setBaseMonth(0);
      setBaseYear((y) => y + 1);
    } else {
      setBaseMonth((m) => m + 1);
    }
  };

  const renderMonth = (year: number, monthIndex: number, extraClass = '') => {
    const label = new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-NG', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ iso: toIsoDate(year, monthIndex, d), day: d });
    }

    return (
      <div className={`pay-shortlet-cal__month ${extraClass}`}>
        <div className="pay-shortlet-cal__month-label">{label}</div>
        <div className="pay-shortlet-cal__weekdays">
          {WEEKDAYS.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div className="pay-shortlet-cal__grid">
          {cells.map((cell, idx) => {
            if (!cell) return <span key={`e-${idx}`} />;
            const blocked = isDateUnavailable(cell.iso);
            const isStart = cell.iso === checkInDate;
            const isEnd = Boolean(checkOutDate) && cell.iso === checkOutDate;
            const inRange =
              Boolean(checkInDate && checkOutDate) &&
              cell.iso > checkInDate &&
              cell.iso < checkOutDate;
            const canCheckoutHere =
              pickingEnd &&
              Boolean(checkInDate) &&
              cell.iso > checkInDate &&
              !rangeHasBlocked(checkInDate, cell.iso);
            const disabled = blocked && !canCheckoutHere;

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={disabled}
                onClick={() => handleDayTap(cell.iso)}
                className={`pay-shortlet-cal__day${
                  isStart || isEnd ? ' pay-shortlet-cal__day--edge' : ''
                }${inRange ? ' pay-shortlet-cal__day--in-range' : ''}${
                  disabled ? ' pay-shortlet-cal__day--disabled' : ''
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const nextMonthYear = baseMonth === 11 ? baseYear + 1 : baseYear;
  const nextMonthIdx = baseMonth === 11 ? 0 : baseMonth + 1;

  return (
    <section className="pay-editorial-section">
      <div className="pay-shortlet-cal__header">
        <div>
          <h2 className="pay-editorial-section__title" style={{ marginBottom: 2 }}>
            {nightsCount > 0
              ? `${nightsCount} night${nightsCount > 1 ? 's' : ''}${city ? ` in ${city}` : ''}`
              : 'Select check-in date'}
          </h2>
          <p className="pay-shortlet-cal__sub">
            {pickingEnd
              ? `Choose check-out date (minimum ${minNights} night${minNights > 1 ? 's' : ''})`
              : formatReadableRange(checkInDate, checkOutDate)}
          </p>
        </div>

        <div className="pay-shortlet-cal__nav">
          <button
            type="button"
            className="pay-shortlet-cal__nav-btn"
            onClick={goPrev}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="pay-shortlet-cal__nav-btn"
            onClick={goNext}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="pay-shortlet-cal__months">
        {renderMonth(baseYear, baseMonth)}
        {renderMonth(nextMonthYear, nextMonthIdx, 'pay-shortlet-cal__month--desktop-second')}
      </div>

      {selectionWarning && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            padding: '9px 12px',
            borderRadius: 10,
            background: '#fef2f2',
            border: '1px solid rgba(185, 28, 28, 0.2)',
            color: '#b91c1c',
            fontSize: 12.5,
            lineHeight: 1.4,
          }}
        >
          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{selectionWarning}</span>
        </div>
      )}

      {(checkInDate || checkOutDate) && (
        <div className="pay-shortlet-cal__footer">
          <button
            type="button"
            className="pay-shortlet-cal__clear"
            onClick={() => {
              onSelectRange('', '');
              setPickingEnd(false);
              setSelectionWarning(null);
            }}
          >
            Clear dates
          </button>
        </div>
      )}
    </section>
  );
}

/* ==========================================================================
   4. "Things to know" — Flat 3-Column Rules, Stay Times & Cancellation
   ========================================================================== */

export function ShortletThingsToKnow({
  shortletConfig,
}: {
  shortletConfig?: AllianceShortletConfig | null;
}) {
  const policy = getShortletCancellationPolicyInfo(shortletConfig?.cancellationPolicy);
  const checkIn = shortletConfig?.checkInTime || '2:00 PM';
  const checkOut = shortletConfig?.checkOutTime || '12:00 PM';
  const maxGuests = Math.max(1, Number(shortletConfig?.maxGuests || 2));
  const minNights = Math.max(1, Number(shortletConfig?.minNights || 1));

  return (
    <section className="pay-editorial-section">
      <h2 className="pay-editorial-section__title">Things to know</h2>
      <div className="pay-shortlet-know__grid">
        <div className="pay-shortlet-know__col">
          <h3 className="pay-shortlet-know__heading">
            <Clock size={14} />
            <span>Check-in &amp; stay</span>
          </h3>
          <ul className="pay-shortlet-know__list">
            <li>Check-in after {checkIn}</li>
            <li>Check-out before {checkOut}</li>
            <li>{maxGuests} guests maximum</li>
            {minNights > 1 && <li>Minimum {minNights} nights per stay</li>}
          </ul>
        </div>

        <div className="pay-shortlet-know__col">
          <h3 className="pay-shortlet-know__heading">
            <ScrollText size={14} />
            <span>House rules</span>
          </h3>
          {shortletConfig?.houseRules ? (
            <p className="pay-shortlet-know__text">{shortletConfig.houseRules}</p>
          ) : (
            <ul className="pay-shortlet-know__list">
              <li>Respect neighbours and quiet hours</li>
              <li>No unauthorized parties or events</li>
            </ul>
          )}
        </div>

        <div className="pay-shortlet-know__col">
          <h3 className="pay-shortlet-know__heading">
            <RefreshCcw size={14} />
            <span>Cancellation &amp; caution</span>
          </h3>
          <p className="pay-shortlet-know__text">
            <strong>{policy.label}:</strong> {policy.description}
          </p>
          {shortletConfig?.cautionRefundNote && (
            <p className="pay-shortlet-know__text" style={{ marginTop: 6 }}>
              <strong>Caution deposit:</strong> {shortletConfig.cautionRefundNote}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
