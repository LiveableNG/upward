'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  ArrowLeft,
  MessageSquare,
  Share2,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  ArrowUpRight,
  Star,
} from 'lucide-react';
import {
  useAllianceListingDetail,
  useAllianceReferral,
  useUserAllianceJourneys,
} from '@/features/alliance/hooks/useAllianceMarketplace';
import { AllianceGallery } from '@/features/alliance/components/AllianceGallery';
import { AlliancePmProfileCard } from '@/features/alliance/components/AlliancePmProfileCard';
import { FlexibleRentComingSoon } from '@/features/alliance/components/FlexibleRentComingSoon';
import { AllianceInquiryModal } from '@/features/alliance/components/AllianceInquiryModal';
import { AllianceRatingModal } from '@/features/alliance/components/AllianceRatingModal';
import { AllianceReferralBanner } from '@/features/alliance/components/AllianceReferralBanner';
import { StageOnePackagePreview } from '@/features/alliance/components/StageOnePackagePreview';
import {
  ShortletHighlightsStrip,
  ShortletAmenitiesSection,
  ShortletAvailabilityCalendar,
  ShortletThingsToKnow,
} from '@/features/alliance/components/ShortletDetailSections';
import { ShortletBookingCard } from '@/features/alliance/components/ShortletBookingCard';
import { useAuth } from '@/features/auth/AuthContext';
import { getPublicWebUrl, copyTextToClipboard } from '@/lib/utils';

function formatCompactDateRange(start?: string, end?: string): string {
  if (!start || !end) return '';
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

export function DashboardAllianceDetailClient() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const uuid = params?.uuid as string;
  const refToken = searchParams?.get('ref') || undefined;

  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [isRatingModalOpen, setIsRatingModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [guestsCount, setGuestsCount] = useState(1);
  const datesInitializedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: listing, isLoading, isError, error } = useAllianceListingDetail(uuid, refToken);
  const { data: referralContext } = useAllianceReferral(refToken);
  const { data: userJourneys } = useUserAllianceJourneys();

  useEffect(() => {
    if (!listing || listing.intent !== 'SHORTLET' || datesInitializedRef.current) return;
    datesInitializedRef.current = true;
    const minNights = Math.max(1, Number(listing.shortletConfig?.minNights || 1));
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + minNights * 24 * 60 * 60 * 1000);
    setCheckInDate(start.toISOString().slice(0, 10));
    setCheckOutDate(end.toISOString().slice(0, 10));
  }, [listing]);

  const existingActiveJourney = (userJourneys || []).find(
    (j) =>
      j.listing?.uuid === uuid &&
      j.status !== 'CLOSED' &&
      j.stage !== 'LOST',
  );
  const isDealConverted =
    existingActiveJourney?.stage === 'CONVERTED' ||
    existingActiveJourney?.status === 'CONVERTED';

  const handleShare = async () => {
    const shareUrl = getPublicWebUrl();
    const success = await copyTextToClipboard(shareUrl);
    if (success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const formatPrice = (amount?: number | null, currency = 'NGN') => {
    if (amount === undefined || amount === null) return 'Price on Request';
    const symbol = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${symbol}${Math.round(amount).toLocaleString()}`;
  };

  if (isLoading) {
    return (
      <div className="pay-alliance-detail pay-alliance-detail--v2">
        <div className="skeleton-shimmer" style={{ width: '100%', aspectRatio: '4 / 3', maxHeight: 400 }} />
        <div className="pay-alliance-detail__body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="skeleton-shimmer" style={{ width: '72%', height: 28, borderRadius: 8 }} />
          <div className="skeleton-shimmer" style={{ width: '48%', height: 16, borderRadius: 6 }} />
          <div className="skeleton-shimmer" style={{ width: '100%', height: 14, borderRadius: 6, marginTop: 12 }} />
          <div className="skeleton-shimmer" style={{ width: '88%', height: 14, borderRadius: 6 }} />
        </div>
      </div>
    );
  }

  if (isError || !listing) {
    return (
      <div className="pay-alliance-empty" style={{ margin: '40px auto', maxWidth: '500px' }}>
        <div className="pay-alliance-empty__icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
          <AlertCircle size={32} />
        </div>
        <h3 className="pay-alliance-empty__title">Listing Unavailable</h3>
        <p className="pay-alliance-empty__desc">
          {(error as any)?.message || 'This property listing is no longer active or could not be found.'}
        </p>
        <Link href="/dashboard/alliance" className="pay-alliance-empty__btn">
          Back to Apartments
        </Link>
      </div>
    );
  }

  const isShortlet = listing.intent === 'SHORTLET';
  const isSale = listing.intent === 'SALE';
  const isInstantBook = isShortlet && !listing.shortletConfig?.requireHostApproval;
  const minNights = Math.max(1, Number(listing.shortletConfig?.minNights || 1));

  const referringPm = referralContext?.referringPm || listing.referringPm || undefined;
  const isDistinctReferringPm = Boolean(
    referringPm &&
      ((referringPm.uuid && listing.pm.uuid && referringPm.uuid !== listing.pm.uuid) ||
        (!referringPm.uuid &&
          referringPm.displayName?.trim().toLowerCase() !==
            listing.pm.displayName?.trim().toLowerCase())),
  );
  const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';
  const displayPrice = listing.price;

  const existingDealHref = existingActiveJourney
    ? isDealConverted && !isShortlet && !isSale
      ? '/dashboard/my-home'
      : existingActiveJourney.shareToken
        ? `/alliance/deal/${existingActiveJourney.shareToken}`
        : '/dashboard/alliance?tab=deals'
    : null;

  const formatLocation = () => {
    const parts = [listing.address, listing.city, listing.state, listing.country]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const seg of parts) {
      for (const token of seg.split(',').map((t) => t.trim()).filter(Boolean)) {
        const key = token.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(token);
        }
      }
    }
    return out.join(', ') || 'Location details available upon inquiry';
  };

  const specLineParts: string[] = [];
  if (isShortlet && listing.shortletConfig?.maxGuests) {
    specLineParts.push(`${listing.shortletConfig.maxGuests} guests`);
  }
  if (listing.bedrooms !== null && listing.bedrooms !== undefined) {
    specLineParts.push(`${listing.bedrooms} ${listing.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`);
  }
  if (listing.bathrooms !== null && listing.bathrooms !== undefined) {
    specLineParts.push(`${listing.bathrooms} ${listing.bathrooms === 1 ? 'bath' : 'baths'}`);
  }
  if (listing.propertyType) {
    specLineParts.push(listing.propertyType);
  }
  if (isSale && listing.titleDocumentType) {
    specLineParts.push(listing.titleDocumentType);
  }

  const nightsCount =
    isShortlet && checkInDate && checkOutDate
      ? Math.max(
          0,
          Math.round(
            (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
              (24 * 60 * 60 * 1000),
          ),
        )
      : minNights;
  const displayNights = nightsCount > 0 ? nightsCount : minNights;
  const feesTotal = (listing.packageFees || []).reduce(
    (sum, f) => sum + (Number(f.amount) || 0),
    0,
  );
  const shortletAllInTotal = Math.round(Number(displayPrice || 0) * displayNights) + feesTotal;

  const ratingScore = listing.ratingSummary?.averageScore;
  const totalRatings = listing.ratingSummary?.totalRatings || 0;

  return (
    <div className="pay-alliance-detail pay-alliance-detail--v2 pay-alliance-detail--editorial">
      {/* Immersive Gallery (5-photo mosaic on desktop, swipeable carousel on mobile) */}
      <AllianceGallery
        media={listing.media}
        title={listing.title}
        uuid={listing.uuid}
        topOverlay={
          <div className="pay-alliance-detail__hero-nav">
            <button
              type="button"
              onClick={() => router.push('/dashboard/alliance')}
              className="pay-alliance-detail__hero-btn"
              aria-label="Back to listings"
            >
              <ArrowLeft size={18} />
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="pay-alliance-detail__hero-btn pay-alliance-detail__hero-btn--pill"
              aria-label="Share listing"
            >
              <Share2 size={15} />
              <span>{copiedLink ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        }
      />

      {/* Main Content */}
      <div className="pay-alliance-detail__body">
        {isDistinctReferringPm && referringPm && (
          <AllianceReferralBanner
            referringPm={referringPm}
            clientName={referralContext?.clientName}
          />
        )}

        <div className="pay-alliance-detail__grid pay-alliance-detail__grid--editorial">
          {/* Flat Hairline-Divided Left Column */}
          <div className="pay-editorial-col">
            <section className="pay-editorial-section pay-editorial-section--hero">
              <div className="pay-editorial-eyebrow">
                <span>{isSale ? 'For Sale' : isShortlet ? 'Shortlet' : 'For Rent'}</span>
                {totalRatings > 0 && ratingScore && (
                  <>
                    <span>·</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--text)' }}>
                      <Star size={12} style={{ fill: 'currentColor' }} />
                      {ratingScore.toFixed(2)} ({totalRatings})
                    </span>
                  </>
                )}
              </div>

              <h1 className="pay-alliance-detail__property-title">{listing.title}</h1>

              {specLineParts.length > 0 && (
                <p className="pay-editorial-specs">{specLineParts.join(' · ')}</p>
              )}

              <div className="pay-alliance-detail__location">
                <MapPin size={14} style={{ color: 'var(--clay)', flexShrink: 0 }} />
                <span>{formatLocation()}</span>
              </div>
            </section>

            {/* Shortlet Scannable Highlights */}
            {isShortlet && (
              <section className="pay-editorial-section">
                <ShortletHighlightsStrip shortletConfig={listing.shortletConfig} />
              </section>
            )}

            {/* Description */}
            {listing.description && (
              <section className="pay-editorial-section">
                <h2 className="pay-editorial-section__title">
                  {isShortlet ? 'About this space' : 'About this home'}
                </h2>
                <p className="pay-editorial-prose">{listing.description}</p>
              </section>
            )}

            {/* Shortlet Amenities */}
            {isShortlet && (
              <ShortletAmenitiesSection amenities={listing.shortletConfig?.amenities} />
            )}

            {/* Shortlet Availability Calendar */}
            {isShortlet && (
              <ShortletAvailabilityCalendar
                city={listing.city}
                checkInDate={checkInDate}
                checkOutDate={checkOutDate}
                minNights={minNights}
                bookedDateRanges={listing.bookedDateRanges}
                onSelectRange={(ci, co) => {
                  setCheckInDate(ci);
                  setCheckOutDate(co);
                }}
              />
            )}

            {/* Shortlet Things to Know */}
            {isShortlet && (
              <ShortletThingsToKnow shortletConfig={listing.shortletConfig} />
            )}

            {/* Mobile Upfront Package Preview for Rent/Sale */}
            {!isShortlet && (
              <div className="pay-flex-rent__mobile-only">
                <StageOnePackagePreview
                  basePrice={displayPrice}
                  currency={listing.currency}
                  intent={listing.intent}
                  packageFees={listing.packageFees}
                  totalPackageAmount={listing.totalPackageAmount}
                  contractPreview={listing.contractPreview}
                />
              </div>
            )}

            {listing.intent === 'RENT' && (
              <div className="pay-flex-rent__mobile-only">
                <FlexibleRentComingSoon
                  annualRent={displayPrice}
                  currency={listing.currency}
                />
              </div>
            )}

            <section className="pay-editorial-section pay-editorial-section--hosts">
              <AlliancePmProfileCard
                pm={listing.pm}
                ratingSummary={listing.ratingSummary}
                roleLabel={isShortlet ? 'Hosted by' : 'Managed by'}
              />
              {isDistinctReferringPm && referringPm && (
                <div
                  style={{
                    borderTop: '1px solid var(--border, rgba(0, 0, 0, 0.08))',
                    paddingTop: 12,
                  }}
                >
                  <AlliancePmProfileCard
                    pm={referringPm}
                    ratingSummary={referralContext?.listing?.ratingSummary}
                    roleLabel="Referred by"
                    compact
                  />
                </div>
              )}
            </section>
          </div>

          {/* Desktop Sticky Right Rail */}
          <div className="pay-alliance-detail__desktop-cta">
            {isShortlet ? (
              <ShortletBookingCard
                nightlyPrice={Number(displayPrice || 0)}
                currency={listing.currency}
                packageFees={listing.packageFees}
                shortletConfig={listing.shortletConfig}
                bookedDateRanges={listing.bookedDateRanges}
                checkInDate={checkInDate}
                checkOutDate={checkOutDate}
                guestsCount={guestsCount}
                onCheckInChange={setCheckInDate}
                onCheckOutChange={setCheckOutDate}
                onGuestsChange={setGuestsCount}
                onReserve={() => setIsInquiryModalOpen(true)}
                existingDealHref={existingDealHref}
                isDealConverted={isDealConverted}
              />
            ) : (
              <div className="pay-alliance-sticky-card">
                <span className="pay-alliance-sticky-card__label">
                  {isSale ? 'Purchase Price' : 'Annual Rent'}
                </span>

                <div>
                  <span className="pay-alliance-sticky-card__price">
                    {formatPrice(displayPrice, listing.currency)}
                  </span>
                  {listing.intent === 'RENT' && (
                    <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                      {' '}
                      / yr
                    </span>
                  )}
                </div>

                <StageOnePackagePreview
                  basePrice={displayPrice}
                  currency={listing.currency}
                  intent={listing.intent}
                  packageFees={listing.packageFees}
                  totalPackageAmount={listing.totalPackageAmount}
                  contractPreview={listing.contractPreview}
                />

                {listing.intent === 'RENT' && (
                  <FlexibleRentComingSoon
                    annualRent={displayPrice}
                    currency={listing.currency}
                    compact
                  />
                )}

                {existingDealHref ? (
                  <Link
                    href={existingDealHref}
                    className="pay-alliance-sticky-card__cta"
                    style={{ textDecoration: 'none' }}
                  >
                    <CheckCircle2 size={17} />
                    <span>
                      {isDealConverted
                        ? isSale
                          ? 'View Purchase'
                          : 'Go to My Home'
                        : 'Open Deal Room'}
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsInquiryModalOpen(true)}
                    className="pay-alliance-sticky-card__cta"
                  >
                    <MessageSquare size={17} />
                    <span>I&apos;m Interested</span>
                  </button>
                )}

                <div className="pay-alliance-sticky-card__footer">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <ShieldCheck size={14} style={{ color: 'var(--clay)' }} />
                    <span>Upward Verified Listing</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      {mounted &&
        createPortal(
          <div className="pay-alliance-detail__mobile-cta">
            <div className="pay-alliance-detail__mobile-price-col">
              {isShortlet ? (
                <>
                  <div className="pay-alliance-detail__mobile-price">
                    <span style={{ textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                      {formatPrice(shortletAllInTotal, listing.currency)}
                    </span>
                    <span className="pay-alliance-detail__mobile-period">
                      for {displayNights} night{displayNights > 1 ? 's' : ''}
                    </span>
                  </div>
                  <span className="pay-alliance-detail__mobile-price-sub">
                    {formatCompactDateRange(checkInDate, checkOutDate) || 'Includes all fees'}
                  </span>
                </>
              ) : (
                <>
                  <span className="pay-alliance-detail__mobile-price-label">
                    {isSale ? 'Sale Price' : 'Annual Rent'}
                  </span>
                  <div className="pay-alliance-detail__mobile-price">
                    <span>{formatPrice(displayPrice, listing.currency)}</span>
                    {listing.intent === 'RENT' && (
                      <span className="pay-alliance-detail__mobile-period">/yr</span>
                    )}
                  </div>
                </>
              )}
            </div>

            {existingDealHref ? (
              <Link
                href={existingDealHref}
                className="pay-alliance-detail__mobile-btn"
                style={{ textDecoration: 'none' }}
              >
                <CheckCircle2 size={16} />
                <span>
                  {isDealConverted
                    ? isShortlet
                      ? 'Booking Pass'
                      : isSale
                        ? 'Purchase'
                        : 'My Home'
                    : isShortlet
                      ? 'Booking'
                      : 'Deal Room'}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setIsInquiryModalOpen(true)}
                className="pay-alliance-detail__mobile-btn"
              >
                <span>
                  {isShortlet
                    ? isInstantBook
                      ? 'Reserve'
                      : 'Request'
                    : "I'm Interested"}
                </span>
              </button>
            )}
          </div>,
          document.body,
        )}

      {/* Booking / Interest Sheet */}
      <AllianceInquiryModal
        isOpen={isInquiryModalOpen}
        onClose={() => setIsInquiryModalOpen(false)}
        listingUuid={listing.uuid}
        listingTitle={listing.title}
        listingIntent={listing.intent}
        unitPrice={displayPrice}
        currency={listing.currency}
        packageFees={listing.packageFees}
        shortletConfig={listing.shortletConfig}
        bookedDateRanges={listing.bookedDateRanges}
        referralToken={refToken}
        referringPm={isDistinctReferringPm ? referringPm : undefined}
        initialClientName={userName || referralContext?.clientName || ''}
        initialClientEmail={user?.email || ''}
        initialCheckInDate={checkInDate}
        initialCheckOutDate={checkOutDate}
        initialGuestsCount={guestsCount}
      />

      {referralContext && (
        <AllianceRatingModal
          isOpen={isRatingModalOpen}
          onClose={() => setIsRatingModalOpen(false)}
          referralUuid={referralContext.referralUuid}
          pmName={referringPm?.displayName || listing.pm.displayName}
        />
      )}
    </div>
  );
}
