'use client'

import React from 'react'
import Link from 'next/link'
import { Plus, Trash2, FileText } from 'lucide-react'
import { AllianceListingPackageFee } from '../types/alliance.types'

export interface AllianceDocumentTemplateOption {
  id: number
  uuid?: string
  name: string
  type?: string
}

interface ListingPackageFeesSectionProps {
  basePrice: number
  currency?: string
  packageFees: AllianceListingPackageFee[]
  onPackageFeesChange: (next: AllianceListingPackageFee[]) => void
  documentTemplateId: number | null
  onDocumentTemplateIdChange: (next: number | null) => void
  documentTemplates?: AllianceDocumentTemplateOption[]
  disabled?: boolean
}

const FEE_PRESETS: Array<{
  label: string
  category: AllianceListingPackageFee['category']
}> = [
  { label: 'Service Charge', category: 'SERVICE_CHARGE' },
  { label: 'Caution / Security Deposit', category: 'CAUTION' },
  { label: 'Legal / Agreement Fee', category: 'LEGAL' },
  { label: 'Other Fee', category: 'OTHER' },
]

function formatMoney(amount: number, currency = 'NGN'): string {
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦'
  return `${sym}${Math.round(amount || 0).toLocaleString('en-NG')}`
}

export function ListingPackageFeesSection({
  basePrice,
  currency = 'NGN',
  packageFees,
  onPackageFeesChange,
  documentTemplateId,
  onDocumentTemplateIdChange,
  documentTemplates = [],
  disabled = false,
}: ListingPackageFeesSectionProps) {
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
    (sum, item) => sum + (Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 ? Number(item.amount) : 0),
    0,
  )
  const totalPackage = Math.max(0, Number(basePrice) || 0) + validFeesTotal

  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: '12px',
        padding: '16px',
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text)' }}>
            Upfront Total Package &amp; Default Contract
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Shown transparently to tenants at listing view. When a tenant expresses interest, an offer is generated automatically.
          </div>
        </div>
        {totalPackage > 0 && (
          <div
            style={{
              padding: '5px 10px',
              borderRadius: '8px',
              background: 'var(--forest-faint)',
              color: 'var(--forest)',
              fontSize: '12px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            Total Package: {formatMoney(totalPackage, currency)}
          </div>
        )}
      </div>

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
                placeholder="Fee label (e.g. Service Charge)"
                className="form-input"
                style={{ fontSize: '13px', background: 'var(--surface)' }}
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
                style={{ fontSize: '13px', background: 'var(--surface)' }}
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeFee(index)}
                className="btn btn--secondary"
                style={{ padding: '8px 10px', color: '#b91c1c' }}
                aria-label="Remove fee"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {FEE_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => addPresetFee(preset)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px dashed var(--border)',
              background: 'var(--surface)',
              color: 'var(--forest)',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: disabled ? 'not-allowed' : 'pointer',
            }}
          >
            <Plus size={12} />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '6px',
          }}
        >
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: 'var(--text)',
              margin: 0,
            }}
          >
            <FileText size={14} color="var(--forest)" />
            <span>Default Tenancy Agreement Template (optional)</span>
          </label>
          <Link
            href="/templates"
            style={{
              fontSize: '11.5px',
              fontWeight: 600,
              color: 'var(--forest)',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Manage Templates
          </Link>
        </div>
        <select
          disabled={disabled}
          value={documentTemplateId ? String(documentTemplateId) : ''}
          onChange={(e) =>
            onDocumentTemplateIdChange(e.target.value ? Number(e.target.value) : null)
          }
          className="form-input"
          style={{ fontSize: '13px', background: 'var(--surface)' }}
        >
          <option value="">No default template attached</option>
          {documentTemplates.map((tpl) => (
            <option key={tpl.id} value={String(tpl.id)}>
              {tpl.name}
            </option>
          ))}
        </select>
        {documentTemplates.length === 0 && (
          <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
            Create a tenancy template in Upward PM Documents or when sending a Total Package offer.
          </p>
        )}
      </div>
    </div>
  )
}
