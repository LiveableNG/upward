'use client'

import React from 'react'
import {
  AllianceSourceType,
  AllianceListingIntent,
  AllianceListingPackageFee,
} from '../types/alliance.types'
import { Info, Tag, Home } from 'lucide-react'
import { ListingSharingCommissionSection } from './ListingSharingCommissionSection'
import {
  AllianceDocumentTemplateOption,
  ListingPackageFeesSection,
} from './ListingPackageFeesSection'

export interface ListingFormData {
  title: string
  description: string
  intent: AllianceListingIntent
  visibility?: 'ALLIANCE' | 'PRIVATE'
  price: number
  currency: string
  address?: string
  city?: string
  state?: string
  country?: string
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  coBrokerCommissionRate?: string
  subAgentCommissionRate?: string
  includeCommissionInTotal?: boolean
  packageFees?: AllianceListingPackageFee[]
  documentTemplateId?: number | null
}

interface ListingBasicsFormProps {
  sourceType: AllianceSourceType
  data: ListingFormData
  onChange: (field: keyof ListingFormData, value: any) => void
  disabled?: boolean
  documentTemplates?: AllianceDocumentTemplateOption[]
  canonicalReference?: {
    name?: string
    address?: string
    canonicalRent?: number
  } | null
}

export function ListingBasicsForm({
  sourceType,
  data,
  onChange,
  disabled = false,
  documentTemplates = [],
  canonicalReference,
}: ListingBasicsFormProps) {
  const currentVisibility = data.visibility || 'ALLIANCE'

  return (
    <div className="alliance-form-section">
      {/* Linked Inventory Context Notice */}
      {sourceType === 'LINKED_INVENTORY' && canonicalReference && (
        <div className="alliance-callout">
          <Info size={18} className="alliance-callout__icon" />
          <div className="alliance-callout__content">
            <div>
              <strong>Linked Canonical Asset:</strong> {canonicalReference.name || 'Selected Inventory'}
              {canonicalReference.address && ` • ${canonicalReference.address}`}
            </div>
            <div style={{ marginTop: '2px', color: 'var(--text-muted)' }}>
              Presentation marketing details below are isolated from your core PM inventory records.
            </div>
          </div>
        </div>
      )}

      {/* Listing Marketing Title */}
      <div className="alliance-form-group">
        <label className="alliance-label">
          <span>Marketing Title</span>
          <span className="alliance-label__required">*</span>
          <span className="alliance-label__hint">Recommended: 40–80 characters</span>
        </label>
        <input
          type="text"
          className="alliance-input"
          disabled={disabled}
          placeholder="e.g. Modern 3-Bedroom Penthouse with Panoramic City View"
          value={data.title}
          onChange={(e) => onChange('title', e.target.value)}
          required
        />
      </div>

      {/* Listing Type (Rent / Sale) & Pricing */}
      <div className="alliance-form-row">
        <div className="alliance-form-group">
          <label className="alliance-label">
            <span>Listing Type</span>
            <span className="alliance-label__required">*</span>
          </label>
          <div className="alliance-segmented-switch">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('intent', 'RENT')}
              className={`alliance-segmented-switch__option ${
                data.intent === 'RENT' ? 'alliance-segmented-switch__option--active' : ''
              }`}
            >
              <Tag size={14} /> For Rent
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('intent', 'SHORTLET')}
              className={`alliance-segmented-switch__option ${
                data.intent === 'SHORTLET' ? 'alliance-segmented-switch__option--active' : ''
              }`}
            >
              <Tag size={14} /> Shortlet
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('intent', 'SALE')}
              className={`alliance-segmented-switch__option ${
                data.intent === 'SALE' ? 'alliance-segmented-switch__option--active' : ''
              }`}
            >
              <Home size={14} /> For Sale
            </button>
          </div>
          <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            {data.intent === 'RENT'
              ? 'Listed for rent / lease.'
              : data.intent === 'SHORTLET'
                ? 'Listed for nightly stays.'
                : 'Listed for outright purchase.'}
          </span>
        </div>

        <div className="alliance-form-group">
          <label className="alliance-label">
            <span>
              {data.intent === 'SALE'
                ? 'Asking Sale Price'
                : data.intent === 'SHORTLET'
                  ? 'Nightly Rate'
                  : 'Annual Rent'}
            </span>
            <span className="alliance-label__required">*</span>
            {canonicalReference?.canonicalRent ? (
              <span className="alliance-label__hint">
                Inventory rate: ₦{canonicalReference.canonicalRent.toLocaleString()}
              </span>
            ) : null}
          </label>
          <div className="alliance-input-wrap">
            <span className="alliance-input-prefix">₦</span>
            <input
              type="number"
              min="0"
              step="1000"
              className="alliance-input alliance-input--with-prefix"
              disabled={disabled}
              placeholder={
                data.intent === 'SALE'
                  ? 'e.g. 85,000,000'
                  : data.intent === 'SHORTLET'
                    ? 'e.g. 120,000'
                    : 'e.g. 6,500,000'
              }
              value={data.price || ''}
              onChange={(e) => onChange('price', Number(e.target.value))}
              required
            />
          </div>
        </div>
      </div>

      {/* Agent Sharing Switch & Plain-English One-Time Fee Breakdown */}
      <ListingSharingCommissionSection
        visibility={currentVisibility}
        onVisibilityChange={(next) => onChange('visibility', next)}
        coBrokerCommissionRate={data.coBrokerCommissionRate ?? ''}
        onCoBrokerRateChange={(next) => onChange('coBrokerCommissionRate', next)}
        subAgentCommissionRate={data.subAgentCommissionRate ?? ''}
        onSubAgentRateChange={(next) => onChange('subAgentCommissionRate', next)}
        includeCommissionInTotal={false}
        onIncludeCommissionInTotalChange={(next) => onChange('includeCommissionInTotal', next)}
        price={Number(data.price) || 0}
        intent={data.intent}
        disabled={disabled}
      />

      {/* Upfront Total Package Fees & Default Contract Template */}
      <ListingPackageFeesSection
        basePrice={Number(data.price) || 0}
        currency={data.currency}
        packageFees={data.packageFees || []}
        onPackageFeesChange={(next) => onChange('packageFees', next)}
        documentTemplateId={data.documentTemplateId ?? null}
        onDocumentTemplateIdChange={(next) => onChange('documentTemplateId', next)}
        documentTemplates={documentTemplates}
        disabled={disabled}
      />

      {/* Description */}
      <div className="alliance-form-group">
        <label className="alliance-label">
          <span>Marketing Description</span>
          <span className="alliance-label__hint">Optional</span>
        </label>
        <textarea
          className="alliance-textarea"
          disabled={disabled}
          rows={4}
          placeholder="Highlight key selling points, amenities, power supply, security, service charge schedule, or special broker terms..."
          value={data.description}
          onChange={(e) => onChange('description', e.target.value)}
        />
      </div>

      {/* Independent Details (If INDEPENDENT) */}
      {sourceType === 'INDEPENDENT' && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text)' }}>
            Independent Asset Specifications
          </div>

          <div className="alliance-form-row">
            <div className="alliance-form-group">
              <label className="alliance-label">Property / Asset Type</label>
              <input
                type="text"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. Terraced Duplex, Penthouse, Office Floor"
                value={data.propertyType || ''}
                onChange={(e) => onChange('propertyType', e.target.value)}
              />
            </div>

            <div className="alliance-form-group">
              <label className="alliance-label">Bedrooms</label>
              <input
                type="number"
                min="0"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. 3"
                value={data.bedrooms ?? ''}
                onChange={(e) => onChange('bedrooms', e.target.value ? Number(e.target.value) : undefined)}
              />
            </div>

            <div className="alliance-form-group">
              <label className="alliance-label">Bathrooms</label>
              <input
                type="number"
                min="0"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. 4"
                value={data.bathrooms ?? ''}
                onChange={(e) => onChange('bathrooms', e.target.value ? Number(e.target.value) : undefined)}
              />
            </div>
          </div>

          <div className="alliance-form-row">
            <div className="alliance-form-group">
              <label className="alliance-label">Street Address</label>
              <input
                type="text"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. 14 Glover Road"
                value={data.address || ''}
                onChange={(e) => onChange('address', e.target.value)}
              />
            </div>

            <div className="alliance-form-group">
              <label className="alliance-label">City / District</label>
              <input
                type="text"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. Ikoyi"
                value={data.city || ''}
                onChange={(e) => onChange('city', e.target.value)}
              />
            </div>

            <div className="alliance-form-group">
              <label className="alliance-label">State</label>
              <input
                type="text"
                className="alliance-input"
                disabled={disabled}
                placeholder="e.g. Lagos"
                value={data.state || ''}
                onChange={(e) => onChange('state', e.target.value)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
