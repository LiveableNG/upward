'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Plus,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Users,
  Building2,
  Search,
  Home,
} from 'lucide-react'
import {
  useAllianceProfile,
  useAllianceListings,
  usePublishAllianceListing,
  useUnpublishAllianceListing,
  useArchiveAllianceListing,
} from '@/features/alliance/hooks/useAlliance'
import {
  AllianceListingStatus,
  AllianceListing,
} from '@/features/alliance/types/alliance.types'
import { ListingCard } from '@/features/alliance/components/ListingCard'
import { ListingReviewModal } from '@/features/alliance/components/ListingReviewModal'
import { ShareReferralModal } from '@/features/alliance/components/ShareReferralModal'
import { QuickCloseListingModal } from '@/features/alliance/components/QuickCloseListingModal'
import { buildQuickReferralUrl, copyReferralUrl } from '@/features/alliance/utils/referralLink'
import { ConfirmationModal, useToast } from '@upward/ui'

type StatusTab = 'PUBLISHED' | 'DRAFTS' | 'ARCHIVED'

export default function AllianceListingsPage() {
  const toast = useToast()

  const [scope, setScope] = useState<'MINE' | 'TEAM'>('MINE')
  const [statusTab, setStatusTab] = useState<StatusTab>('PUBLISHED')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState<number>(1)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.get('tab') === 'team') {
        setScope('TEAM')
      }
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Active modals state
  const [reviewListing, setReviewListing] = useState<AllianceListing | null>(null)
  const [shareListing, setShareListing] = useState<AllianceListing | null>(null)
  const [quickCloseListing, setQuickCloseListing] = useState<AllianceListing | null>(null)
  const [unpublishUuid, setUnpublishUuid] = useState<string | null>(null)
  const [archiveUuid, setArchiveUuid] = useState<string | null>(null)

  const queryStatus: AllianceListingStatus | undefined =
    statusTab === 'PUBLISHED'
      ? 'PUBLISHED'
      : statusTab === 'ARCHIVED'
        ? 'ARCHIVED'
        : undefined
  const draftsOnly = statusTab === 'DRAFTS'

  const { data: profile } = useAllianceProfile()
  const { data: listingsData, isLoading: loadingListings } = useAllianceListings({
    scope,
    status: queryStatus,
    draftsOnly,
    search: debouncedSearch || undefined,
    page,
    limit: 12,
  })

  const publishMutation = usePublishAllianceListing()
  const unpublishMutation = useUnpublishAllianceListing()
  const archiveMutation = useArchiveAllianceListing()

  const handleOpenPublish = (uuid: string) => {
    const listing = listingsData?.items.find((l) => l.uuid === uuid)
    if (listing) {
      setReviewListing(listing)
    }
  }

  const handleConfirmPublish = async () => {
    if (!reviewListing) return
    try {
      await publishMutation.mutateAsync(reviewListing.uuid)
      toast.success('Listing published successfully to Upward Alliance!')
      setReviewListing(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to publish listing')
    }
  }

  const handleConfirmUnpublish = async () => {
    if (!unpublishUuid) return
    try {
      await unpublishMutation.mutateAsync(unpublishUuid)
      toast.success('Listing unpublished')
      setUnpublishUuid(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to unpublish listing')
    }
  }

  const handleConfirmArchive = async () => {
    if (!archiveUuid) return
    try {
      await archiveMutation.mutateAsync(archiveUuid)
      toast.success('Listing archived')
      setArchiveUuid(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to archive listing')
    }
  }

  const listings = listingsData?.items || []
  const meta = listingsData?.meta || {
    page: 1,
    total: 0,
    totalPages: 1,
    hasSubAgents: false,
    statusCounts: undefined,
  }
  const counts = meta.statusCounts
  const showTeamTab = Boolean(meta.hasSubAgents || scope === 'TEAM')

  const tabs: Array<{ key: StatusTab; label: string; count?: number }> = [
    { key: 'PUBLISHED', label: 'Published', count: counts?.published },
    { key: 'DRAFTS', label: 'Drafts', count: counts?.draft },
    { key: 'ARCHIVED', label: 'Archived', count: counts?.archived },
  ]

  const emptyCopy: Record<StatusTab, { title: string; desc: string }> = {
    PUBLISHED: {
      title: debouncedSearch ? 'No matching published listings' : 'No published listings yet',
      desc: debouncedSearch
        ? 'Try a different search term or check the Drafts or Archived tab.'
        : 'Publish a draft or create a new listing to share it across Upward Alliance.',
    },
    DRAFTS: {
      title: debouncedSearch ? 'No matching drafts' : 'No drafts saved',
      desc: 'Unpublished listings and unfinished drafts you save will appear here.',
    },
    ARCHIVED: {
      title: debouncedSearch ? 'No matching archived listings' : 'No archived listings',
      desc: 'Listings you mark as rented or archive are kept safely here for your records.',
    },
  }

  return (
    <div>
      {/* Calm Page Header */}
      <header className="ds-page-header">
        <div>
          <h1 className="ds-page-title">Listings</h1>
          <p className="ds-page-sub">
            Manage your active units, drafts, and archived listings.
          </p>
        </div>

        <div className="ds-page-actions">
          {showTeamTab && (
            <div className="ds-subtabs" role="tablist" aria-label="Listing ownership">
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'MINE'}
                className={`ds-subtabs__btn ${scope === 'MINE' ? 'ds-subtabs__btn--active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={() => {
                  setScope('MINE')
                  setPage(1)
                }}
              >
                <Building2 size={13} />
                <span>Mine</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'TEAM'}
                className={`ds-subtabs__btn ${scope === 'TEAM' ? 'ds-subtabs__btn--active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={() => {
                  setScope('TEAM')
                  setPage(1)
                }}
              >
                <Users size={13} />
                <span>Team</span>
              </button>
            </div>
          )}

          {profile?.isEnabled && (
            <Link
              href="/listings/new"
              className="btn btn--primary"
              style={{
                height: 36,
                padding: '0 16px',
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              <Plus size={15} />
              <span>New Listing</span>
            </Link>
          )}
        </div>
      </header>

      {/* Simple Status Tabs + Search Toolbar */}
      <div className="listings-toolbar">
        <div className="ds-subtabs" role="tablist" aria-label="Listing status">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={statusTab === tab.key}
              className={`ds-subtabs__btn ${statusTab === tab.key ? 'ds-subtabs__btn--active' : ''}`}
              onClick={() => {
                setStatusTab(tab.key)
                setPage(1)
              }}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="listings-tab-count">{tab.count}</span>
              )}
            </button>
          ))}
        </div>

        <div className="listings-search">
          <Search size={14} className="listings-search__icon" />
          <input
            type="text"
            className="form-input listings-search__input"
            placeholder="Search listings..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
      </div>

      {/* Listings Grid */}
      {loadingListings ? (
        <div className="alliance-discovery-grid">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="alliance-listing-card animate-pulse"
              style={{ height: 320, opacity: 0.6 }}
            />
          ))}
        </div>
      ) : !profile?.isEnabled ? (
        <div className="alliance-gate-card">
          <div className="alliance-gate-card__icon-wrap">
            <AlertCircle size={26} />
          </div>
          <h3 className="alliance-gate-card__title">
            Verification Required to Publish Listings
          </h3>
          <p className="alliance-gate-card__desc">
            You can browse Discover, share partner listings, refer clients, and earn commissions right away. Complete verification to publish your own listings on Upward Alliance.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
            <Link href="/upgrade" className="alliance-btn alliance-btn--primary">
              Upgrade to Full Package
            </Link>
            <Link href="/verify" className="alliance-btn alliance-btn--secondary">
              Verify Account
            </Link>
          </div>
        </div>
      ) : listings.length === 0 ? (
        <div className="alliance-gate-card">
          <div className="alliance-gate-card__icon-wrap" style={{ background: 'var(--ivory-dim)', color: 'var(--text-muted)' }}>
            <Home size={24} />
          </div>
          <h3 className="alliance-gate-card__title">
            {emptyCopy[statusTab].title}
          </h3>
          <p className="alliance-gate-card__desc">
            {emptyCopy[statusTab].desc}
          </p>
          {profile?.isEnabled && statusTab === 'PUBLISHED' && !debouncedSearch && (
            <Link
              href="/listings/new"
              className="btn btn--primary"
              style={{
                marginTop: 8,
                height: 38,
                padding: '0 18px',
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                textDecoration: 'none',
              }}
            >
              <Plus size={15} />
              <span>Create first listing</span>
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="alliance-discovery-grid">
            {listings.map((listing) => (
              <ListingCard
                key={listing.uuid}
                listing={listing}
                showCreator={scope === 'TEAM'}
                onPublish={handleOpenPublish}
                onUnpublish={(uuid) => setUnpublishUuid(uuid)}
                onArchive={(uuid) => setArchiveUuid(uuid)}
                onShare={(l) => setShareListing(l)}
                onCopyLink={async (l) => {
                  const url = buildQuickReferralUrl(l.uuid, profile?.uuid)
                  const ok = await copyReferralUrl(url)
                  if (ok) {
                    toast.success('Referral link copied. Share it on WhatsApp or with your client.')
                  } else {
                    toast.error('Failed to copy referral link')
                  }
                }}
                onMarkRented={(l) => setQuickCloseListing(l)}
                isPublishing={publishMutation.isPending}
                isUnpublishing={unpublishMutation.isPending}
                isArchiving={archiveMutation.isPending}
              />
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 14,
                marginTop: 32,
              }}
            >
              <button
                type="button"
                className="ds-neutral-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
                Page {meta.page} of {meta.totalPages} ({meta.total} listings)
              </span>
              <button
                type="button"
                className="ds-neutral-btn"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(p + 1, meta.totalPages))}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Quick Offline Close Modal */}
      <QuickCloseListingModal
        isOpen={Boolean(quickCloseListing)}
        onClose={() => setQuickCloseListing(null)}
        listing={quickCloseListing}
      />

      {/* Share / Refer Client Modal */}
      <ShareReferralModal
        isOpen={Boolean(shareListing)}
        onClose={() => setShareListing(null)}
        listingUuid={shareListing?.uuid || ''}
        listingTitle={shareListing?.title || ''}
        listingPrice={shareListing?.price}
        listingCurrency={shareListing?.currency}
        listingLocation={[shareListing?.address, shareListing?.city, shareListing?.state].filter(Boolean).join(', ')}
      />

      {/* Review & Publish Modal */}
      <ListingReviewModal
        isOpen={Boolean(reviewListing)}
        listing={reviewListing}
        onClose={() => setReviewListing(null)}
        onConfirmPublish={handleConfirmPublish}
        isPublishing={publishMutation.isPending}
      />

      {/* Unpublish Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(unpublishUuid)}
        title="Unpublish Alliance Listing"
        message="Are you sure you want to unpublish this listing? It will no longer be visible on the Alliance distribution network, but you can publish it again at any time."
        confirmLabel="Unpublish"
        confirmVariant="danger"
        onConfirm={handleConfirmUnpublish}
        onClose={() => setUnpublishUuid(null)}
        isLoading={unpublishMutation.isPending}
      />

      {/* Archive Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(archiveUuid)}
        title="Archive Alliance Listing"
        message="Are you sure you want to archive this listing? It will move to the Archived tab while preserving all historical records."
        confirmLabel="Archive"
        confirmVariant="danger"
        onConfirm={handleConfirmArchive}
        onClose={() => setArchiveUuid(null)}
        isLoading={archiveMutation.isPending}
      />
    </div>
  )
}
