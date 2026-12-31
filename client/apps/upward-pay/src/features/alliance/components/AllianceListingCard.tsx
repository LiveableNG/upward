'use client';

import React from 'react';
import Link from 'next/link';
import { Star, ShieldCheck, Zap, CalendarClock } from 'lucide-react';
import { calculateFlexibleRentPlans } from '@upward/client-shared';
import type { PublicAllianceListingCard } from '../types/alliance.types';
import { getAllianceListingImage, ALLIANCE_REAL_ESTATE_PLACEHOLDERS } from '../utils/allianceImages';

interface AllianceListingCardProps {
  listing: PublicAllianceListingCard;
  referralToken?: string;
  baseHref?: string;
}

export const AllianceListingCard: React.FC<AllianceListingCardProps> = ({
  listing,
  referralToken,
  baseHref = '/dashboard/alliance',
}) => {
  const detailUrl = referralToken
    ? `${baseHref}/${listing.uuid}?ref=${encodeURIComponent(referralToken)}`
    : `${baseHref}/${listing.uuid}`;

  const formatPrice = (amount?: number | null, currency = 'NGN') => {
    if (amount === undefined || amount === null) return 'Price on request';
    const symbol = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${symbol}${amount.toLocaleString()}`;
  };

  const isShortlet = listing.intent === 'SHORTLET';
  const isSale = listing.intent === 'SALE';
  const isInstantBook = isShortlet && !listing.shortletConfig?.requireHostApproval;
  const ratingScore = listing.ratingSummary?.averageScore;
  const totalRatings = listing.ratingSummary?.totalRatings || 0;
  const hasQualifications = (listing.pm.qualifications || []).length > 0;

  const locationSummary =
    [listing.city, listing.state].filter(Boolean).join(', ') ||
    listing.address ||
    'Nigeria';

  const specParts: string[] = [];
  if (isShortlet && listing.shortletConfig?.maxGuests) {
    specParts.push(`${listing.shortletConfig.maxGuests} guests`);
  }
  if (listing.bedrooms !== null && listing.bedrooms !== undefined) {
    specParts.push(`${listing.bedrooms} ${listing.bedrooms === 1 ? 'bed' : 'beds'}`);
  }
  if (listing.bathrooms !== null && listing.bathrooms !== undefined) {
    specParts.push(`${listing.bathrooms} ${listing.bathrooms === 1 ? 'bath' : 'baths'}`);
  }
  if (isSale && listing.titleDocumentType) {
    specParts.push(listing.titleDocumentType);
  }

  return (
    <Link href={detailUrl} className="pay-alliance-card pay-alliance-card--editorial">
      {/* Borderless Rounded Photo */}
      <div className="pay-alliance-card__media">
        <img
          src={getAllianceListingImage(listing)}
          alt={listing.title}
          className="pay-alliance-card__img"
          loading="lazy"
          onError={(e) => {
            const target = e.currentTarget;
            target.onerror = null;
            target.src = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0];
          }}
        />

        {/* Single Quiet Translucent Pill */}
        <span
          className={`pay-alliance-card__intent-badge ${
            isSale
              ? 'pay-alliance-card__intent-badge--sale'
              : isShortlet
                ? 'pay-alliance-card__intent-badge--shortlet'
                : 'pay-alliance-card__intent-badge--rent'
          }`}
        >
          {isSale ? 'For Sale' : isShortlet ? 'Shortlet' : 'For Rent'}
        </span>
      </div>

      {/* Crisp 3-Line Editorial Metadata */}
      <div className="pay-alliance-card__body">
        <div className="pay-alliance-card__headline-row">
          <h3 className="pay-alliance-card__title" title={listing.title}>
            {listing.title}
          </h3>
          {totalRatings > 0 && ratingScore ? (
            <span className="pay-alliance-card__rating">
              <Star size={12} style={{ fill: 'currentColor' }} />
              <span>{ratingScore.toFixed(2)}</span>
            </span>
          ) : hasQualifications ? (
            <span className="pay-alliance-card__verified-dot" title="Verified host">
              <ShieldCheck size={13} />
            </span>
          ) : null}
        </div>

        <p className="pay-alliance-card__subline">
          {locationSummary}
          {specParts.length > 0 ? ` · ${specParts.slice(0, 2).join(' · ')}` : ''}
        </p>

        <div className="pay-alliance-card__price-row">
          <div className="pay-alliance-card__price-line">
            <span className="pay-alliance-card__price">
              {formatPrice(listing.price, listing.currency)}
            </span>
            {listing.intent === 'RENT' && (
              <span className="pay-alliance-card__price-period"> / yr</span>
            )}
            {isShortlet && (
              <span className="pay-alliance-card__price-period"> / night</span>
            )}
          </div>

          {isInstantBook && (
            <span className="pay-alliance-card__instant-tag">
              <Zap size={11} />
              <span>Instant</span>
            </span>
          )}
        </div>

        {/* Flexible Rent Plan Pills (behind feature flag) */}
        {process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true' &&
          listing.intent === 'RENT' &&
          listing.allowFlexibleRent &&
          listing.price &&
          listing.price > 0 && (() => {
            const breakdown = calculateFlexibleRentPlans(
              listing.price,
              listing.currency,
              listing.allowedPaymentPlans || ['ANNUAL'],
              true,
            );
            const flexOptions = breakdown.options.filter((o) => o.plan !== 'ANNUAL');
            if (flexOptions.length === 0) return null;
            return (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {flexOptions.map((opt) => (
                  <span
                    key={opt.plan}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: '#ecfdf5',
                      color: '#065f46',
                    }}
                  >
                    <CalendarClock size={11} />
                    {opt.formattedInstallment}
                    {opt.periodSuffix}
                  </span>
                ))}
              </div>
            );
          })()}
      </div>
    </Link>
  );
};
