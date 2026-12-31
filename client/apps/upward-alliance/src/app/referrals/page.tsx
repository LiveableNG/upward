'use client'

import React, { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import {
  Users,
  Copy,
  Check,
  CheckCircle2,
  Building2,
  Phone,
  Mail,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  ArrowUpRight,
  DollarSign,
  Star,
  Activity,
  Layers,
  ChevronRight,
  ChevronDown,
  X,
  Share2,
  ExternalLink,
} from 'lucide-react'
import {
  useAllianceReferrals,
  useUpdateAllianceLeadStage,
  useCloseAllianceReferral,
} from '@/features/alliance/hooks/useAlliance'
import {
  AllianceReferral,
  AllianceLeadStage,
  AllianceReferralStatus,
} from '@/features/alliance/types/alliance.types'
import {
  ConfirmationModal,
  ControlBar,
  FilterDropdown,
  FilterGroup,
  SearchInput,
  useToast,
} from '@upward/ui'
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext'
import { ConvertReferralModal } from '@/features/alliance/components/ConvertReferralModal'
import { TotalPackageOfferModal } from '@/features/alliance/components/TotalPackageOfferModal'
import { RatingModal } from '@/features/alliance/components/RatingModal'

type SimpleStageKey =
  | 'NEW_LEAD'
  | 'VIEWING_TALKING'
  | 'CONTRACT_PAYMENT'
  | 'CLOSED'
  | 'LOST'

const SIMPLE_STAGES: {
  key: SimpleStageKey
  label: string
  matches: AllianceLeadStage[]
  targetStage: AllianceLeadStage
  nextKey?: SimpleStageKey
  nextLabel?: string
}[] = [
  {
    key: 'NEW_LEAD',
    label: 'New Lead',
    matches: ['NEW'],
    targetStage: 'NEW',
    nextKey: 'VIEWING_TALKING',
    nextLabel: 'Move to Viewing / Talking',
  },
  {
    key: 'VIEWING_TALKING',
    label: 'Viewing / Talking',
    matches: ['CONTACTED', 'INTERESTED', 'VIEWING'],
    targetStage: 'VIEWING',
    nextKey: 'CONTRACT_PAYMENT',
    nextLabel: 'Send Total Package',
  },
  {
    key: 'CONTRACT_PAYMENT',
    label: 'Contract & Payment',
    matches: ['APPLICATION'],
    targetStage: 'APPLICATION',
    nextKey: 'CLOSED',
    nextLabel: 'Mark as Closed',
  },
  {
    key: 'CLOSED',
    label: 'Closed',
    matches: ['CONVERTED'],
    targetStage: 'CONVERTED',
  },
  {
    key: 'LOST',
    label: 'Archived / Lost',
    matches: ['LOST'],
    targetStage: 'LOST',
  },
]

function toSimpleStageKey(stage?: AllianceLeadStage, status?: AllianceReferralStatus): SimpleStageKey {
  if (status === 'CLOSED' || stage === 'LOST') return 'LOST'
  if (status === 'CONVERTED' || stage === 'CONVERTED') return 'CLOSED'
  if (stage === 'APPLICATION') return 'CONTRACT_PAYMENT'
  if (stage === 'CONTACTED' || stage === 'INTERESTED' || stage === 'VIEWING') return 'VIEWING_TALKING'
  return 'NEW_LEAD'
}

/**
 * Portaled Simplified 4-Stage Lead Selector
 */
function StageDropdown({
  currentStage,
  isClosed,
  onSelect,
  onAdvance,
}: {
  currentStage: AllianceLeadStage
  isClosed: boolean
  onSelect: (stage: AllianceLeadStage) => void
  onAdvance?: () => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const currentKey = toSimpleStageKey(currentStage, isClosed ? 'CLOSED' : undefined)
  const currentStageObj = SIMPLE_STAGES.find((s) => s.key === currentKey) || SIMPLE_STAGES[0]
  const isConverted = currentKey === 'CLOSED'
  const isTerminal = isClosed || isConverted || currentKey === 'LOST'

  const selectableStages = SIMPLE_STAGES.filter((s) => {
    if (s.key === 'CLOSED') return false
    if (currentKey === 'NEW_LEAD' && s.key === 'CONTRACT_PAYMENT') return false
    return true
  })

  const canFastAdvance =
    !isTerminal &&
    Boolean(currentStageObj.nextKey) &&
    currentStageObj.nextKey !== 'CLOSED' &&
    Boolean(onAdvance)

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < 240
      setCoords({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left: rect.left,
        openUp,
      })
    }
    setIsOpen(!isOpen)
  }

  useEffect(() => {
    if (!isOpen) return
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    const handleScroll = () => setIsOpen(false)

    document.addEventListener('mousedown', handleOutsideClick)
    window.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [isOpen])

  if (isTerminal) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '5px 10px',
          borderRadius: '999px',
          fontSize: '12px',
          fontWeight: 700,
          background: isConverted ? 'rgba(22, 163, 74, 0.12)' : 'rgba(100, 116, 139, 0.12)',
          color: isConverted ? '#15803d' : '#64748b',
        }}
        title={isConverted ? 'Deal finalized and locked' : 'Lead archived or lost'}
      >
        {isConverted && <CheckCircle2 size={13} />}
        <span>{isConverted ? 'Closed' : 'Archived / Lost'}</span>
      </span>
    )
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        disabled={isTerminal}
        onClick={handleToggle}
        className="alliance-stage-selector"
        title="Change pipeline stage"
      >
        <span>{currentStageObj.label}</span>
        <ChevronDown size={12} color="#8a8a8a" />
      </button>

      {canFastAdvance && onAdvance && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onAdvance()
          }}
          className="alliance-stage-advance-btn"
          title={currentStageObj.nextLabel}
        >
          <ChevronRight size={16} />
        </button>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.openUp ? 'auto' : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : 'auto',
              left: coords.left,
              background: '#ffffff',
              borderRadius: '10px',
              border: '1px solid rgba(0, 0, 0, 0.1)',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.14)',
              padding: '6px',
              width: '195px',
              zIndex: 9999,
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#8a8a8a',
                padding: '4px 8px',
                textTransform: 'uppercase',
              }}
            >
              Move Stage
            </div>
            {selectableStages.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  onSelect(s.targetStage)
                  setIsOpen(false)
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  background: currentKey === s.key ? 'rgba(22, 101, 52, 0.08)' : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                  fontWeight: currentKey === s.key ? 700 : 500,
                  color: currentKey === s.key ? 'var(--forest)' : '#171717',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{s.label}</span>
                {currentKey === s.key && <Check size={14} />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}

export default function AllianceReferralsPage() {
  const toast = useToast()
  const { profile } = useAllianceAuth()
  const [search, setSearch] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<AllianceReferralStatus | 'ALL'>('ALL')
  const [selectedStage, setSelectedStage] = useState<SimpleStageKey | 'ALL'>('ALL')
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<
    'ALL' | 'OWNER' | 'TEAM' | 'SUB_AGENT' | 'EXTERNAL_AGENT' | 'DIRECT_INQUIRY'
  >('ALL')
  const [copiedToken, setCopiedToken] = useState<string | null>(null)
  const [convertReferral, setConvertReferral] = useState<AllianceReferral | null>(null)
  const [offerReferralUuid, setOfferReferralUuid] = useState<string | null>(null)
  const [ratingReferral, setRatingReferral] = useState<AllianceReferral | null>(null)
  const [activeDrawerReferral, setActiveDrawerReferral] = useState<AllianceReferral | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!activeDrawerReferral) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDrawerReferral(null)
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [activeDrawerReferral])

  const isReferralListingOwner = (r: AllianceReferral) => {
    if (typeof r.isListingOwner === 'boolean') return r.isListingOwner
    return Boolean(
      profile?.pmId &&
        r.listing &&
        ((r.listing as any).pmId === profile.pmId || (r.listing.pm as any)?.id === profile.pmId),
    )
  }

  const { data, isLoading, isError, error } = useAllianceReferrals({
    status: selectedStatus === 'ALL' ? undefined : selectedStatus,
    search: search.trim() || undefined,
  })

  const updateStageMutation = useUpdateAllianceLeadStage()
  const closeReferralMutation = useCloseAllianceReferral()

  const handleCopyLink = async (referral: AllianceReferral) => {
    const stage = referral.stage || referral.leadStage || 'NEW'
    const isDealStage = ['INTERESTED', 'VIEWING', 'APPLICATION', 'CONVERTED'].includes(stage)
    const token = referral.shareToken || referral.referralToken || (referral as any).token
    const payBaseUrl = (
      process.env.NEXT_PUBLIC_UPWARD_PAY_URL || 'https://upward.goodtenants.io'
    ).replace(/\/+$/, '')
    const url =
      isDealStage && token
        ? `${payBaseUrl}/alliance/deal/${token}`
        : referral.shareUrl || (token ? `${payBaseUrl}/alliance/ref/${token}` : '')

    if (!url) {
      toast.error(isDealStage ? 'Deal link not available' : 'Referral link not available')
      return
    }

    try {
      await navigator.clipboard.writeText(url)
      setCopiedToken(referral.uuid)
      toast.success(isDealStage ? 'Deal Room link copied' : 'Referral link copied')
      setTimeout(() => setCopiedToken(null), 2500)
    } catch {
      toast.error('Failed to copy link')
    }
  }

  const handleStageChange = async (referral: AllianceReferral, newStage: AllianceLeadStage) => {
    if (newStage === 'APPLICATION') {
      setActiveDrawerReferral(null)
      setOfferReferralUuid(referral.uuid)
      return
    }
    if (newStage === 'CONVERTED') {
      if (!isReferralListingOwner(referral)) return
      setActiveDrawerReferral(null)
      setConvertReferral(referral)
      return
    }
    if (newStage === 'LOST') {
      setActiveDrawerReferral(null)
      setCloseConfirmReferral(referral)
      return
    }

    try {
      await updateStageMutation.mutateAsync({
        uuid: referral.uuid,
        payload: { stage: newStage },
      })
      toast.success(`Lead moved to ${newStage.charAt(0) + newStage.slice(1).toLowerCase()}`)
      if (activeDrawerReferral?.uuid === referral.uuid) {
        setActiveDrawerReferral({
          ...activeDrawerReferral,
          stage: newStage,
          leadStage: newStage,
        })
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update lead stage')
    }
  }

  const handleAdvanceStage = (referral: AllianceReferral) => {
    const stageKey = toSimpleStageKey(referral.stage || referral.leadStage || 'NEW', referral.status)
    const current = SIMPLE_STAGES.find((s) => s.key === stageKey)
    if (!current?.nextKey) return
    const nextObj = SIMPLE_STAGES.find((s) => s.key === current.nextKey)
    if (!nextObj) return
    handleStageChange(referral, nextObj.targetStage)
  }

  const [closeConfirmReferral, setCloseConfirmReferral] = useState<AllianceReferral | null>(null)

  const handleConfirmCloseReferral = async () => {
    if (!closeConfirmReferral) return
    const targetUuid = closeConfirmReferral.uuid
    try {
      await closeReferralMutation.mutateAsync({
        uuid: targetUuid,
        payload: { reason: 'Closed by referring PM' },
      })
      toast.success('Lead marked as closed / lost. Any pending offer has been expired.')
      if (activeDrawerReferral?.uuid === targetUuid) {
        setActiveDrawerReferral({
          ...activeDrawerReferral,
          status: 'CLOSED',
          stage: 'LOST',
          leadStage: 'LOST',
        })
      }
      setCloseConfirmReferral(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to close lead')
    }
  }

  const formatPrice = (amount?: number, currency: string = 'NGN') => {
    if (amount === undefined || amount === null) return 'N/A'
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const getSourceBadgeStyle = (role?: string): React.CSSProperties => {
    switch (role) {
      case 'SUB_AGENT':
        return {
          background: 'rgba(22, 101, 52, 0.1)',
          color: 'var(--forest)',
          border: '1px solid rgba(22, 101, 52, 0.2)',
        }
      case 'EXTERNAL_AGENT':
        return {
          background: 'rgba(217, 119, 87, 0.14)',
          color: '#b45309',
          border: '1px solid rgba(217, 119, 87, 0.28)',
        }
      case 'ADMIN':
      case 'TEAM_MEMBER':
        return {
          background: 'rgba(59, 130, 246, 0.1)',
          color: '#1d4ed8',
          border: '1px solid rgba(59, 130, 246, 0.2)',
        }
      case 'DIRECT_INQUIRY':
        return {
          background: 'rgba(16, 185, 129, 0.1)',
          color: '#047857',
          border: '1px solid rgba(16, 185, 129, 0.22)',
        }
      case 'OWNER':
      default:
        return {
          background: 'var(--ivory-dim)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border)',
        }
    }
  }

  const rawReferrals = data?.items || []

  // Filter by simplified stage and source
  const referrals = rawReferrals.filter((r) => {
    const key = toSimpleStageKey(r.stage || r.leadStage || 'NEW', r.status)
    if (selectedStage !== 'ALL' && key !== selectedStage) {
      return false
    }
    if (selectedSourceFilter !== 'ALL') {
      const role = r.referralSource?.role
      if (selectedSourceFilter === 'TEAM') {
        if (role !== 'ADMIN' && role !== 'TEAM_MEMBER') return false
      } else if (role !== selectedSourceFilter) {
        return false
      }
    }
    return true
  })

  // Stage count statistics for simplified 4-stage tabs + Archived/Lost
  const stageCounts: Record<string, number> = {
    ALL: rawReferrals.length,
    NEW_LEAD: rawReferrals.filter((r) => toSimpleStageKey(r.stage || r.leadStage || 'NEW', r.status) === 'NEW_LEAD').length,
    VIEWING_TALKING: rawReferrals.filter((r) => toSimpleStageKey(r.stage || r.leadStage, r.status) === 'VIEWING_TALKING').length,
    CONTRACT_PAYMENT: rawReferrals.filter((r) => toSimpleStageKey(r.stage || r.leadStage, r.status) === 'CONTRACT_PAYMENT').length,
    CLOSED: rawReferrals.filter((r) => toSimpleStageKey(r.stage || r.leadStage, r.status) === 'CLOSED').length,
    LOST: rawReferrals.filter((r) => toSimpleStageKey(r.stage || r.leadStage, r.status) === 'LOST').length,
  }

  return (
    <div className="alliance-pipeline-page">
      {/* Header */}
      <div className="alliance-pipeline-header">
        <div className="alliance-pipeline-title-group">
          <h1>
            Referrals & Leads
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--forest)',
                background: 'rgba(22, 101, 52, 0.08)',
                padding: '3px 8px',
                borderRadius: '6px',
                border: '1px solid rgba(22, 101, 52, 0.15)',
              }}
            >
              Alliance Co-Brokerage
            </span>
          </h1>
          <p>Manage referred clients and track their property opportunities.</p>
        </div>

        <Link
          href="/discover"
          className="btn btn--primary"
          style={{
            height: '40px',
            padding: '0 16px',
            fontSize: '13.5px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            textDecoration: 'none',
          }}
        >
          <Share2 size={15} />
          <span>Discover & Refer</span>
        </Link>
      </div>

      {/* Pipeline Segmented Overview Bar */}
      <div className="alliance-pipeline-tabs">
        <button
          type="button"
          onClick={() => setSelectedStage('ALL')}
          className={`alliance-pipeline-tab ${selectedStage === 'ALL' ? 'alliance-pipeline-tab--active' : ''}`}
        >
          <span>All Leads</span>
          <span className="alliance-pipeline-tab__count">{stageCounts.ALL}</span>
        </button>

        {SIMPLE_STAGES.map((st) => (
          <button
            key={st.key}
            type="button"
            onClick={() => setSelectedStage(st.key)}
            className={`alliance-pipeline-tab ${selectedStage === st.key ? 'alliance-pipeline-tab--active' : ''}`}
          >
            <span>{st.label}</span>
            <span className="alliance-pipeline-tab__count">{stageCounts[st.key] || 0}</span>
          </button>
        ))}
      </div>

      {/* Search & Compact Filter Bar */}
      <ControlBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search client, property or contact..."
        />

        <FilterGroup>
          <FilterDropdown
            label="Stage"
            value={selectedStage}
            icon={Layers}
            options={[
              { label: 'All Stages', value: 'ALL' },
              ...SIMPLE_STAGES.map((s) => ({ label: s.label, value: s.key })),
            ]}
            onChange={(val) => setSelectedStage(val as any)}
          />

          <FilterDropdown
            label="Source"
            value={selectedSourceFilter}
            icon={UserCheck}
            options={[
              { label: 'All Sources', value: 'ALL' },
              { label: 'Owner', value: 'OWNER' },
              { label: 'Team / Admin', value: 'TEAM' },
              { label: 'Sub-Agent', value: 'SUB_AGENT' },
              { label: 'External Co-Broker', value: 'EXTERNAL_AGENT' },
              { label: 'Direct Inquiry', value: 'DIRECT_INQUIRY' },
            ]}
            onChange={(val) => setSelectedSourceFilter(val as any)}
          />

          <FilterDropdown
            label="Status"
            value={selectedStatus}
            icon={Activity}
            options={[
              { label: 'All Statuses', value: 'ALL' },
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Converted', value: 'CONVERTED' },
              { label: 'Closed / Lost', value: 'CLOSED' },
            ]}
            onChange={(val) => setSelectedStatus(val as any)}
          />
        </FilterGroup>
      </ControlBar>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="alliance-lead-card-container" style={{ padding: '24px' }}>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="animate-pulse"
              style={{
                height: '56px',
                background: '#f3f4f6',
                borderRadius: '8px',
                marginBottom: '12px',
              }}
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div
          className="alliance-lead-card-container"
          style={{
            padding: '36px',
            textAlign: 'center',
            color: 'var(--danger)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircle size={28} />
          <div style={{ fontSize: '14px', fontWeight: 600 }}>Failed to load leads</div>
          <p style={{ fontSize: '12.5px', color: '#6b6b6b', margin: 0 }}>
            {(error as any)?.message || 'An unexpected error occurred.'}
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && referrals.length === 0 && (
        <div
          className="alliance-lead-card-container"
          style={{
            padding: '64px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              background: 'rgba(22, 101, 52, 0.08)',
              color: 'var(--forest)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Users size={26} />
          </div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: '#171717' }}>
            No referrals yet
          </h3>
          <p style={{ fontSize: '13.5px', color: '#6b6b6b', maxWidth: '440px', margin: 0, lineHeight: 1.5 }}>
            {search || selectedStage !== 'ALL' || selectedSourceFilter !== 'ALL'
              ? 'No referred clients match your active filters. Try clearing search filters.'
              : 'When you refer a client to an Alliance listing, their opportunity will appear here in your sales pipeline.'}
          </p>
          <Link
            href="/discover"
            className="btn btn--primary"
            style={{ marginTop: '8px', height: '40px', padding: '0 20px', textDecoration: 'none' }}
          >
            Discover Listings
          </Link>
        </div>
      )}

      {/* Lead Pipeline Table */}
      {!isLoading && !isError && referrals.length > 0 && (
        <div className="alliance-lead-card-container">
          <table className="alliance-lead-table">
            <thead>
              <tr>
                <th style={{ width: '28%' }}>Client</th>
                <th style={{ width: '26%' }}>Property</th>
                <th style={{ width: '16%' }}>Referred By</th>
                <th style={{ width: '14%' }}>Stage</th>
                <th style={{ width: '16%', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((referral) => {
                const isClosed = referral.status === 'CLOSED' || (referral.stage || referral.leadStage) === 'LOST'
                const referralStage = referral.stage || referral.leadStage || 'NEW'
                const clientDisplayName = referral.clientName || referral.clientEmail || 'Unnamed Prospect'

                return (
                  <tr
                    key={referral.uuid}
                    className="alliance-lead-row"
                    onClick={() => setActiveDrawerReferral(referral)}
                  >
                    {/* Client Column */}
                    <td>
                      <div className="alliance-client-cell">
                        <div className="alliance-client-avatar">
                          {clientDisplayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="alliance-client-name">
                            <span>{clientDisplayName}</span>
                            {referral.matchedUser && (
                              <span
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 600,
                                  color: 'var(--forest)',
                                  background: 'rgba(22, 101, 52, 0.08)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                }}
                                title="Matched to registered Upward user"
                              >
                                Upward User
                              </span>
                            )}
                          </div>
                          <div className="alliance-client-contacts">
                            {referral.clientEmail && <span>{referral.clientEmail}</span>}
                            {referral.clientEmail && referral.clientPhone && <span>·</span>}
                            {referral.clientPhone && <span>{referral.clientPhone}</span>}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Property Column */}
                    <td>
                      {referral.listing ? (
                        <div>
                          <Link
                            href={
                              isReferralListingOwner(referral)
                                ? `/listings/${referral.listing.uuid}`
                                : `/discover/${referral.listing.uuid}`
                            }
                            onClick={(e) => e.stopPropagation()}
                            className="alliance-lead-prop-title"
                          >
                            <span>{referral.listing.title}</span>
                            <ArrowUpRight size={13} color="#8a8a8a" />
                          </Link>
                          <div className="alliance-lead-prop-meta">
                            {[referral.listing.city, referral.listing.state].filter(Boolean).join(', ')}
                            {referral.listing.pm && (
                              <span> · {referral.listing.pm.companyName || referral.listing.pm.name}</span>
                            )}
                          </div>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--forest)', marginTop: '2px' }}>
                            {formatPrice(referral.listing.price, referral.listing.currency)}
                            {referral.listing.intent === 'SHORTLET' ? ' / night' : ''}
                          </div>
                          {referral.listing.intent === 'SHORTLET' &&
                            referral.latestOffer?.checkInDate &&
                            referral.latestOffer?.checkOutDate && (
                              <div style={{ fontSize: '11.5px', color: '#525252', marginTop: '2px' }}>
                                {new Date(referral.latestOffer.checkInDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                                {' - '}
                                {new Date(referral.latestOffer.checkOutDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                                {' · '}
                                {referral.latestOffer.nightsCount || 1} night
                                {(referral.latestOffer.nightsCount || 1) > 1 ? 's' : ''}
                              </div>
                            )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '12.5px', color: '#8a8a8a' }}>No property attached</span>
                      )}
                    </td>

                    {/* Referred By / Source Column */}
                    <td>
                      {referral.referralSource ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                          <span
                            style={{
                              fontSize: '12.5px',
                              fontWeight: 600,
                              color: '#171717',
                              lineHeight: 1.25,
                            }}
                          >
                            {referral.referralSource.name}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: 600,
                              lineHeight: 1.3,
                              ...getSourceBadgeStyle(referral.referralSource.role),
                            }}
                          >
                            {referral.referralSource.roleLabel}
                          </span>
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: '#8a8a8a' }}>Direct</span>
                      )}
                    </td>

                    {/* Pipeline Stage Column (Portaled 4-Stage Dropdown) */}
                    <td>
                      <StageDropdown
                        currentStage={referralStage}
                        isClosed={isClosed}
                        onSelect={(s) => handleStageChange(referral, s)}
                        onAdvance={() => handleAdvanceStage(referral)}
                      />
                    </td>

                    {/* Actions Column */}
                    <td style={{ textAlign: 'right' }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isClosed &&
                          ['INTERESTED', 'VIEWING', 'APPLICATION', 'CONVERTED'].includes(
                            referralStage,
                          ) && (
                            <button
                              type="button"
                              onClick={() => setOfferReferralUuid(referral.uuid)}
                              className={
                                referralStage === 'CONVERTED'
                                  ? 'btn btn--secondary'
                                  : 'btn btn--primary'
                              }
                              style={{
                                height: '32px',
                                padding: '0 10px',
                                fontSize: '12px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              title={
                                referralStage === 'CONVERTED'
                                  ? 'View Signed Agreement & Proof'
                                  : 'Define Total Package & Tenancy Contract'
                              }
                            >
                              <DollarSign size={13} />
                              <span>
                                {referralStage === 'CONVERTED'
                                  ? 'Signed Proof'
                                  : referral.listing?.intent === 'SHORTLET'
                                    ? 'Review Booking'
                                    : 'Total Package'}
                              </span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => handleCopyLink(referral)}
                          className="btn btn--secondary"
                          style={{
                            height: '32px',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          title={
                            ['INTERESTED', 'VIEWING', 'APPLICATION', 'CONVERTED'].includes(
                              referralStage,
                            )
                              ? 'Copy prospect Deal Room link'
                              : 'Copy client referral link'
                          }
                        >
                          {copiedToken === referral.uuid ? (
                            <>
                              <Check size={13} color="var(--forest)" />
                              <span style={{ color: 'var(--forest)' }}>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>
                                {['INTERESTED', 'VIEWING', 'APPLICATION', 'CONVERTED'].includes(
                                  referralStage,
                                )
                                  ? 'Deal Link'
                                  : 'Copy Link'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Lead Detail Drawer (Slide-Over) */}
      {activeDrawerReferral &&
        mounted &&
        createPortal(
          <div
            className="alliance-drawer-overlay"
            onClick={() => setActiveDrawerReferral(null)}
          >
            <div className="alliance-drawer" onClick={(e) => e.stopPropagation()}>
              {/* Drawer Header */}
              <div className="alliance-drawer__header">
                <div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: '#171717' }}>
                    {activeDrawerReferral.clientName || activeDrawerReferral.clientEmail || 'Client Opportunity'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                    <span style={{ fontSize: '12px', color: '#8a8a8a' }}>
                      Referred {new Date(activeDrawerReferral.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveDrawerReferral(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#8a8a8a',
                    padding: '6px',
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="alliance-drawer__body">
                {/* Next Action Shortcut */}
                {activeDrawerReferral.status !== 'CLOSED' && (() => {
                  const drawerStageKey = toSimpleStageKey(
                    activeDrawerReferral.stage || activeDrawerReferral.leadStage || 'NEW',
                    activeDrawerReferral.status,
                  )
                  const canConfirmOfflineClose = isReferralListingOwner(activeDrawerReferral)
                  return (
                    <div
                      style={{
                        background: 'rgba(22, 101, 52, 0.05)',
                        border: '1px solid rgba(22, 101, 52, 0.15)',
                        borderRadius: '12px',
                        padding: '16px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          color: 'var(--forest)',
                          marginBottom: '4px',
                        }}
                      >
                        Suggested Next Action
                      </div>
                      <div style={{ fontSize: '13.5px', color: '#171717', fontWeight: 600, marginBottom: '12px' }}>
                        {drawerStageKey === 'NEW_LEAD' &&
                          'Follow up with the prospect to arrange viewing or share details.'}
                        {drawerStageKey === 'VIEWING_TALKING' &&
                          'Confirm interest and move forward to contract and payment.'}
                        {drawerStageKey === 'CONTRACT_PAYMENT' &&
                          (canConfirmOfflineClose
                            ? 'Wait for online payment or record offline payment to close the deal.'
                            : 'Waiting for the tenant to complete payment or for the listing owner to confirm.')}
                        {drawerStageKey === 'CLOSED' &&
                          'Deal completed. Rate your co-brokerage partner.'}
                      </div>

                      {drawerStageKey !== 'CLOSED' &&
                        (drawerStageKey !== 'CONTRACT_PAYMENT' || canConfirmOfflineClose) && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStage(activeDrawerReferral)}
                            className="btn btn--primary"
                            style={{
                              width: '100%',
                              height: '40px',
                              fontSize: '13.5px',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>
                              {SIMPLE_STAGES.find((s) => s.key === drawerStageKey)?.nextLabel ||
                                'Advance Stage'}
                            </span>
                            <ChevronRight size={15} />
                          </button>
                        )}

                      {drawerStageKey === 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRatingReferral(activeDrawerReferral)
                            setActiveDrawerReferral(null)
                          }}
                          className="btn btn--secondary"
                          style={{ width: '100%', height: '38px', fontSize: '13px', fontWeight: 600, color: '#eab308' }}
                        >
                          <Star size={14} />
                          <span>Rate Co-Broker Experience</span>
                        </button>
                      )}
                    </div>
                  )
                })()}

                {/* Referral Source / Owner Attribution */}
                {activeDrawerReferral.referralSource && (
                  <div>
                    <div className="alliance-drawer-section-label">Referred By</div>
                    <div
                      style={{
                        background: '#fafaf9',
                        border: '1px solid rgba(0, 0, 0, 0.06)',
                        borderRadius: '12px',
                        padding: '14px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#171717' }}>
                          {activeDrawerReferral.referralSource.name}
                        </div>
                        {activeDrawerReferral.referralSource.companyName &&
                          activeDrawerReferral.referralSource.companyName !==
                            activeDrawerReferral.referralSource.name && (
                            <div style={{ fontSize: '12px', color: '#6b6b6b', marginTop: '2px' }}>
                              {activeDrawerReferral.referralSource.companyName}
                            </div>
                          )}
                      </div>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '11px',
                          fontWeight: 600,
                          flexShrink: 0,
                          ...getSourceBadgeStyle(activeDrawerReferral.referralSource.role),
                        }}
                      >
                        {activeDrawerReferral.referralSource.roleLabel}
                      </span>
                    </div>
                  </div>
                )}

                {/* Client Information */}
                <div>
                  <div className="alliance-drawer-section-label">Client Details</div>
                  <div
                    style={{
                      background: '#fafaf9',
                      border: '1px solid rgba(0, 0, 0, 0.06)',
                      borderRadius: '12px',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#171717' }}>
                      {activeDrawerReferral.clientName || 'Unnamed Client'}
                    </div>
                    {activeDrawerReferral.clientEmail && (
                      <a
                        href={`mailto:${activeDrawerReferral.clientEmail}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '13px',
                          color: '#171717',
                          textDecoration: 'none',
                        }}
                      >
                        <Mail size={14} color="#8a8a8a" />
                        <span>{activeDrawerReferral.clientEmail}</span>
                      </a>
                    )}
                    {activeDrawerReferral.clientPhone && (
                      <a
                        href={`tel:${activeDrawerReferral.clientPhone}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '13px',
                          color: '#171717',
                          textDecoration: 'none',
                        }}
                      >
                        <Phone size={14} color="#8a8a8a" />
                        <span>{activeDrawerReferral.clientPhone}</span>
                      </a>
                    )}
                    {activeDrawerReferral.clientNotes && (
                      <div
                        style={{
                          borderTop: '1px solid rgba(0, 0, 0, 0.06)',
                          paddingTop: '10px',
                          fontSize: '12.5px',
                          color: '#6b6b6b',
                        }}
                      >
                        <strong style={{ color: '#171717' }}>Private Notes:</strong>{' '}
                        {activeDrawerReferral.clientNotes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Property Details */}
                {activeDrawerReferral.listing && (
                  <div>
                    <div className="alliance-drawer-section-label">Property Opportunity</div>
                    <div
                      style={{
                        background: '#fafaf9',
                        border: '1px solid rgba(0, 0, 0, 0.06)',
                        borderRadius: '12px',
                        padding: '16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <Link
                        href={
                          isReferralListingOwner(activeDrawerReferral)
                            ? `/listings/${activeDrawerReferral.listing.uuid}`
                            : `/discover/${activeDrawerReferral.listing.uuid}`
                        }
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: '#171717',
                          textDecoration: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span>{activeDrawerReferral.listing.title}</span>
                        <ExternalLink size={13} color="#8a8a8a" />
                      </Link>
                      <div style={{ fontSize: '12px', color: '#6b6b6b' }}>
                        {[
                          activeDrawerReferral.listing.address,
                          activeDrawerReferral.listing.city,
                          activeDrawerReferral.listing.state,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--forest)' }}>
                        {formatPrice(
                          activeDrawerReferral.listing.price,
                          activeDrawerReferral.listing.currency,
                        )}
                        {activeDrawerReferral.listing.intent === 'SHORTLET' ? ' / night' : ''}
                      </div>
                      {activeDrawerReferral.listing.intent === 'SHORTLET' &&
                        activeDrawerReferral.latestOffer?.checkInDate &&
                        activeDrawerReferral.latestOffer?.checkOutDate && (
                          <div style={{ fontSize: '12px', color: '#404040', fontWeight: 600 }}>
                            {new Date(activeDrawerReferral.latestOffer.checkInDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                            {' - '}
                            {new Date(activeDrawerReferral.latestOffer.checkOutDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                            {' · '}
                            {activeDrawerReferral.latestOffer.nightsCount || 1} night
                            {(activeDrawerReferral.latestOffer.nightsCount || 1) > 1 ? 's' : ''}
                          </div>
                        )}
                      {activeDrawerReferral.listing.pm && (
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: '#8a8a8a',
                            borderTop: '1px solid rgba(0, 0, 0, 0.06)',
                            paddingTop: '6px',
                          }}
                        >
                          Listing Owner:{' '}
                          <strong>
                            {activeDrawerReferral.listing.pm.companyName ||
                              activeDrawerReferral.listing.pm.name}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Vertical Pipeline Timeline (4 Clear Stages) */}
                <div>
                  <div className="alliance-drawer-section-label">Pipeline History</div>
                  <div className="alliance-timeline">
                    {(() => {
                      const drawerStageKey = toSimpleStageKey(
                        activeDrawerReferral.stage || activeDrawerReferral.leadStage || 'NEW',
                        activeDrawerReferral.status,
                      )
                      const activeTimeline = SIMPLE_STAGES.slice(0, 4)
                      const currentStageIndex = activeTimeline.findIndex(
                        (s) => s.key === drawerStageKey,
                      )

                      return activeTimeline.map((stage, idx) => {
                        const isCompleted = currentStageIndex > idx
                        const isCurrent = drawerStageKey === stage.key

                        return (
                          <div key={stage.key} className="alliance-timeline-node">
                            <div
                              className={`alliance-timeline-dot ${
                                isCurrent
                                  ? 'alliance-timeline-dot--active'
                                  : isCompleted
                                  ? 'alliance-timeline-dot--completed'
                                  : ''
                              }`}
                            >
                              {isCompleted && <Check size={10} />}
                            </div>
                            <div
                              className={`alliance-timeline-label ${
                                isCurrent ? 'alliance-timeline-label--active' : ''
                              }`}
                            >
                              {stage.label}
                            </div>
                            {isCurrent && (
                              <span style={{ fontSize: '11px', color: '#8a8a8a' }}>
                                Current active stage
                              </span>
                            )}
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>

                {/* Drawer Footer Actions */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    borderTop: '1px solid rgba(0, 0, 0, 0.08)',
                    paddingTop: '18px',
                    marginTop: 'auto',
                  }}
                >
                  {activeDrawerReferral.status !== 'CLOSED' &&
                    activeDrawerReferral.stage !== 'CONVERTED' && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetUuid = activeDrawerReferral.uuid
                          setActiveDrawerReferral(null)
                          setOfferReferralUuid(targetUuid)
                        }}
                        className="btn btn--primary"
                        style={{
                          width: '100%',
                          height: '40px',
                          fontSize: '13px',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <DollarSign size={14} />
                        <span>
                          {activeDrawerReferral.listing?.intent === 'SHORTLET'
                            ? 'Review Booking & Dates'
                            : activeDrawerReferral.listing?.intent === 'SALE'
                              ? 'Purchase Offer & Agreement'
                              : 'Total Package & Contract'}
                        </span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => handleCopyLink(activeDrawerReferral)}
                    className="btn btn--secondary"
                    style={{ width: '100%', height: '40px', fontSize: '13px', fontWeight: 600 }}
                  >
                    <Copy size={14} />
                    <span>
                      {['INTERESTED', 'VIEWING', 'APPLICATION', 'CONVERTED'].includes(
                        activeDrawerReferral.stage || activeDrawerReferral.leadStage || 'NEW',
                      )
                        ? 'Copy Deal Room Link'
                        : 'Copy Referral Link'}
                    </span>
                  </button>

                  {activeDrawerReferral.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeDrawerReferral
                        setActiveDrawerReferral(null)
                        setCloseConfirmReferral(target)
                      }}
                      className="btn btn--text"
                      style={{ color: '#dc2626', fontSize: '12.5px', height: '32px' }}
                    >
                      Close Lead / Mark as Lost
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Convert Referral Modal */}
      {convertReferral && (
        <ConvertReferralModal
          isOpen={Boolean(convertReferral)}
          onClose={() => setConvertReferral(null)}
          referral={convertReferral}
        />
      )}

      {/* Total Package Offer & Contract Modal */}
      <TotalPackageOfferModal
        isOpen={Boolean(offerReferralUuid)}
        onClose={() => setOfferReferralUuid(null)}
        referralUuid={offerReferralUuid}
      />

      {/* Rating Modal */}
      {ratingReferral && (
        <RatingModal
          isOpen={Boolean(ratingReferral)}
          onClose={() => setRatingReferral(null)}
          referral={ratingReferral}
        />
      )}

      {/* Close / Mark Lead as Lost Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(closeConfirmReferral)}
        title="Mark Lead as Lost?"
        message={
          closeConfirmReferral
            ? `Are you sure you want to close ${closeConfirmReferral.clientName}'s lead for "${closeConfirmReferral.listing?.title || 'this listing'}"? Any pending unpaid offer will expire immediately and the client will be notified.`
            : 'Are you sure you want to close this lead and mark it as lost?'
        }
        confirmLabel="Mark as Lost"
        confirmVariant="danger"
        onConfirm={handleConfirmCloseReferral}
        onClose={() => setCloseConfirmReferral(null)}
        isLoading={closeReferralMutation.isPending}
      />
    </div>
  )
}
