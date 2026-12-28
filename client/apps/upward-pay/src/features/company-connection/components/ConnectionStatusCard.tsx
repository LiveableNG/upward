'use client'

import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Pencil,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import { useToast } from '@/components/common/Toast'
import { useResetCompanyConnectionRequest } from '../hooks/useCompanyConnection'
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
  const toast = useToast()
  const resetMutation = useResetCompanyConnectionRequest()

  const handleResetConnection = async () => {
    if (!connection?.propertyUuid || resetMutation.isPending) return
    try {
      await resetMutation.mutateAsync(connection.propertyUuid)
      toast.success('Connection reset. You can submit a new request.')
    } catch (err: any) {
      toast.error(err?.message || 'Could not reset connection. Please try again.')
    }
  }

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

    if (connection.status === 'FAILED') {
      const reason =
        connection.failureReason ||
        connection.rejectionReason ||
        'Submission failed · Edit & resend'
      return (
        <button
          type="button"
          className="connection-status connection-status--banner connection-status--failed"
          onClick={() => router.push(`${SETUP_PATHS.connect}?mode=edit`)}
          aria-label="Community connection failed"
        >
          <span className="connection-status__banner-left">
            <span className="connection-status__icon connection-status__icon--sm connection-status__icon--failed" aria-hidden>
              <AlertTriangle size={15} />
            </span>
            <span className="connection-status__banner-text">
              <span className="connection-status__banner-title">{bannerTitle}</span>
              <span className="connection-status__banner-sub">{reason}</span>
            </span>
          </span>
          <span className="connection-status__banner-right">
            <span className="connection-status__banner-cta">
              <Pencil size={12} aria-hidden />
              <span>Edit &amp; resend</span>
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
        onClick={() => router.push(`${SETUP_PATHS.connect}?mode=edit`)}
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

  if (connection.status === 'FAILED') {
    return (
      <section
        className="connection-status connection-status--failed"
        aria-label="Community connection failed"
      >
        <div className="connection-status__top">
          <div className="connection-status__identity">
            <span className="connection-status__icon connection-status__icon--failed" aria-hidden>
              <AlertTriangle size={18} />
            </span>
            <div className="connection-status__titles">
              <span className="connection-status__company">{connection.company.name}</span>
              {unitLabel ? <span className="connection-status__unit">{unitLabel}</span> : null}
            </div>
          </div>
          <span className="connection-status__badge connection-status__badge--failed">
            Failed
          </span>
        </div>

        <p className="connection-status__message">
          {connection.failureReason ||
            connection.rejectionReason ||
            `We couldn't submit your request to ${connection.company.name}. Edit your unit details to resend, or reset to start over.`}
        </p>

        <div className="connection-status__actions">
          <button
            type="button"
            className="connection-status__action connection-status__action--primary"
            onClick={() => router.push(`${SETUP_PATHS.connect}?mode=edit`)}
          >
            <Pencil size={14} aria-hidden />
            <span>Edit &amp; resend</span>
          </button>

          <button
            type="button"
            className="connection-status__action"
            onClick={handleResetConnection}
            disabled={resetMutation.isPending}
          >
            <RotateCcw size={14} aria-hidden />
            <span>{resetMutation.isPending ? 'Resetting...' : 'Reset'}</span>
          </button>
        </div>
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

      <div className="connection-status__actions">
        <button
          type="button"
          className="connection-status__action connection-status__action--primary"
          onClick={() => router.push(`${SETUP_PATHS.connect}?mode=edit`)}
        >
          <RefreshCw size={14} aria-hidden />
          <span>Try again</span>
        </button>

        <button
          type="button"
          className="connection-status__action"
          onClick={handleResetConnection}
          disabled={resetMutation.isPending}
        >
          <RotateCcw size={14} aria-hidden />
          <span>{resetMutation.isPending ? 'Resetting...' : 'Reset'}</span>
        </button>
      </div>
    </section>
  )
}
