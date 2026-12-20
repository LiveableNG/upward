'use client'

import React from 'react'
import Link from 'next/link'
import {
  Building2,
  Home,
  MapPin,
  Bed,
  Bath,
  ImageIcon,
  ShieldCheck,
  Bookmark,
  BookmarkCheck,
  Share2,
  Star,
} from 'lucide-react'
import { AllianceDiscoveredListingSummary } from '../types/alliance.types'
import { useTrackAllianceListing, useUntrackAllianceListing } from '../hooks/useAlliance'
import { useToast } from '@upward/ui'

import { getAllianceListingImage, ALLIANCE_REAL_ESTATE_PLACEHOLDERS } from '../utils/allianceImages'

interface DiscoveryCardProps {
  listing: AllianceDiscoveredListingSummary
}

export function DiscoveryCard({ listing }: DiscoveryCardProps) {
  const toast = useToast()
  const trackMutation = useTrackAllianceListing()
  const untrackMutation = useUntrackAllianceListing()

  const isTracked = Boolean(listing.isTrackedByCurrentPm)
  const isPending = trackMutation.isPending || untrackMutation.isPending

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

  const locationText = [listing.address, listing.city, listing.state]
    .filter(Boolean)
    .join(', ') || 'Nigeria'

  const ownerName = listing.pm?.companyName || listing.pm?.name || 'Alliance Property Manager'
  const ownerTitle = listing.pm?.allianceProfile?.pmTitle
  const activeQualifications =
    listing.pm?.qualifications
      ?.map((q) => q.qualification)
      ?.filter((q) => q.isActive) || []

  return (
    <div className="alliance-discovery-card">
      {/* Media Cover Image */}
      <div className="alliance-discovery-card__media">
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

        {/* Intent Badge */}
        <div className="alliance-discovery-card__badge-row">
          <span
            className={`alliance-discovery-card__pill ${
              listing.intent === 'SALE'
                ? 'alliance-discovery-card__pill--sale'
                : 'alliance-discovery-card__pill--rent'
            }`}
          >
            {listing.intent === 'SALE' ? 'FOR SALE' : 'FOR RENT'}
          </span>

          <span className="alliance-discovery-card__pill alliance-discovery-card__pill--target">
            {listing.targetType === 'PROPERTY' ? <Building2 size={11} /> : <Home size={11} />}
            {listing.targetType === 'PROPERTY' ? 'Property' : 'Unit'}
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
        >
          {isTracked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
        </button>

        {/* Media count badge */}
        {mediaCount > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: '8px',
              right: '8px',
              padding: '2px 7px',
              borderRadius: '9999px',
              background: 'rgba(0, 0, 0, 0.65)',
              color: '#ffffff',
              fontSize: '10.5px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              backdropFilter: 'blur(4px)',
            }}
          >
            <ImageIcon size={11} />
            {mediaCount} {mediaCount === 1 ? 'photo' : 'photos'}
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
          </div>
          {listing.propertyType && (
            <span className="alliance-discovery-card__property-type">
              {listing.propertyType}
            </span>
          )}
        </div>

        {/* One-Time Agent Commission Breakdown (hidden cleanly when fee is 0) */}
        {(() => {
          const rawFee = listing.coBrokerCommissionRate ?? listing.subAgentCommissionRate ?? 0
          const agentFee =
            rawFee > 0
              ? listing.coBrokerCommissionType === 'PERCENTAGE'
                ? Math.round((listing.price * rawFee) / 100)
                : Math.round(rawFee)
              : 0
          if (agentFee <= 0) return null
          const includeInTotal = listing.includeCommissionInTotal !== false
          return (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                padding: '6px 9px',
                borderRadius: 8,
                background: 'var(--forest-faint)',
                border: '1px solid rgba(22, 101, 52, 0.16)',
                fontSize: 11.5,
                marginTop: 2,
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--forest)' }}>
                Earn {formatPrice(agentFee, listing.currency)} one-time
              </span>
              {includeInTotal && listing.price > 0 && (
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Total package: {formatPrice(listing.price + agentFee, listing.currency)}
                </span>
              )}
            </div>
          )
        })()}

        {/* Title */}
        <h3 className="alliance-discovery-card__title" title={listing.title}>
          {listing.title}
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

        {/* Owner PM Identity Box */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: '6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: 'rgba(22, 101, 52, 0.08)',
                color: 'var(--forest)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '11px',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {ownerName.substring(0, 2).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {ownerName}
                </div>
                {((listing.ratingSummary && (listing.ratingSummary.totalRatings > 0 || listing.ratingSummary.averageScore > 0)) ||
                  ((listing.pm as any)?.ratingSummary && ((listing.pm as any).ratingSummary.totalRatings > 0 || (listing.pm as any).ratingSummary.averageScore > 0))) && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#b45309',
                      background: '#fef3c7',
                      padding: '1px 6px',
                      borderRadius: '6px',
                      flexShrink: 0,
                    }}
                  >
                    <Star size={11} style={{ fill: '#f59e0b', color: '#f59e0b' }} />
                    <span>
                      {(
                        listing.ratingSummary?.averageScore ||
                        (listing.pm as any)?.ratingSummary?.averageScore ||
                        5.0
                      ).toFixed(1)}
                    </span>
                    <span style={{ fontSize: '10px', color: '#92400e', fontWeight: 500 }}>
                      (
                      {listing.ratingSummary?.totalRatings ??
                        (listing.pm as any)?.ratingSummary?.totalRatings ??
                        1}
                      )
                    </span>
                  </div>
                )}
              </div>
              {ownerTitle && (
                <div
                  style={{
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {ownerTitle}
                </div>
              )}
            </div>
          </div>

          {/* Active Qualifications Badges */}
          {activeQualifications.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
              {activeQualifications.slice(0, 2).map((qual) => (
                <span
                  key={qual.id}
                  className="alliance-chip"
                  style={{ fontSize: '10px', padding: '1px 6px' }}
                  title={qual.name}
                >
                  <ShieldCheck size={10} />
                  {qual.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Action Button Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '6px', marginTop: '8px' }}>
          <Link
            href={`/discover/${listing.uuid}`}
            className="btn btn--secondary"
            style={{
              height: '34px',
              fontSize: '12.5px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
              padding: '0 12px',
            }}
          >
            View Details
          </Link>
          <Link
            href={`/discover/${listing.uuid}?action=refer`}
            className="btn btn--secondary"
            style={{
              height: '34px',
              padding: '0 10px',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: 'var(--forest)',
              textDecoration: 'none',
            }}
            title="Refer Client / Share Listing"
          >
            <Share2 size={13} />
            <span>Refer</span>
          </Link>
          <button
            type="button"
            onClick={handleToggleTrack}
            disabled={isPending}
            className={`btn ${isTracked ? 'btn--primary' : 'btn--secondary'}`}
            style={{
              height: '34px',
              padding: '0 10px',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
            title={isTracked ? 'Untrack Opportunity' : 'Track Opportunity'}
          >
            {isTracked ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
            <span>{isTracked ? 'Tracked' : 'Track'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
