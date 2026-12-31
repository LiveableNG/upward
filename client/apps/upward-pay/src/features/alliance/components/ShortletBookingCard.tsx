'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Tag,
  ShieldCheck,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import type { AllianceShortletConfig } from '../types/alliance.types';

interface ShortletBookingCardProps {
  nightlyPrice: number;
  currency?: string;
  packageFees?: Array<{ label: string; category: string; amount: number }>;
  shortletConfig?: AllianceShortletConfig | null;
  bookedDateRanges?: Array<{ checkInDate: string; checkOutDate: string }>;
  checkInDate: string;
  checkOutDate: string;
  guestsCount: number;
  onCheckInChange: (val: string) => void;
  onCheckOutChange: (val: string) => void;
  onGuestsChange: (val: number) => void;
  onReserve: () => void;
  existingDealHref?: string | null;
  isDealConverted?: boolean;
  isGuest?: boolean;
  loginHref?: string;
}

export function ShortletBookingCard({
  nightlyPrice,
  currency = 'NGN',
  packageFees = [],
  shortletConfig,
  bookedDateRanges = [],
  checkInDate,
  checkOutDate,
  guestsCount,
  onCheckInChange,
  onCheckOutChange,
  onGuestsChange,
  onReserve,
  existingDealHref,
  isDealConverted = false,
  isGuest = false,
  loginHref,
}: ShortletBookingCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
  const formatMoney = (n: number) => `${sym}${Math.round(n).toLocaleString()}`;

  const minNights = Math.max(1, Number(shortletConfig?.minNights || 1));
  const maxGuests = Math.max(1, Number(shortletConfig?.maxGuests || 2));
  const isInstantBook = !shortletConfig?.requireHostApproval;
  const todayIso = new Date().toISOString().slice(0, 10);

  const nightsCount =
    checkInDate && checkOutDate
      ? Math.round(
          (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
            (24 * 60 * 60 * 1000),
        )
      : 0;

  const validStay = nightsCount >= minNights;
  const overlapConflict =
    checkInDate && checkOutDate && nightsCount > 0
      ? bookedDateRanges.find(
          (r) => r.checkInDate < checkOutDate && r.checkOutDate > checkInDate,
        )
      : undefined;

  const staySubtotal = Math.max(0, Math.round(nightlyPrice * Math.max(nightsCount, minNights)));
  const activeFees = packageFees.filter((f) => Number(f.amount) > 0);
  const feesTotal = activeFees.reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const allInTotal = staySubtotal + feesTotal;
  const displayNights = nightsCount > 0 ? nightsCount : minNights;

  return (
    <div className="pay-booking-rail">
      {/* Airbnb-style floating "Prices include all fees" pill */}
      <div className="pay-booking-rail__fees-pill">
        <Tag size={15} className="pay-booking-rail__fees-icon" />
        <span>Prices include all fees</span>
      </div>

      {/* Main Sticky Booking Card */}
      <div className="pay-booking-card">
        {/* All-in Price Tag Header */}
        <div className="pay-booking-card__price-head">
          <button
            type="button"
            className="pay-booking-card__price-btn"
            onClick={() => setShowBreakdown((v) => !v)}
            title="View itemized price breakdown"
          >
            <span className="pay-booking-card__total">{formatMoney(allInTotal)}</span>
            <span className="pay-booking-card__nights">
              for {displayNights} night{displayNights > 1 ? 's' : ''}
            </span>
            {showBreakdown ? (
              <ChevronUp size={15} className="pay-booking-card__chevron" />
            ) : (
              <ChevronDown size={15} className="pay-booking-card__chevron" />
            )}
          </button>
        </div>

        {/* Collapsible Transparent Breakdown */}
        {showBreakdown && (
          <div className="pay-booking-card__breakdown">
            <div className="pay-booking-card__breakdown-row">
              <span>
                {formatMoney(nightlyPrice)} × {displayNights} night
                {displayNights > 1 ? 's' : ''}
              </span>
              <span>{formatMoney(staySubtotal)}</span>
            </div>
            {activeFees.map((fee, idx) => (
              <div key={`${fee.label}-${idx}`} className="pay-booking-card__breakdown-row">
                <span>{fee.label}</span>
                <span>{formatMoney(fee.amount)}</span>
              </div>
            ))}
            <div className="pay-booking-card__breakdown-row pay-booking-card__breakdown-row--total">
              <span>Total</span>
              <span>{formatMoney(allInTotal)}</span>
            </div>
          </div>
        )}

        {/* Crisp 2-Row Bordered Input Box (CHECK-IN | CHECKOUT / GUESTS) */}
        <div className="pay-booking-card__inputs">
          <div className="pay-booking-card__dates-row">
            <label className="pay-booking-card__cell pay-booking-card__cell--left">
              <span className="pay-booking-card__cell-label">CHECK-IN</span>
              <input
                type="date"
                min={todayIso}
                value={checkInDate}
                onChange={(e) => onCheckInChange(e.target.value)}
                className="pay-booking-card__date-input"
              />
            </label>
            <label className="pay-booking-card__cell">
              <span className="pay-booking-card__cell-label">CHECKOUT</span>
              <input
                type="date"
                min={checkInDate || todayIso}
                value={checkOutDate}
                onChange={(e) => onCheckOutChange(e.target.value)}
                className="pay-booking-card__date-input"
              />
            </label>
          </div>

          <label className="pay-booking-card__guests-row">
            <span className="pay-booking-card__cell-label">GUESTS</span>
            <select
              value={guestsCount}
              onChange={(e) => onGuestsChange(Number(e.target.value))}
              className="pay-booking-card__select"
            >
              {Array.from({ length: maxGuests }, (_, idx) => idx + 1).map((n) => (
                <option key={n} value={n}>
                  {n} guest{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Inline Validation */}
        {overlapConflict && (
          <div className="pay-booking-card__alert">
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Unavailable ({overlapConflict.checkInDate} to {overlapConflict.checkOutDate}). Choose other dates.
            </span>
          </div>
        )}
        {!overlapConflict && checkInDate && checkOutDate && nightsCount > 0 && nightsCount < minNights && (
          <div className="pay-booking-card__alert">
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Minimum stay is {minNights} night{minNights > 1 ? 's' : ''}.
            </span>
          </div>
        )}

        {/* Primary CTA */}
        {existingDealHref ? (
          <Link
            href={existingDealHref}
            className="pay-alliance-sticky-card__cta"
            style={{ textDecoration: 'none' }}
          >
            <CheckCircle2 size={17} />
            <span>{isDealConverted ? 'View Booking Pass' : 'Continue Booking'}</span>
            <ArrowUpRight size={15} />
          </Link>
        ) : (
          <button
            type="button"
            disabled={Boolean(overlapConflict) || (Boolean(checkInDate && checkOutDate) && !validStay)}
            onClick={onReserve}
            className="pay-alliance-sticky-card__cta"
            style={{
              opacity:
                overlapConflict || (checkInDate && checkOutDate && !validStay) ? 0.55 : 1,
              cursor:
                overlapConflict || (checkInDate && checkOutDate && !validStay)
                  ? 'not-allowed'
                  : 'pointer',
            }}
          >
            <span>{isInstantBook ? 'Reserve' : 'Request to Book'}</span>
          </button>
        )}

        <p className="pay-booking-card__reassurance">
          {isInstantBook
            ? 'Instant confirmation · Protected Paystack checkout'
            : "You won't be charged yet"}
        </p>

        {isGuest && loginHref && (
          <p className="pay-booking-card__guest-note">
            Already have an Upward account?{' '}
            <Link href={loginHref}>Sign in</Link>
          </p>
        )}

        <div className="pay-alliance-sticky-card__footer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <ShieldCheck size={14} style={{ color: 'var(--clay)' }} />
            <span>Upward Verified Stay</span>
          </div>
        </div>
      </div>
    </div>
  );
}
