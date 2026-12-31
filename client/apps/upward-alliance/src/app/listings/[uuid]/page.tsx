'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Edit,
  Send,
  EyeOff,
  Archive,
  AlertCircle,
  MapPin,
  CheckCircle2,
  Share2,
  Check,
  MessageCircle,
  MoreHorizontal,
  UserPlus,
  FileText,
  Calendar,
} from 'lucide-react'
import {
  useAllianceListing,
  useAllianceProfile,
  usePublishAllianceListing,
  useUnpublishAllianceListing,
  useArchiveAllianceListing,
  useUpdateAllianceListing,
} from '@/features/alliance/hooks/useAlliance'
import { ListingReviewModal } from '@/features/alliance/components/ListingReviewModal'
import { ShareReferralModal } from '@/features/alliance/components/ShareReferralModal'
import { QuickCloseListingModal } from '@/features/alliance/components/QuickCloseListingModal'
import { ShortletHostCalendarSection } from '@/features/alliance/components/ShortletHostCalendarSection'
import {
  buildQuickReferralUrl,
  buildWhatsAppShareUrl,
  copyReferralUrl,
} from '@/features/alliance/utils/referralLink'
import { formatListingLocation } from '@/features/alliance/utils/formatLocation'
import { ConfirmationModal, useToast } from '@upward/ui'
import { ListingMediaManager } from '@/features/alliance/components/ListingMediaManager'

const STATUS_LABELS: Record<string, string> = {
  PUBLISHED: 'Published',
  DRAFT: 'Draft',
  UNPUBLISHED: 'Unpublished',
  ARCHIVED: 'Archived',
}

export default function AllianceListingDetailPage() {
  const params = useParams()
  const router = useRouter()
  const toast = useToast()
  const uuid = params?.uuid as string

  const { data: listing, isLoading: loadingListing, error: listingError } = useAllianceListing(uuid)
  const { data: profile } = useAllianceProfile()

  const publishMutation = usePublishAllianceListing()
  const unpublishMutation = useUnpublishAllianceListing()
  const archiveMutation = useArchiveAllianceListing()
  const updateMutation = useUpdateAllianceListing()

  const [showShareModal, setShowShareModal] = useState(false)
  const [showQuickCloseModal, setShowQuickCloseModal] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [showUnpublishModal, setShowUnpublishModal] = useState(false)
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [menuOpen])

  const isPending =
    publishMutation.isPending || unpublishMutation.isPending || archiveMutation.isPending

  const formatPrice = (amount: number, currency: string = 'NGN') => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const handleConfirmPublish = async () => {
    if (!uuid) return
    try {
      await publishMutation.mutateAsync(uuid)
      toast.success('Listing published successfully to the Alliance network!')
      setShowReviewModal(false)
    } catch (err: any) {
      toast.error(err.message || 'Failed to publish listing')
    }
  }

  const handleConfirmUnpublish = async () => {
    if (!uuid) return
    try {
      await unpublishMutation.mutateAsync(uuid)
      toast.success('Listing unpublished')
      setShowUnpublishModal(false)
    } catch (err: any) {
      toast.error(err.message || 'Failed to unpublish listing')
    }
  }

  const handleConfirmArchive = async () => {
    if (!uuid) return
    try {
      await archiveMutation.mutateAsync(uuid)
      toast.success('Listing archived')
      setShowArchiveModal(false)
      router.push('/listings')
    } catch (err: any) {
      toast.error(err.message || 'Failed to archive listing')
    }
  }

  if (loadingListing) {
    return (
      <div className="alliance-page-shell" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <div className="loader" style={{ margin: '0 auto 16px auto' }} />
        <p style={{ color: 'var(--text-muted)' }}>Loading listing details...</p>
      </div>
    )
  }

  if (listingError || !listing) {
    return (
      <div className="alliance-page-shell">
        <div className="alliance-gate-card">
          <div className="alliance-gate-card__icon-wrap" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            <AlertCircle size={28} />
          </div>
          <h2 className="alliance-gate-card__title">Listing Not Found</h2>
          <p className="alliance-gate-card__desc">
            The requested Alliance listing could not be found or has been removed.
          </p>
          <Link href="/listings" className="ds-neutral-btn" style={{ marginTop: 12 }}>
            <ArrowLeft size={15} />
            <span>Back to Listings</span>
          </Link>
        </div>
      </div>
    )
  }

  const isDraft = listing.status === 'DRAFT'
  const isPublished = listing.status === 'PUBLISHED'
  const isUnpublished = listing.status === 'UNPUBLISHED'
  const isArchived = listing.status === 'ARCHIVED'

  const locationText = formatListingLocation({
    address: listing.address,
    city: listing.city,
    state: listing.state,
    country: listing.country,
  })

  const fees = Array.isArray(listing.packageFees)
    ? listing.packageFees.filter((f) => Number(f.amount) > 0)
    : []
  const feesTotal = fees.reduce((sum, f) => sum + Number(f.amount || 0), 0)
  const totalPackage = (listing.price || 0) + feesTotal

  const isPublic = listing.visibility === 'ALLIANCE'
  const subFee =
    listing.subAgentCommissionRate != null && listing.subAgentCommissionRate > 0
      ? Math.round(listing.subAgentCommissionRate)
      : 0
  const extRaw =
    listing.coBrokerCommissionRate != null && listing.coBrokerCommissionRate > 0
      ? listing.coBrokerCommissionRate
      : 0
  const extFee =
    isPublic && extRaw > 0
      ? listing.coBrokerCommissionType === 'PERCENTAGE'
        ? Math.round(((listing.price || 0) * extRaw) / 100)
        : Math.round(extRaw)
      : 0
  const hasAnyFee = subFee > 0 || extFee > 0

  const specItems: string[] = []
  if (listing.propertyType) specItems.push(listing.propertyType)
  if (listing.bedrooms !== undefined && listing.bedrooms !== null) {
    specItems.push(`${listing.bedrooms} ${listing.bedrooms === 1 ? 'bed' : 'beds'}`)
  }
  if (listing.bathrooms !== undefined && listing.bathrooms !== null) {
    specItems.push(`${listing.bathrooms} ${listing.bathrooms === 1 ? 'bath' : 'baths'}`)
  }
  specItems.push(listing.targetType === 'PROPERTY' ? 'Entire property' : 'Single unit')

  const metaItems: string[] = [
    `Created ${new Date(listing.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`,
    `${listing.trackerCount ?? 0} tracking`,
  ]
  if (listing.sourceType === 'LINKED_INVENTORY') {
    const linkedName = listing.targetProperty?.name || listing.targetUnit?.unitName
    if (linkedName) metaItems.push(`Linked to ${linkedName}`)
  } else {
    metaItems.push('Independent')
  }
  if (listing.createdBy?.name) {
    metaItems.push(`By ${listing.createdBy.name}`)
  }

  const referralUrl = buildQuickReferralUrl(listing.uuid, profile?.uuid)
  const whatsAppUrl = buildWhatsAppShareUrl({
    title: listing.title,
    priceLabel: `${formatPrice(listing.price, listing.currency)}${listing.intent === 'RENT' ? ' / yr' : ''}`,
    location: locationText,
    url: referralUrl,
  })

  return (
    <div className="alliance-detail-container">
      {/* Clean Top Bar */}
      <div className="alliance-marketplace-nav">
        <Link href="/listings" className="alliance-marketplace-back-btn">
          <ArrowLeft size={16} />
          <span>Back to Listings</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!isArchived ? (
            <>
              <Link href={`/listings/${listing.uuid}/edit`} className="ds-neutral-btn">
                <Edit size={14} />
                <span>Edit</span>
              </Link>

              {isPublished ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyReferralUrl(referralUrl)
                    if (ok) {
                      setCopiedLink(true)
                      toast.success('Referral link copied. Share it on WhatsApp or with your client.')
                      setTimeout(() => setCopiedLink(false), 2500)
                    } else {
                      toast.error('Failed to copy link')
                    }
                  }}
                  className="btn btn--primary"
                  style={{
                    height: 36,
                    padding: '0 16px',
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
                  <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowReviewModal(true)}
                  disabled={isPending}
                  className="btn btn--primary"
                  style={{
                    height: 36,
                    padding: '0 16px',
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Send size={14} />
                  <span>{publishMutation.isPending ? 'Publishing...' : 'Publish'}</span>
                </button>
              )}

              <div className="alliance-listing-card__menu-wrap" ref={menuWrapRef}>
                <button
                  type="button"
                  className="ds-neutral-btn alliance-listing-card__menu-trigger"
                  style={{ width: 36, height: 36 }}
                  aria-label="More listing actions"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((prev) => !prev)}
                >
                  <MoreHorizontal size={16} />
                </button>

                {menuOpen && (
                  <div className="alliance-detail-header-menu" role="menu">
                    {isPublished && (
                      <>
                        <a
                          href={whatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="alliance-listing-card__menu-item"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                        >
                          <MessageCircle size={13} />
                          <span>Share on WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          className="alliance-listing-card__menu-item"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false)
                            setShowShareModal(true)
                          }}
                        >
                          <UserPlus size={13} />
                          <span>Log a client</span>
                        </button>
                      </>
                    )}

                    {listing.intent !== 'SHORTLET' && (
                      <button
                        type="button"
                        className="alliance-listing-card__menu-item"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          setShowQuickCloseModal(true)
                        }}
                      >
                        <CheckCircle2 size={13} />
                        <span>{listing.intent === 'SALE' ? 'Mark as sold' : 'Mark as rented'}</span>
                      </button>
                    )}

                    {isPublished && (
                      <button
                        type="button"
                        className="alliance-listing-card__menu-item alliance-listing-card__menu-item--warn"
                        role="menuitem"
                        disabled={isPending}
                        onClick={() => {
                          setMenuOpen(false)
                          setShowUnpublishModal(true)
                        }}
                      >
                        <EyeOff size={13} />
                        <span>Unpublish</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="alliance-listing-card__menu-item alliance-listing-card__menu-item--danger"
                      role="menuitem"
                      disabled={isPending}
                      onClick={() => {
                        setMenuOpen(false)
                        setShowArchiveModal(true)
                      }}
                    >
                      <Archive size={13} />
                      <span>Archive</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <span className="alliance-detail-archived-pill">Archived</span>
          )}
        </div>
      </div>

      {/* Stale Source Alert */}
      {listing.isSourceDeleted && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 10,
            background: 'var(--error-bg)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: 'var(--error)',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>The linked PM property or unit was deleted from inventory.</span>
        </div>
      )}

      {/* Calm 2-Column Sheet Layout */}
      <div className="alliance-detail-grid">
        {/* Left Sheet: Identity, Photos, Description, Quiet Metadata */}
        <section className="ds-sheet" style={{ overflow: 'hidden' }}>
          <div className="ds-section" style={{ gap: 10 }}>
            <div className="alliance-detail-eyebrow">
              <span>
                {listing.intent === 'SALE'
                  ? 'FOR SALE'
                  : listing.intent === 'SHORTLET'
                    ? 'SHORTLET'
                    : 'FOR RENT'}
              </span>
              <span>·</span>
              <span
                className={
                  isPublished
                    ? 'alliance-detail-eyebrow__published'
                    : isUnpublished
                      ? 'alliance-detail-eyebrow__warn'
                      : ''
                }
              >
                {STATUS_LABELS[listing.status] || listing.status}
              </span>
            </div>

            <h1 className="alliance-detail-title">{listing.title}</h1>

            {locationText && (
              <div className="alliance-detail-location">
                <MapPin size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                <span>{locationText}</span>
              </div>
            )}

            <div className="alliance-detail-price">
              {formatPrice(listing.price, listing.currency)}
              {listing.intent === 'RENT' && <span> /yr</span>}
              {listing.intent === 'SHORTLET' && <span> /night</span>}
            </div>

            <div className="alliance-detail-specs">
              {specItems.join(' · ')}
            </div>
          </div>

          <div className="ds-section" style={{ gap: 12 }}>
            <div className="ds-section__header">
              <h2 className="ds-section__title">Photos</h2>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {listing.media?.length || 0} / 15
              </span>
            </div>
            <ListingMediaManager
              listingUuid={uuid}
              propertyUuid={listing.targetProperty?.uuid ?? null}
              isArchived={isArchived}
              photoLabels={
                listing.intent === 'SHORTLET'
                  ? listing.shortletConfig?.photoLabels || {}
                  : undefined
              }
              onPhotoLabelChange={
                listing.intent === 'SHORTLET' && !isArchived
                  ? async (mediaUuid, label) => {
                      const prev = { ...(listing.shortletConfig?.photoLabels || {}) }
                      if (label) {
                        prev[mediaUuid] = label
                      } else {
                        delete prev[mediaUuid]
                      }
                      try {
                        await updateMutation.mutateAsync({
                          uuid: listing.uuid,
                          payload: {
                            shortletConfig: {
                              ...(listing.shortletConfig || {}),
                              photoLabels: prev,
                            },
                          },
                        })
                        toast.success(label ? `Tagged as ${label}` : 'Room tag cleared')
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to update room tag')
                      }
                    }
                  : undefined
              }
            />
          </div>

          {listing.intent === 'SHORTLET' && (
            <div id="availability">
              <ShortletHostCalendarSection listing={listing} isArchived={isArchived} />
            </div>
          )}

          <div className="ds-section" style={{ gap: 8 }}>
            <h2 className="ds-section__title">Description</h2>
            {listing.description ? (
              <p className="alliance-detail-desc">{listing.description}</p>
            ) : (
              <p className="alliance-detail-desc alliance-detail-desc--empty">
                No description yet.{' '}
                {!isArchived && (
                  <Link href={`/listings/${listing.uuid}/edit`} className="ds-text-btn">
                    Add in Edit
                  </Link>
                )}
              </p>
            )}
          </div>

          <div className="alliance-detail-meta-strip">
            {metaItems.join(' · ')}
          </div>
        </section>

        {/* Right Sticky Rail: ONE unified sheet (Total Package & Contract + Sharing) */}
        <aside className="ds-sheet alliance-detail-rail">
          {isDraft && (
            <div className="ds-section" style={{ gap: 10, background: 'var(--ivory)' }}>
              <h2 className="ds-section__title">Draft listing</h2>
              <p className="ds-section__sub" style={{ margin: 0 }}>
                Only your team can see this until you publish it.
              </p>
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                disabled={isPending}
                className="btn btn--primary"
                style={{ width: '100%', height: 36, fontSize: 13 }}
              >
                Publish listing
              </button>
            </div>
          )}

          {/* Total Package & Contract */}
          <div className="ds-section" style={{ gap: 14 }}>
            <div className="ds-section__header" style={{ alignItems: 'center' }}>
              <h2 className="ds-section__title">Total package &amp; contract</h2>
              {!isArchived && (
                <Link href={`/listings/${listing.uuid}/edit`} className="ds-text-btn">
                  Configure
                </Link>
              )}
            </div>

            <div className="alliance-detail-kv">
              <div className="alliance-detail-kv__row">
                <span>
                  {listing.intent === 'SALE'
                    ? 'Asking price'
                    : listing.intent === 'SHORTLET'
                      ? 'Nightly rate'
                      : 'Base rent'}
                </span>
                <strong>{formatPrice(listing.price, listing.currency)}</strong>
              </div>

              {fees.map((fee, idx) => (
                <div key={idx} className="alliance-detail-kv__row">
                  <span>{fee.label}</span>
                  <span>{formatPrice(fee.amount, listing.currency)}</span>
                </div>
              ))}

              <div className="alliance-detail-kv__row alliance-detail-kv__row--total">
                <span>Total package</span>
                <strong>{formatPrice(totalPackage, listing.currency)}</strong>
              </div>
            </div>

            <div className="alliance-detail-contract-row">
              <div className="alliance-detail-contract-row__label">
                <FileText size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                <span>
                  {listing.documentTemplate?.name
                    ? listing.documentTemplate.name
                    : listing.documentTemplateId
                      ? 'Contract template attached'
                      : 'No contract attached'}
                </span>
              </div>
              <Link
                href={listing.documentTemplateId ? '/templates' : `/listings/${listing.uuid}/edit`}
                className="ds-text-btn"
              >
                {listing.documentTemplateId ? 'Open studio' : 'Attach'}
              </Link>
            </div>
          </div>

          {/* Sharing & Commissions */}
          <div className="ds-section" style={{ gap: 12 }}>
            <h2 className="ds-section__title">Sharing &amp; commissions</h2>

            <div className="alliance-detail-kv">
              <div className="alliance-detail-kv__row">
                <span>Visibility</span>
                <span style={{ color: isPublic ? 'var(--forest)' : 'var(--text-secondary)', fontWeight: 500 }}>
                  {isPublic ? 'Alliance network' : 'Private (Sub-Agents)'}
                </span>
              </div>

              <div className="alliance-detail-kv__row">
                <span>Sub-Agent fee</span>
                <span>{subFee > 0 ? formatPrice(subFee, listing.currency) : '₦0'}</span>
              </div>

              {isPublic && (
                <div className="alliance-detail-kv__row">
                  <span>External Agent fee</span>
                  <span>{extFee > 0 ? formatPrice(extFee, listing.currency) : '₦0'}</span>
                </div>
              )}
            </div>

            {hasAnyFee && (
              <p className="ds-section__sub" style={{ margin: 0, fontSize: 12 }}>
                Deducted privately from the first rent at settlement.
              </p>
            )}
          </div>

          {/* Quick Actions (Published only) */}
          {isPublished && (
            <div className="ds-section" style={{ gap: 8 }}>
              {listing.intent === 'SHORTLET' ? (
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' })
                  }}
                  className="ds-neutral-btn"
                  style={{ width: '100%' }}
                >
                  <Calendar size={14} color="var(--clay)" />
                  <span>Manage availability</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowQuickCloseModal(true)}
                  className="ds-neutral-btn"
                  style={{ width: '100%' }}
                >
                  <CheckCircle2 size={14} color="var(--forest)" />
                  <span>{listing.intent === 'SALE' ? 'Mark as sold' : 'Mark as rented'}</span>
                </button>
              )}
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ds-neutral-btn"
                style={{ width: '100%', color: '#15803d' }}
              >
                <MessageCircle size={14} />
                <span>Share on WhatsApp</span>
              </a>
            </div>
          )}
        </aside>
      </div>

      {/* Modals */}
      <QuickCloseListingModal
        isOpen={showQuickCloseModal}
        onClose={() => setShowQuickCloseModal(false)}
        listing={listing}
      />

      <ShareReferralModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        listingUuid={listing.uuid}
        listingTitle={listing.title}
        listingPrice={listing.price}
        listingCurrency={listing.currency}
        listingLocation={locationText}
      />

      <ListingReviewModal
        isOpen={showReviewModal}
        listing={listing}
        onClose={() => setShowReviewModal(false)}
        onConfirmPublish={handleConfirmPublish}
        isPublishing={publishMutation.isPending}
      />

      <ConfirmationModal
        isOpen={showUnpublishModal}
        title="Unpublish Alliance Listing"
        message="Are you sure you want to unpublish this listing? It will move to Drafts and no longer be visible on the Alliance network."
        confirmLabel="Unpublish"
        confirmVariant="danger"
        onConfirm={handleConfirmUnpublish}
        onClose={() => setShowUnpublishModal(false)}
        isLoading={unpublishMutation.isPending}
      />

      <ConfirmationModal
        isOpen={showArchiveModal}
        title="Archive Alliance Listing"
        message="Are you sure you want to archive this listing? It will move to the Archived tab while preserving all historical records."
        confirmLabel="Archive"
        confirmVariant="danger"
        onConfirm={handleConfirmArchive}
        onClose={() => setShowArchiveModal(false)}
        isLoading={archiveMutation.isPending}
      />
    </div>
  )
}
