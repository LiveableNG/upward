'use client';

import React, { useState } from 'react';
import { CalendarClock, ChevronRight, ShieldCheck, TrendingUp, X } from 'lucide-react';

interface WebFlexibleRentComingSoonProps {
  annualRent?: number | null;
  currency?: string;
}

function formatMoney(amount: number, currency = 'NGN'): string {
  const symbol = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
  return `${symbol}${Math.round(amount).toLocaleString('en-NG')}`;
}

export function WebFlexibleRentComingSoon({
  annualRent,
  currency = 'NGN',
}: WebFlexibleRentComingSoonProps) {
  const [open, setOpen] = useState(false);

  const hasValidRent = typeof annualRent === 'number' && annualRent > 0;
  const quarterly = hasValidRent ? Math.round(annualRent / 4) : 0;
  const biannual = hasValidRent ? Math.round(annualRent / 2) : 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 12,
          border: '1px solid rgba(20, 20, 19, 0.1)',
          background: '#faf9f5',
          textAlign: 'left',
          cursor: 'pointer',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            background: 'rgba(217, 119, 87, 0.12)',
            color: '#d97757',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <CalendarClock size={16} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#141413' }}>Flexible Rent</span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
                padding: '2px 7px',
                borderRadius: 999,
                background: 'rgba(217, 119, 87, 0.12)',
                color: '#d97757',
              }}
            >
              Coming Soon
            </span>
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: '#685c49',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            Quarterly &amp; Biannual rent plans · Learn more
          </div>
        </div>
        <ChevronRight size={15} color="#a8a29e" style={{ flexShrink: 0 }} />
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2000,
            background: 'rgba(20, 20, 19, 0.5)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              background: '#ffffff',
              borderRadius: 20,
              padding: 24,
              border: '1px solid rgba(20, 20, 19, 0.08)',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#141413' }}>
                Flexible Rent Plans
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: '1px solid rgba(20, 20, 19, 0.1)',
                  background: '#faf9f5',
                  color: '#141413',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#141413', lineHeight: 1.3 }}>
              Spread your annual rent into lighter installments
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, color: '#685c49', lineHeight: 1.55 }}>
              Soon, eligible tenants on Upward Pay will be able to finance annual rent into
              Quarterly or Biannual payments while moving in without delay.
            </p>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: 14,
                borderRadius: 14,
                border: '1px solid rgba(20, 20, 19, 0.08)',
                background: '#faf9f5',
              }}
            >
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <CalendarClock size={16} color="#d97757" style={{ marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#141413' }}>
                    Quarterly or Biannual Schedules
                  </div>
                  <div style={{ fontSize: 12, color: '#685c49', lineHeight: 1.45 }}>
                    Choose a repayment rhythm that matches your income instead of paying a full year upfront.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <ShieldCheck size={16} color="#d97757" style={{ marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#141413' }}>
                    100% Upfront to Your Property Manager
                  </div>
                  <div style={{ fontSize: 12, color: '#685c49', lineHeight: 1.45 }}>
                    Our banking partner settles your full annual rent directly to the landlord on day one.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <TrendingUp size={16} color="#d97757" style={{ marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#141413' }}>
                    Build Your Rental Credibility
                  </div>
                  <div style={{ fontSize: 12, color: '#685c49', lineHeight: 1.45 }}>
                    On-time repayments strengthen your Upward profile for faster approvals on future homes.
                  </div>
                </div>
              </div>
            </div>

            {hasValidRent && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: '1px dashed rgba(20, 20, 19, 0.16)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#685c49' }}>
                  Illustrative base split on {formatMoney(annualRent, currency)} / yr
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div style={{ padding: '8px 10px', borderRadius: 10, background: '#faf9f5', border: '1px solid rgba(20, 20, 19, 0.08)' }}>
                    <div style={{ fontSize: 11, color: '#685c49' }}>Quarterly (×4)</div>
                    <strong style={{ fontSize: 14.5, color: '#141413' }}>~{formatMoney(quarterly, currency)}</strong>
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 10, background: '#faf9f5', border: '1px solid rgba(20, 20, 19, 0.08)' }}>
                    <div style={{ fontSize: 11, color: '#685c49' }}>Biannual (×2)</div>
                    <strong style={{ fontSize: 14.5, color: '#141413' }}>~{formatMoney(biannual, currency)}</strong>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: '#a8a29e', lineHeight: 1.4 }}>
                  Base rent estimate only. Final interest rates, equity requirements, and eligibility checks will be shown at launch.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                width: '100%',
                height: 44,
                borderRadius: 12,
                border: 'none',
                background: '#d97757',
                color: '#fff',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
