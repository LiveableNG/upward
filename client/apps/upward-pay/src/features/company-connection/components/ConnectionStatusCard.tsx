'use client'

import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
} from 'lucide-react'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import type { CompanyConnectionRecord } from '../types'
import '@/styles/company-connection.css'

interface ConnectionStatusCardProps {
  connection: CompanyConnectionRecord | null | undefined
  showConnectPromptWhenEmpty?: boolean
  compact?: boolean
  variant?: 'card' | 'banner'
}

function formatUnitLabel(record: CompanyConnectionRecord): string {
  return [record.blockName, record.unitName].filter(Boolean).join(' · ')
}

export function ConnectionStatusCard({
  connection,
  showConnectPromptWhenEmpty = false,
  compact = false,
  variant = 'card',
}: ConnectionStatusCardProps) {
  const router = useRouter()

  if (variant === 'banner') {
    if (!connection) {
      if (!showConnectPromptWhenEmpty) return null

      return (
        <button
          type="button"
          className="connection-status connection-status--banner"
          onClick={() => router.push(SETUP_PATHS.connect)}
          aria-label="Connect to your community"
        >
          <span className="connection-status__banner-left">
            <span className="connection-status__icon connection-status__icon--sm connection-status__icon--prompt" aria-hidden>
              <Building2 size={15} />
            </span>
            <span className="connection-status__banner-text">
              <span className="connection-status__banner-title">Connect to your community</span>
              <span className="connection-status__banner-sub">Link your property and unit</span>
            </span>
          </span>
          <span className="connection-status__banner-right">
            <span className="connection-status__banner-cta">
              <span>Connect</span>
            </span>
            <ChevronRight size={15} className="connection-status__banner-chev" aria-hidden />
          </span>
        </button>
      )
    }

    const unitLabel = formatUnitLabel(connection)
    const bannerTitle = unitLabel
      ? `${connection.company.name} · ${unitLabel}`
      : connection.company.name

    if (connection.status === 'PENDING') {
      return (
        <button
          type="button"
          className="connection-status connection-status--banner connection-status--pending"
          onClick={() => router.push('/dashboard/my-home')}
          aria-label="Community connection pending"
        >
          <span className="connection-status__banner-left">
            <span className="connection-status__icon connection-status__icon--sm connection-status__icon--pending" aria-hidden>
              <Clock size={15} />
            </span>
            <span className="connection-status__banner-text">
              <span className="connection-status__banner-title">{bannerTitle}</span>
              <span className="connection-status__banner-sub">Waiting for manager&apos;s approval</span>
            </span>
          </span>
          <span className="connection-status__banner-right">
            <span className="connection-status__badge connection-status__badge--pending">
              Pending
            </span>
            <ChevronRight size={15} className="connection-status__banner-chev" aria-hidden />
          </span>
        </button>
      )
    }

    if (connection.status === 'APPROVED') {
      return (
        <button
          type="button"
          className="connection-status connection-status--banner connection-status--approved"
          onClick={() => router.push('/dashboard/my-home')}
          aria-label="Manage your home"
        >
          <span className="connection-status__banner-left">
            <span className="connection-status__icon connection-status__icon--sm connection-status__icon--approved" aria-hidden>
              <CheckCircle2 size={15} />
            </span>
            <span className="connection-status__banner-text">
              <span className="connection-status__banner-title">{bannerTitle}</span>
              <span className="connection-status__banner-sub">Manage your home</span>
            </span>
          </span>
          <span className="connection-status__banner-right">
            <span className="connection-status__badge connection-status__badge--approved">
              Connected
            </span>
            <ChevronRight size={15} className="connection-status__banner-chev" aria-hidden />
          </span>
        </button>
      )
    }

    return (
      <button
        type="button"
        className="connection-status connection-status--banner connection-status--rejected"
        onClick={() => router.push(SETUP_PATHS.connect)}
        aria-label="Community connection not approved"
      >
        <span className="connection-status__banner-left">
          <span className="connection-status__icon connection-status__icon--sm connection-status__icon--rejected" aria-hidden>
            <AlertCircle size={15} />
          </span>
          <span className="connection-status__banner-text">
            <span className="connection-status__banner-title">{bannerTitle}</span>
            <span className="connection-status__banner-sub">Unit not confirmed</span>
          </span>
        </span>
        <span className="connection-status__banner-right">
          <span className="connection-status__banner-cta">
            <RefreshCw size={12} aria-hidden />
            <span>Try again</span>
          </span>
          <ChevronRight size={15} className="connection-status__banner-chev" aria-hidden />
        </span>
      </button>
    )
  }

  if (!connection) {
    if (!showConnectPromptWhenEmpty) return null

    return (
      <section className="connection-status" aria-label="Connect to your community">
        <div className="connection-status__top">
          <div className="connection-status__identity">
            <span className="connection-status__icon connection-status__icon--prompt" aria-hidden>
              <Building2 size={18} />
            </span>
            <div className="connection-status__titles">
              <span className="connection-status__company">Connect to your community</span>
              <span className="connection-status__unit">
                Enter your community code to link your property and unit
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="connection-status__action connection-status__action--primary"
          onClick={() => router.push(SETUP_PATHS.connect)}
        >
          <span>Connect now</span>
          <ArrowRight size={14} aria-hidden />
        </button>
      </section>
    )
  }

  const unitLabel = formatUnitLabel(connection)

  if (connection.status === 'PENDING') {
    return (
      <section
        className="connection-status connection-status--pending"
        aria-label="Community connection pending"
      >
        <div className="connection-status__top">
          <div className="connection-status__identity">
            <span className="connection-status__icon connection-status__icon--pending" aria-hidden>
              <Clock size={18} />
            </span>
            <div className="connection-status__titles">
              <span className="connection-status__company">{connection.company.name}</span>
              {unitLabel ? <span className="connection-status__unit">{unitLabel}</span> : null}
            </div>
          </div>
          <span className="connection-status__badge connection-status__badge--pending">
            Pending approval
          </span>
        </div>

        <p className="connection-status__message">
          Your request is with {connection.company.name}. Home features unlock once your manager confirms your unit.
        </p>
      </section>
    )
  }

  if (connection.status === 'APPROVED') {
    return (
      <section
        className="connection-status connection-status--approved"
        aria-label="Community connected"
      >
        <div className="connection-status__top">
          <div className="connection-status__identity">
            <span className="connection-status__icon connection-status__icon--approved" aria-hidden>
              <CheckCircle2 size={18} />
            </span>
            <div className="connection-status__titles">
              <span className="connection-status__company">{connection.company.name}</span>
              {unitLabel ? <span className="connection-status__unit">{unitLabel}</span> : null}
            </div>
          </div>
          <span className="connection-status__badge connection-status__badge--approved">
            Connected
          </span>
        </div>

        {!compact ? (
          <button
            type="button"
            className="connection-status__action"
            onClick={() => router.push('/dashboard/my-home')}
          >
            <span>Manage your home</span>
            <ArrowRight size={14} aria-hidden />
          </button>
        ) : null}
      </section>
    )
  }

  return (
    <section
      className="connection-status connection-status--rejected"
      aria-label="Community connection not approved"
    >
      <div className="connection-status__top">
        <div className="connection-status__identity">
          <span className="connection-status__icon connection-status__icon--rejected" aria-hidden>
            <AlertCircle size={18} />
          </span>
          <div className="connection-status__titles">
            <span className="connection-status__company">{connection.company.name}</span>
            {unitLabel ? <span className="connection-status__unit">{unitLabel}</span> : null}
          </div>
        </div>
        <span className="connection-status__badge connection-status__badge--rejected">
          Not approved
        </span>
      </div>

      <p className="connection-status__message">
        {connection.rejectionReason
          ? connection.rejectionReason
          : `We couldn't confirm your unit details with ${connection.company.name}. Check your property and unit number and try again.`}
      </p>

      <button
        type="button"
        className="connection-status__action connection-status__action--primary"
        onClick={() => router.push(SETUP_PATHS.connect)}
      >
        <RefreshCw size={14} aria-hidden />
        <span>Try again</span>
      </button>
    </section>
  )
}
