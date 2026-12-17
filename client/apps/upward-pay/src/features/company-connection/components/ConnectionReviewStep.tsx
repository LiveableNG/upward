'use client'

import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import type { ConnectableCompany, ResidentType } from '../types'

interface ConnectionReviewStepProps {
  company: ConnectableCompany
  blockName: string
  unitName: string
  residentType: ResidentType
  isSubmitting: boolean
  errorMessage?: string | null
  onEditUnit: () => void
  onSubmit: () => void
}

export function ConnectionReviewStep({
  company,
  blockName,
  unitName,
  residentType,
  isSubmitting,
  errorMessage,
  onEditUnit,
  onSubmit,
}: ConnectionReviewStepProps) {
  const { user } = useAuth()
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ')
  const isLandlord = residentType === 'LANDLORD'

  return (
    <div className="company-connect">
      <p className="company-connect__review-prompt">
        Confirm your details before submitting, or{' '}
        <button
          type="button"
          className="company-connect__inline-link"
          disabled={isSubmitting}
          onClick={onEditUnit}
        >
          edit if you made a mistake
        </button>
        .
      </p>

      {errorMessage ? (
        <div className="company-connect__banner company-connect__banner--error" role="alert">
          <AlertCircle size={17} className="company-connect__banner-icon" aria-hidden />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="company-connect__card">
        <div className="company-connect__summary">
          <div className="company-connect__summary-row">
            <span className="company-connect__summary-label">Community</span>
            <span className="company-connect__summary-value">{company.name}</span>
          </div>

          <div className="company-connect__summary-row">
            <span className="company-connect__summary-label">Property</span>
            <span className="company-connect__summary-value">{blockName}</span>
          </div>

          <div className="company-connect__summary-row">
            <span className="company-connect__summary-label">Flat / Unit</span>
            <span className="company-connect__summary-value">{unitName}</span>
          </div>

          <div className="company-connect__summary-row">
            <span className="company-connect__summary-label">Residency</span>
            <span className="company-connect__summary-value">
              {isLandlord ? 'Landlord' : 'Tenant'}
            </span>
          </div>

          {fullName ? (
            <div className="company-connect__summary-row">
              <span className="company-connect__summary-label">Resident</span>
              <span className="company-connect__summary-value">{fullName}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="company-connect__banner company-connect__banner--info">
        <ShieldCheck size={17} className="company-connect__banner-icon" aria-hidden />
        <span>
          {isLandlord
            ? `Your request will be sent to ${company.name} to confirm your unit. Once verified, you can pay service charges, estate dues, and manage home features.`
            : `Your request will be sent to ${company.name} to confirm your unit. You can continue using Upward while your community manager reviews it.`}
        </span>
      </div>

      <div className="connect-landing__actions">
        <button
          type="button"
          className="connect-landing__primary-btn"
          disabled={isSubmitting}
          onClick={onSubmit}
        >
          {isSubmitting ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Submitting request…</span>
            </>
          ) : (
            <span>Submit request</span>
          )}
        </button>

        <button
          type="button"
          className="connect-landing__secondary-btn"
          disabled={isSubmitting}
          onClick={onEditUnit}
        >
          Edit details
        </button>
      </div>
    </div>
  )
}
