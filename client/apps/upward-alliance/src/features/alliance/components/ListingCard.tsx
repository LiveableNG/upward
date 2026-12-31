'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Building2,
  Home,
  AlertCircle,
  Eye,
  Edit,
  Send,
  EyeOff,
  Archive,
  MapPin,
  Share2,
  CheckCircle2,
  Check,
  MoreHorizontal,
  Calendar,
} from 'lucide-react'
import { AllianceListing } from '../types/alliance.types'
import { formatListingLocation } from '../utils/formatLocation'

interface ListingCardProps {
  listing: AllianceListing
  showCreator?: boolean
  onPublish?: (uuid: string) => void
  onUnpublish?: (uuid: string) => void
  onArchive?: (uuid: string) => void
  onShare?: (listing: AllianceListing) => void
  onCopyLink?: (listing: AllianceListing) => void
  onMarkRented?: (listing: AllianceListing) => void
  isPublishing?: boolean
  isUnpublishing?: boolean
  isArchiving?: boolean
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  PUBLISHED: { label: 'Published', className: 'alliance-listing-card__status-pill--published' },
  DRAFT: { label: 'Draft', className: 'alliance-listing-card__status-pill--draft' },
  UNPUBLISHED: { label: 'Unpublished', className: 'alliance-listing-card__status-pill--unpublished' },
  ARCHIVED: { label: 'Archived', className: 'alliance-listing-card__status-pill--archived' },
}

export function ListingCard({
  listing,
  showCreator = false,
  onPublish,
  onUnpublish,
  onArchive,
  onShare,
  onCopyLink,
  onMarkRented,
  isPublishing,
  isUnpublishing,
  isArchiving,
}: ListingCardProps) {
  const [copied, setCopied] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuWrapRef = useRef<HTMLDivElement>(null)
  const isActionPending = isPublishing || isUnpublishing || isArchiving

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

  const formatPrice = (amount: number, currency: string = 'NGN') => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const statusInfo = STATUS_META[listing.status] || STATUS_META.DRAFT!
  const hasMedia = Boolean(listing.media && listing.media.length > 0 && listing.media[0]?.publicUrl)
  const isArchived = listing.status === 'ARCHIVED'
  const isPublished = listing.status === 'PUBLISHED'
  const isDraftOrUnpublished = listing.status === 'DRAFT' || listing.status === 'UNPUBLISHED'
  const isShortlet = listing.intent === 'SHORTLET'
  const isSale = listing.intent === 'SALE'

  const locationText = formatListingLocation({
    address: listing.address,
    city: listing.city,
    state: listing.state,
  })

  const creatorName = listing.postedBy?.name || listing.createdBy?.name || null
  const createdDateLabel = new Date(listing.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  const metaParts: string[] = []
  if (isShortlet) {
    const minN = Math.max(1, Number(listing.shortletConfig?.minNights || 1))
    const maxG = Math.max(1, Number(listing.shortletConfig?.maxGuests || 2))
    metaParts.push(`${minN}+ night${minN > 1 ? 's' : ''}`)
    metaParts.push(`${maxG} guest${maxG > 1 ? 's' : ''}`)
    metaParts.push(listing.shortletConfig?.requireHostApproval ? 'Host approval' : 'Instant Book')
  } else {
    metaParts.push(createdDateLabel)
    if ((listing.trackerCount ?? 0) > 0) {
      metaParts.push(`${listing.trackerCount} tracking`)
    }
  }
  if (showCreator && creatorName) {
    metaParts.push(`By ${creatorName}`)
  }

  return (
    <article
      className={`alliance-listing-card ${isArchived ? 'alliance-listing-card--archived' : ''}`}
    >
      {/* Photo-first header with single status pill */}
      <div className="alliance-listing-card__photo-wrap">
        <Link href={`/listings/${listing.uuid}`} className="alliance-listing-card__photo-link">
          {hasMedia ? (
            <img
              src={listing.media![0]!.publicUrl}
              alt={listing.title}
              className="alliance-listing-card__media-img"
            />
          ) : (
            <div className="alliance-listing-card__photo-empty">
              {listing.targetType === 'PROPERTY' ? (
                <Building2 size={28} strokeWidth={1.5} style={{ opacity: 0.45 }} />
              ) : (
                <Home size={28} strokeWidth={1.5} style={{ opacity: 0.45 }} />
              )}
              <span>No photo</span>
            </div>
          )}
        </Link>

        <span className={`alliance-listing-card__status-pill ${statusInfo.className}`}>
          {statusInfo.label}
        </span>
      </div>

      {/* Minimal Card Body */}
      <div className="alliance-listing-card__body">
        <div className="alliance-listing-card__price-row">
          <div className="alliance-listing-card__price">
            {formatPrice(listing.price, listing.currency)}
            {listing.intent === 'RENT' ? (
              <span className="alliance-listing-card__period"> /yr</span>
            ) : listing.intent === 'SHORTLET' ? (
              <span className="alliance-listing-card__period"> /night</span>
            ) : (
              <span className="alliance-listing-card__period"> · For Sale</span>
            )}
          </div>
          <span
            className="alliance-listing-card__type"
            style={{
              fontWeight: 700,
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 999,
              background: isShortlet
                ? 'rgba(217, 119, 87, 0.12)'
                : isSale
                  ? 'rgba(22, 101, 52, 0.1)'
                  : 'var(--surface, #f5f4f0)',
              color: isShortlet
                ? 'var(--clay, #d97757)'
                : isSale
                  ? '#166534'
                  : 'var(--text-secondary, #4a4642)',
            }}
          >
            {isShortlet ? 'Shortlet' : isSale ? 'For Sale' : 'For Rent'}
          </span>
        </div>

        <h3 className="alliance-listing-card__title" title={listing.title}>
          <Link href={`/listings/${listing.uuid}`} className="alliance-listing-card__title-link">
            {listing.title}
          </Link>
        </h3>

        {locationText && (
          <div className="alliance-listing-card__location" title={locationText}>
            <MapPin size={12} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
            <span>{locationText}</span>
          </div>
        )}

        <div className="alliance-listing-card__meta-line">
          {metaParts.join(' · ')}
        </div>

        {listing.isSourceDeleted && (
          <div className="alliance-listing-card__warning">
            <AlertCircle size={13} style={{ flexShrink: 0 }} />
            <span>Linked property or unit was deleted.</span>
          </div>
        )}
      </div>

      {/* Clean Single-Line Footer Actions (zero wrapping) */}
      <div className="alliance-listing-card__footer">
        {isArchived ? (
          <Link
            href={`/listings/${listing.uuid}`}
            className="ds-neutral-btn alliance-listing-card__action-fill"
          >
            <Eye size={13} />
            <span>View details</span>
          </Link>
        ) : (
          <div className="alliance-listing-card__action-row">
            {isPublished && (onCopyLink || onShare) && (
              <button
                type="button"
                onClick={() => {
                  if (onCopyLink) {
                    onCopyLink(listing)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2500)
                  } else if (onShare) {
                    onShare(listing)
                  }
                }}
                className="btn btn--primary alliance-listing-card__action-primary"
                title="Copy personal referral link"
              >
                {copied ? <Check size={13} /> : <Share2 size={13} />}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>
            )}

            {isDraftOrUnpublished && onPublish && (
              <button
                type="button"
                onClick={() => onPublish(listing.uuid)}
                disabled={isActionPending}
                className="btn btn--primary alliance-listing-card__action-primary"
              >
                <Send size={13} />
                <span>{isPublishing ? 'Publishing...' : 'Publish'}</span>
              </button>
            )}

            {isPublished && isShortlet && (
              <Link
                href={`/listings/${listing.uuid}#availability`}
                className="ds-neutral-btn alliance-listing-card__action-secondary"
                title="Manage availability calendar and bookings"
              >
                <Calendar size={13} />
                <span>Manage dates</span>
              </Link>
            )}

            {isPublished && !isShortlet && onMarkRented && (
              <button
                type="button"
                onClick={() => onMarkRented(listing)}
                className="ds-neutral-btn alliance-listing-card__action-secondary"
                title={isSale ? 'Mark as sold and close offline deal' : 'Mark as rented and close offline deal'}
              >
                <CheckCircle2 size={13} />
                <span>{isSale ? 'Mark sold' : 'Mark rented'}</span>
              </button>
            )}

            {isDraftOrUnpublished && (
              <Link
                href={`/listings/${listing.uuid}/edit`}
                className="ds-neutral-btn alliance-listing-card__action-secondary"
              >
                <Edit size={13} />
                <span>Edit</span>
              </Link>
            )}

            <div className="alliance-listing-card__menu-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="ds-neutral-btn alliance-listing-card__menu-trigger"
                aria-label={`More actions for ${listing.title}`}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <MoreHorizontal size={15} />
              </button>

              {menuOpen && (
                <div className="alliance-listing-card__menu" role="menu">
                  <Link
                    href={`/listings/${listing.uuid}`}
                    className="alliance-listing-card__menu-item"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Eye size={13} />
                    <span>View details</span>
                  </Link>

                  <Link
                    href={`/listings/${listing.uuid}/edit`}
                    className="alliance-listing-card__menu-item"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Edit size={13} />
                    <span>Edit listing</span>
                  </Link>

                  {isDraftOrUnpublished && !isShortlet && onMarkRented && (
                    <button
                      type="button"
                      className="alliance-listing-card__menu-item"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onMarkRented(listing)
                      }}
                    >
                      <CheckCircle2 size={13} />
                      <span>{isSale ? 'Mark sold' : 'Mark rented'}</span>
                    </button>
                  )}

                  {isPublished && onUnpublish && (
                    <button
                      type="button"
                      className="alliance-listing-card__menu-item alliance-listing-card__menu-item--warn"
                      role="menuitem"
                      disabled={isActionPending}
                      onClick={() => {
                        setMenuOpen(false)
                        onUnpublish(listing.uuid)
                      }}
                    >
                      <EyeOff size={13} />
                      <span>Unpublish</span>
                    </button>
                  )}

                  {onArchive && (
                    <button
                      type="button"
                      className="alliance-listing-card__menu-item alliance-listing-card__menu-item--danger"
                      role="menuitem"
                      disabled={isActionPending}
                      onClick={() => {
                        setMenuOpen(false)
                        onArchive(listing.uuid)
                      }}
                    >
                      <Archive size={13} />
                      <span>Archive</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
