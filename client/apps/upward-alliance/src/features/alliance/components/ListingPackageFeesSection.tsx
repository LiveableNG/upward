'use client'

import React from 'react'
import Link from 'next/link'
import { Plus, Trash2 } from 'lucide-react'
import {
  AllianceListingIntent,
  AllianceListingPackageFee,
} from '../types/alliance.types'

export interface AllianceDocumentTemplateOption {
  id: number
  uuid?: string
  name: string
  type?: string
}

interface ListingPackageFeesSectionProps {
  basePrice: number
  currency?: string
  intent?: AllianceListingIntent
  packageFees: AllianceListingPackageFee[]
  onPackageFeesChange: (next: AllianceListingPackageFee[]) => void
  documentTemplateId: number | null
  onDocumentTemplateIdChange: (next: number | null) => void
  documentTemplates?: AllianceDocumentTemplateOption[]
  disabled?: boolean
  hideHeader?: boolean
}

const FEE_PRESETS_BY_INTENT: Record<
  AllianceListingIntent,
  Array<{ label: string; category: AllianceListingPackageFee['category'] }>
> = {
  RENT: [
    { label: 'Service Charge', category: 'SERVICE_CHARGE' },
    { label: 'Caution Fee', category: 'CAUTION' },
    { label: 'Legal Fee', category: 'LEGAL' },
    { label: 'Other Fee', category: 'OTHER' },
  ],
  SHORTLET: [
    { label: 'Cleaning Fee', category: 'SERVICE_CHARGE' },
    { label: 'Refundable Caution', category: 'CAUTION' },
    { label: 'Other Fee', category: 'OTHER' },
  ],
  SALE: [
    { label: 'Legal / Documentation', category: 'LEGAL' },
    { label: 'Survey Fee', category: 'SERVICE_CHARGE' },
    { label: 'Other Fee', category: 'OTHER' },
  ],
}

function formatMoney(amount: number, currency = 'NGN'): string {
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦'
  return `${sym}${Math.round(amount || 0).toLocaleString('en-NG')}`
}

export function ListingPackageFeesSection({
  basePrice,
  currency = 'NGN',
  intent = 'RENT',
  packageFees,
  onPackageFeesChange,
  documentTemplateId,
  onDocumentTemplateIdChange,
  documentTemplates = [],
  disabled = false,
  hideHeader = false,
}: ListingPackageFeesSectionProps) {
  const presets = FEE_PRESETS_BY_INTENT[intent] || FEE_PRESETS_BY_INTENT.RENT
  const templateLabel =
    intent === 'SHORTLET'
      ? 'Guest agreement (optional)'
      : intent === 'SALE'
        ? 'Offer letter / Contract of sale (optional)'
        : 'Contract template'
  const addPresetFee = (preset: {
    label: string
    category: AllianceListingPackageFee['category']
  }) => {
    onPackageFeesChange([
      ...packageFees,
      { label: preset.label, category: preset.category, amount: 0 },
    ])
  }

  const updateFee = (index: number, patch: Partial<AllianceListingPackageFee>) => {
    onPackageFeesChange(
      packageFees.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  const removeFee = (index: number) => {
    onPackageFeesChange(packageFees.filter((_, idx) => idx !== index))
  }

  const validFeesTotal = packageFees.reduce(
    (sum, item) =>
      sum +
      (Number.isFinite(Number(item.amount)) && Number(item.amount) > 0
        ? Number(item.amount)
        : 0),
    0,
  )
  const totalPackage = Math.max(0, Number(basePrice) || 0) + validFeesTotal

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {!hideHeader ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '12px',
          }}
        >
          <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--dark)' }}>
            Extra fees
          </span>
          {totalPackage > 0 && (
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              Total: {formatMoney(totalPackage, currency)}
            </span>
          )}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '12px',
          }}
        >
          <span className="ds-label" style={{ margin: 0 }}>Extra fees</span>
          {validFeesTotal > 0 && (
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Total: {formatMoney(totalPackage, currency)}
            </span>
          )}
        </div>
      )}

      {packageFees.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {packageFees.map((fee, index) => (
            <div
              key={`${fee.category}-${index}`}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 150px auto',
                gap: '8px',
                alignItems: 'center',
              }}
            >
              <input
                type="text"
                disabled={disabled}
                value={fee.label}
                onChange={(e) => updateFee(index, { label: e.target.value })}
                placeholder="Fee label"
                className="form-input"
              />
              <input
                type="number"
                min={0}
                step="1000"
                disabled={disabled}
                value={fee.amount || ''}
                onChange={(e) => updateFee(index, { amount: Number(e.target.value) || 0 })}
                placeholder="Amount (₦)"
                className="form-input"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeFee(index)}
                className="unit-tabs__icon-btn unit-tabs__icon-btn--danger"
                style={{ width: 34, height: 34, margin: 0 }}
                aria-label="Remove fee"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => addPresetFee(preset)}
            className="ds-chip"
          >
            <Plus size={12} />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      <div
        style={{
          borderTop: '1px solid var(--border)',
          paddingTop: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <label className="ds-label" style={{ margin: 0 }}>
            {templateLabel}
          </label>
          <Link href="/templates" className="ds-text-btn">
            Manage
          </Link>
        </div>
        <select
          disabled={disabled}
          value={documentTemplateId ? String(documentTemplateId) : ''}
          onChange={(e) =>
            onDocumentTemplateIdChange(e.target.value ? Number(e.target.value) : null)
          }
          className="form-input"
        >
          <option value="">None</option>
          {documentTemplates.map((tpl) => (
            <option key={tpl.id} value={String(tpl.id)}>
              {tpl.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
