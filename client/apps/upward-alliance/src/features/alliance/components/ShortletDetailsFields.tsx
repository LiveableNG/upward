'use client'

import React from 'react'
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
  Check,
} from 'lucide-react'
import {
  SHORTLET_AMENITIES,
  SHORTLET_CANCELLATION_POLICIES,
  type ShortletCancellationPolicy,
} from '@upward/client-shared'

export interface ShortletDetailsValue {
  checkInTime: string
  checkOutTime: string
  houseRules: string
  requireHostApproval: boolean
  amenities: string[]
  cancellationPolicy: ShortletCancellationPolicy
  cautionRefundNote: string
}

interface ShortletDetailsFieldsProps {
  value: ShortletDetailsValue
  onChange: (patch: Partial<ShortletDetailsValue>) => void
  disabled?: boolean
}

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  power_24_7: <Zap size={13} />,
  wifi: <Wifi size={13} />,
  ac: <Snowflake size={13} />,
  kitchen: <UtensilsCrossed size={13} />,
  smart_tv: <Tv size={13} />,
  security: <ShieldCheck size={13} />,
  parking: <Car size={13} />,
  self_checkin: <KeyRound size={13} />,
  workspace: <Briefcase size={13} />,
  washer: <WashingMachine size={13} />,
  housekeeping: <Sparkles size={13} />,
  balcony: <Sun size={13} />,
  pool: <Waves size={13} />,
  gym: <Dumbbell size={13} />,
  entertainment: <Gamepad2 size={13} />,
  pets_allowed: <PawPrint size={13} />,
}

export function ShortletDetailsFields({
  value,
  onChange,
  disabled = false,
}: ShortletDetailsFieldsProps) {
  const toggleAmenity = (id: string) => {
    if (disabled) return
    const exists = value.amenities.includes(id)
    const next = exists
      ? value.amenities.filter((a) => a !== id)
      : [...value.amenities, id]
    onChange({ amenities: next })
  }

  const instantBookEnabled = !value.requireHostApproval

  return (
    <div
      style={{
        borderTop: '1px solid var(--border)',
        paddingTop: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {/* Instant Book Switch */}
      <div className="alliance-switch-row" style={{ alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="alliance-switch-row__title" style={{ fontWeight: 600, fontSize: 13.5 }}>
            Instant Book
          </span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {instantBookEnabled
              ? 'Guests pick open dates and pay immediately. Turn off to approve requests first.'
              : 'Guests request dates first. You approve before they can pay.'}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={instantBookEnabled}
          aria-label="Toggle Instant Book"
          disabled={disabled}
          className={`alliance-toggle ${instantBookEnabled ? 'alliance-toggle--on' : ''}`}
          onClick={() => onChange({ requireHostApproval: instantBookEnabled })}
        >
          <span className="alliance-toggle__thumb" />
        </button>
      </div>

      {/* Amenities 1-Tap Chips */}
      <div className="ds-field" style={{ gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <label className="ds-label" style={{ margin: 0 }}>
            What this space offers
          </label>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            {value.amenities.length > 0
              ? `${value.amenities.length} selected`
              : 'Tap to highlight amenities'}
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {SHORTLET_AMENITIES.map((amenity) => {
            const active = value.amenities.includes(amenity.id)
            return (
              <button
                key={amenity.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleAmenity(amenity.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 11px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  fontFamily: 'inherit',
                  border: active
                    ? '1px solid var(--clay, #d97757)'
                    : '1px solid var(--border, rgba(0,0,0,0.12))',
                  background: active ? 'rgba(217, 119, 87, 0.1)' : 'transparent',
                  color: active ? 'var(--clay, #d97757)' : 'var(--text-secondary, #4a4642)',
                  transition: 'all 0.15s ease',
                }}
              >
                {active ? <Check size={12} /> : AMENITY_ICONS[amenity.id] || null}
                <span>{amenity.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Check-in / Check-out */}
      <div className="ds-grid-2">
        <div className="ds-field">
          <label className="ds-label">Check-in time</label>
          <input
            type="text"
            className="form-input"
            disabled={disabled}
            placeholder="2:00 PM"
            value={value.checkInTime}
            onChange={(e) => onChange({ checkInTime: e.target.value })}
          />
        </div>
        <div className="ds-field">
          <label className="ds-label">Check-out time</label>
          <input
            type="text"
            className="form-input"
            disabled={disabled}
            placeholder="12:00 PM"
            value={value.checkOutTime}
            onChange={(e) => onChange({ checkOutTime: e.target.value })}
          />
        </div>
      </div>

      {/* Cancellation Policy */}
      <div className="ds-field" style={{ gap: 8 }}>
        <label className="ds-label" style={{ margin: 0 }}>
          Cancellation policy
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {SHORTLET_CANCELLATION_POLICIES.map((pol) => {
            const active = value.cancellationPolicy === pol.value
            return (
              <button
                key={pol.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ cancellationPolicy: pol.value })}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  fontFamily: 'inherit',
                  border: active
                    ? '1px solid var(--dark, #141413)'
                    : '1px solid var(--border, rgba(0,0,0,0.12))',
                  background: active ? 'var(--dark, #141413)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-secondary, #4a4642)',
                  transition: 'all 0.15s ease',
                }}
              >
                {pol.label}
              </button>
            )
          })}
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {
            (
              SHORTLET_CANCELLATION_POLICIES.find((p) => p.value === value.cancellationPolicy) ||
              SHORTLET_CANCELLATION_POLICIES[0]
            ).description
          }
        </span>
      </div>

      {/* Caution Deposit Refund Note */}
      <div className="ds-field">
        <label className="ds-label">Caution deposit refund terms (optional)</label>
        <input
          type="text"
          className="form-input"
          disabled={disabled}
          placeholder="e.g., Refunded within 24 hours of check-out inspection"
          value={value.cautionRefundNote}
          onChange={(e) => onChange({ cautionRefundNote: e.target.value })}
        />
      </div>

      {/* House Rules */}
      <div className="ds-field">
        <label className="ds-label">House rules (optional)</label>
        <textarea
          rows={3}
          className="form-input"
          disabled={disabled}
          placeholder="No smoking indoors, no parties, quiet hours after 10 PM..."
          value={value.houseRules}
          onChange={(e) => onChange({ houseRules: e.target.value })}
        />
      </div>
    </div>
  )
}
