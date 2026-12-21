'use client';

import React, { useState } from 'react';
import { CalendarClock, ChevronRight, ShieldCheck, TrendingUp } from 'lucide-react';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';

export interface FlexibleRentComingSoonProps {
  annualRent?: number | null;
  currency?: string;
  compact?: boolean;
}

function formatAmount(amount: number, currency = 'NGN'): string {
  const symbol = currency === 'NGN' ? '₦' : `${currency} `;
  return `${symbol}${Math.round(amount).toLocaleString('en-NG')}`;
}

export function FlexibleRentComingSoon({
  annualRent,
  currency = 'NGN',
  compact = false,
}: FlexibleRentComingSoonProps) {
  const [isOpen, setIsOpen] = useState(false);

  const hasValidRent = typeof annualRent === 'number' && annualRent > 0;
  const quarterlyEstimate = hasValidRent ? Math.round(annualRent / 4) : 0;
  const biannualEstimate = hasValidRent ? Math.round(annualRent / 2) : 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`pay-flex-rent__teaser ${compact ? 'pay-flex-rent__teaser--compact' : ''}`}
      >
        <div className="pay-flex-rent__teaser-icon">
          <CalendarClock size={16} />
        </div>
        <div className="pay-flex-rent__teaser-body">
          <div className="pay-flex-rent__teaser-head">
            <span className="pay-flex-rent__teaser-title">Flexible Rent</span>
            <span className="pay-flex-rent__pill">Coming Soon</span>
          </div>
          <span className="pay-flex-rent__teaser-sub">
            Quarterly &amp; Biannual rent plans · Learn more
          </span>
        </div>
        <ChevronRight size={15} className="pay-flex-rent__teaser-chevron" />
      </button>

      <BottomSheetModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Flexible Rent Plans"
      >
        <div className="pay-flex-rent__sheet">
          <h3 className="pay-flex-rent__heading">
            Spread your annual rent into lighter installments
          </h3>
          <p className="pay-flex-rent__intro">
            Soon, eligible tenants on Upward Pay will be able to finance annual rent into
            Quarterly or Biannual payments while moving in without delay.
          </p>

          <div className="pay-flex-rent__steps">
            <div className="pay-flex-rent__step">
              <div className="pay-flex-rent__step-icon">
                <CalendarClock size={16} />
              </div>
              <div>
                <h4 className="pay-flex-rent__step-title">Quarterly or Biannual Schedules</h4>
                <p className="pay-flex-rent__step-desc">
                  Choose a repayment rhythm that matches your income instead of paying a full year upfront.
                </p>
              </div>
            </div>

            <div className="pay-flex-rent__step">
              <div className="pay-flex-rent__step-icon">
                <ShieldCheck size={16} />
              </div>
              <div>
                <h4 className="pay-flex-rent__step-title">100% Upfront to Your Property Manager</h4>
                <p className="pay-flex-rent__step-desc">
                  Our banking partner settles your full annual rent directly to the landlord on day one.
                </p>
              </div>
            </div>

            <div className="pay-flex-rent__step">
              <div className="pay-flex-rent__step-icon">
                <TrendingUp size={16} />
              </div>
              <div>
                <h4 className="pay-flex-rent__step-title">Build Your Rental Credibility</h4>
                <p className="pay-flex-rent__step-desc">
                  On-time repayments strengthen your Upward profile for faster approvals on future homes.
                </p>
              </div>
            </div>
          </div>

          {hasValidRent && (
            <div className="pay-flex-rent__estimate">
              <div className="pay-flex-rent__estimate-label">
                Illustrative base split on {formatAmount(annualRent, currency)} / yr
              </div>
              <div className="pay-flex-rent__estimate-grid">
                <div className="pay-flex-rent__estimate-card">
                  <span>Quarterly (×4)</span>
                  <strong>~{formatAmount(quarterlyEstimate, currency)}</strong>
                </div>
                <div className="pay-flex-rent__estimate-card">
                  <span>Biannual (×2)</span>
                  <strong>~{formatAmount(biannualEstimate, currency)}</strong>
                </div>
              </div>
              <p className="pay-flex-rent__disclaimer">
                Base rent estimate only. Final interest rates, equity requirements, and eligibility
                checks will be displayed when Flexible Rent launches.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="pay-flex-rent__close-btn"
          >
            Got it
          </button>
        </div>
      </BottomSheetModal>
    </>
  );
}
