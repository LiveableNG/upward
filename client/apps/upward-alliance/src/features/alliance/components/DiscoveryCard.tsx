'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  MapPin,
  Bed,
  Bath,
  ImageIcon,
  ShieldCheck,
  Bookmark,
  BookmarkCheck,
  Share2,
  Check,
  MessageCircle,
  Star,
} from 'lucide-react'
import { AllianceDiscoveredListingSummary } from '../types/alliance.types'
import {
  useAllianceProfile,
  useTrackAllianceListing,
  useUntrackAllianceListing,
} from '../hooks/useAlliance'
import { useToast } from '@upward/ui'
import {
  buildQuickReferralUrl,
  buildWhatsAppShareUrl,
  copyReferralUrl,
} from '../utils/referralLink'
import { getAllianceListingImage, ALLIANCE_REAL_ESTATE_PLACEHOLDERS } from '../utils/allianceImages'
import { formatListingLocation } from '../utils/formatLocation'

interface DiscoveryCardProps {
  listing: AllianceDiscoveredListingSummary
  shareToken?: string
  onInspect?: (listingUuid: string) => void
}

export function DiscoveryCard({ listing, shareToken, onInspect }: DiscoveryCardProps) {
  const toast = useToast()
  const { data: profile } = useAllianceProfile()
  const trackMutation = useTrackAllianceListing()
  const untrackMutation = useUntrackAllianceListing()
  const [copied, setCopied] = useState(false)

  const isTracked = Boolean(listing.isTrackedByCurrentPm)
  const isPending = trackMutation.isPending || untrackMutation.isPending

  const detailHref = shareToken
    ? `/discover/${listing.uuid}?shareToken=${encodeURIComponent(shareToken)}`
    : `/discover/${listing.uuid}`

  const handleToggleTrack = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    if (isPending) return

    try {
      if (isTracked) {
        await untrackMutation.mutateAsync(listing.uuid)
        toast.success('Listing removed from your tracked opportunities')
      } else {
        await trackMutation.mutateAsync(listing.uuid)
        toast.success('Listing added to your tracked opportunities')
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update tracking state')
    }
  }

  const formatPrice = (amount: number, currency: string = 'NGN') => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const primaryImage = getAllianceListingImage(listing)
  const mediaCount = listing.mediaCount ?? (listing.media ? listing.media.length : 0)

  const locationText =
    formatListingLocation({
      address: listing.address,
      city: listing.city,
      state: listing.state,
    }) || 'Nigeria'

  const ownerName = listing.pm?.companyName || listing.pm?.name || 'Alliance Property Manager'
  const ownerTitle = listing.pm?.allianceProfile?.pmTitle
  const activeQualifications =
    listing.pm?.qualifications
      ?.map((q) => q.qualification)
      ?.filter((q) => q.isActive) || []

  const isSubAgentViewer = listing.viewerRoleForListing === 'SUB_AGENT'
  const rawFee = isSubAgentViewer
    ? (listing.subAgentCommissionRate ?? 0)
    : (listing.coBrokerCommissionRate ?? 0)
  const agentFee =
    rawFee > 0
      ? !isSubAgentViewer && listing.coBrokerCommissionType === 'PERCENTAGE'
        ? Math.round((listing.price * rawFee) / 100)
        : Math.round(rawFee)
      : 0

  const ratingScore =
    listing.ratingSummary?.averageScore ||
    (listing.pm as any)?.ratingSummary?.averageScore ||
    0
  const ratingCount =
    listing.ratingSummary?.totalRatings ??
    (listing.pm as any)?.ratingSummary?.totalRatings ??
    0
  const hasRating = ratingCount > 0 || ratingScore > 0

  return (
    <article className="alliance-discovery-card">
      {/* Media Cover Image */}
      <div className="alliance-discovery-card__media">
        <Link
          href={detailHref}
          onClick={() => onInspect?.(listing.uuid)}
          className="alliance-discovery-card__media-link"
          aria-label={`View ${listing.title}`}
        >
          <img
            src={primaryImage}
            alt={listing.title}
            className="alliance-discovery-card__img"
            onError={(e) => {
              const target = e.currentTarget
              target.onerror = null
              target.src = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0]
            }}
          />
        </Link>

        {/* Single Intent Badge */}
        <div className="alliance-discovery-card__badge-row">
          <span
            className={`alliance-discovery-card__pill ${
              listing.intent === 'SALE'
                ? 'alliance-discovery-card__pill--sale'
                : 'alliance-discovery-card__pill--rent'
            }`}
          >
            {listing.intent === 'SALE'
              ? 'FOR SALE'
              : listing.intent === 'SHORTLET'
                ? 'SHORTLET'
                : 'FOR RENT'}
          </span>
        </div>

        {/* Track Bookmark Button */}
        <button
          type="button"
          onClick={handleToggleTrack}
          disabled={isPending}
          className={`alliance-discovery-card__bookmark-btn ${
            isTracked ? 'alliance-discovery-card__bookmark-btn--active' : ''
          }`}
          title={isTracked ? 'Tracking (Click to untrack)' : 'Track opportunity'}
          aria-label={isTracked ? `Untrack ${listing.title}` : `Track ${listing.title}`}
          aria-pressed={isTracked}
        >
          {isTracked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
        </button>

        {/* Media count badge */}
        {mediaCount > 0 && (
          <div className="alliance-discovery-card__photo-count">
            <ImageIcon size={11} />
            <span>
              {mediaCount} {mediaCount === 1 ? 'photo' : 'photos'}
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="alliance-discovery-card__body">
        {/* Price & Property Type */}
        <div className="alliance-discovery-card__price-row">
          <div className="alliance-discovery-card__price">
            {formatPrice(listing.price, listing.currency)}
            {listing.intent === 'RENT' && (
              <span className="alliance-discovery-card__period">/ year</span>
            )}
            {listing.intent === 'SHORTLET' && (
              <span className="alliance-discovery-card__period">/ night</span>
            )}
          </div>
          {listing.propertyType && (
            <span className="alliance-discovery-card__property-type">
              {listing.propertyType}
            </span>
          )}
        </div>

        {/* Commission hint (subtle inline row, no nested box) */}
        {(agentFee > 0 || isSubAgentViewer) && (
          <div className="alliance-discovery-card__commission-line">
            {agentFee > 0 ? (
              <span>
                <strong>You earn {formatPrice(agentFee, listing.currency)}</strong>
              </span>
            ) : (
              <span>Agency Listing</span>
            )}
            {isSubAgentViewer && (
              <span className="alliance-discovery-card__role-tag">Sub-Agent</span>
            )}
          </div>
        )}

        {/* Title */}
        <h3 className="alliance-discovery-card__title" title={listing.title}>
          <Link
            href={detailHref}
            onClick={() => onInspect?.(listing.uuid)}
            className="alliance-discovery-card__title-link"
          >
            {listing.title}
          </Link>
        </h3>

        {/* Location */}
        <div className="alliance-discovery-card__location" title={locationText}>
          <MapPin size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <span>{locationText}</span>
        </div>

        {/* Bedrooms / Bathrooms Specs */}
        {(listing.bedrooms !== null || listing.bathrooms !== null) && (
          <div className="alliance-discovery-card__specs">
            {listing.bedrooms !== null && (
              <div className="alliance-discovery-card__spec-item">
                <Bed size={13} color="var(--text-muted)" />
                <span>{listing.bedrooms} Beds</span>
              </div>
            )}
            {listing.bathrooms !== null && (
              <div className="alliance-discovery-card__spec-item">
                <Bath size={13} color="var(--text-muted)" />
                <span>{listing.bathrooms} Baths</span>
              </div>
            )}
          </div>
        )}

        {/* Owner PM Identity */}
        <div className="alliance-discovery-card__owner">
          <div className="alliance-discovery-card__owner-row">
            <div className="alliance-discovery-card__avatar">
              {ownerName.substring(0, 2).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="alliance-discovery-card__owner-head">
                <span className="alliance-discovery-card__owner-name">{ownerName}</span>
                {hasRating && (
                  <span className="alliance-inline-rating">
                    <Star size={11} className="alliance-inline-rating__icon" />
                    <span>{(ratingScore || 5.0).toFixed(1)}</span>
                    <span className="alliance-inline-rating__count">({ratingCount || 1})</span>
                  </span>
                )}
              </div>
              {ownerTitle && (
                <div className="alliance-discovery-card__owner-title">{ownerTitle}</div>
              )}
            </div>
          </div>

          {activeQualifications.length > 0 && (
            <div className="alliance-discovery-card__credential">
              <ShieldCheck size={12} color="var(--forest)" style={{ flexShrink: 0 }} />
              <span>{activeQualifications[0]!.name}</span>
              {activeQualifications.length > 1 && (
                <span className="alliance-discovery-card__credential-more">
                  +{activeQualifications.length - 1} more
                </span>
              )}
            </div>
          )}
        </div>

        {/* Clean 2-Control Action Row (tracking lives on top-right bookmark) */}
        <div className="alliance-discovery-card__footer-actions">
          <button
            type="button"
            onClick={async () => {
              onInspect?.(listing.uuid)
              const url = buildQuickReferralUrl(listing.uuid, profile?.uuid)
              const ok = await copyReferralUrl(url)
              if (ok) {
                setCopied(true)
                toast.success('Referral link copied. Share it on WhatsApp or with your client.')
                setTimeout(() => setCopied(false), 2500)
              } else {
                toast.error('Unable to copy referral link')
              }
            }}
            className="btn btn--secondary alliance-discovery-card__refer-btn"
            title="Copy your personal referral link"
          >
            {copied ? <Check size={13} /> : <Share2 size={13} />}
            <span>{copied ? 'Copied' : 'Refer'}</span>
          </button>
          <a
            href={buildWhatsAppShareUrl({
              title: listing.title,
              priceLabel: `${formatPrice(listing.price, listing.currency)}${listing.intent === 'RENT' ? ' / yr' : ''}`,
              location: locationText,
              url: buildQuickReferralUrl(listing.uuid, profile?.uuid),
            })}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onInspect?.(listing.uuid)}
            className="btn btn--secondary alliance-discovery-card__wa-btn"
            title="Share referral link on WhatsApp"
            aria-label={`Share ${listing.title} on WhatsApp`}
          >
            <MessageCircle size={15} />
          </a>
        </div>
      </div>
    </article>
  )
}
