'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  ArrowLeft,
  Share2,
  AlertCircle,
  ShieldCheck,
  LogIn,
  MessageSquare,
  Star,
} from 'lucide-react';
import {
  useAllianceListingDetail,
  useAllianceReferral,
} from '@/features/alliance/hooks/useAllianceMarketplace';
import { AllianceGallery } from '@/features/alliance/components/AllianceGallery';
import { AlliancePmProfileCard } from '@/features/alliance/components/AlliancePmProfileCard';
import { AllianceInquiryModal } from '@/features/alliance/components/AllianceInquiryModal';
import { FlexibleRentComingSoon } from '@/features/alliance/components/FlexibleRentComingSoon';
import { AllianceReferralBanner } from '@/features/alliance/components/AllianceReferralBanner';
import { StageOnePackagePreview } from '@/features/alliance/components/StageOnePackagePreview';
import {
  ShortletHighlightsStrip,
  ShortletAmenitiesSection,
  ShortletAvailabilityCalendar,
  ShortletThingsToKnow,
} from '@/features/alliance/components/ShortletDetailSections';
import { ShortletBookingCard } from '@/features/alliance/components/ShortletBookingCard';
import { UpwardLogo } from '@/components/PoweredByUpward';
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

export function AllianceListingDetailClient() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: isAuthLoading } = useAuth();

  const uuid = params?.uuid as string;
  const refToken = searchParams?.get('ref') || undefined;

  const [copiedLink, setCopiedLink] = useState(false);
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Synced Shortlet booking state (Calendar <-> Desktop Card <-> Mobile Bar <-> Modal)
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [guestsCount, setGuestsCount] = useState(1);
  const datesInitializedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: listing, isLoading, isError, error } = useAllianceListingDetail(uuid, refToken);
  const { data: referralContext } = useAllianceReferral(refToken);

  // Initialize default check-in/out dates ONCE on initial shortlet load (never override "Clear dates")
  useEffect(() => {
    if (!listing || listing.intent !== 'SHORTLET' || datesInitializedRef.current) return;
    datesInitializedRef.current = true;
    const minNights = Math.max(1, Number(listing.shortletConfig?.minNights || 1));
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + minNights * 24 * 60 * 60 * 1000);
    setCheckInDate(start.toISOString().slice(0, 10));
    setCheckOutDate(end.toISOString().slice(0, 10));
  }, [listing]);

  // If the user is already signed in on Upward Pay, seamlessly hand them off to the authenticated view
  useEffect(() => {
    if (!isAuthLoading && user && uuid) {
      const target = refToken
        ? `/dashboard/alliance/${uuid}?ref=${encodeURIComponent(refToken)}`
        : `/dashboard/alliance/${uuid}`;
      router.replace(target);
    }
  }, [isAuthLoading, user, uuid, refToken, router]);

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
      <div className="pay-alliance-detail" style={{ paddingTop: '20px' }}>
        <div className="pay-alliance-skeleton__line" style={{ width: '140px', height: '24px' }} />
        <div className="pay-alliance-skeleton__media" style={{ height: '360px' }} />
        <div className="pay-alliance-skeleton__line" style={{ width: '60%', height: '32px' }} />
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
        <Link href="/alliance" className="pay-alliance-empty__btn">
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
  const postAuthTarget = refToken
    ? `/dashboard/alliance/${uuid}?ref=${encodeURIComponent(refToken)}`
    : `/dashboard/alliance/${uuid}`;
  const loginHref = `/login?redirect=${encodeURIComponent(postAuthTarget)}`;
  const signupHref = `/signup?redirect=${encodeURIComponent(postAuthTarget)}`;

  const formatLocation = () => {
    const parts = [listing?.address, listing?.city, listing?.state, listing?.country]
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

  // Single-line dot-separated specs (Airbnb editorial style)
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

  // Mobile sticky bar live total for Shortlet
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
  const shortletAllInTotal = Math.round(Number(listing.price || 0) * displayNights) + feesTotal;

  const ratingScore = listing.ratingSummary?.averageScore;
  const totalRatings = listing.ratingSummary?.totalRatings || 0;

  return (
    <div className="pay-alliance-detail pay-alliance-detail--editorial">
      {/* Clean Public Top Bar */}
      <div className="pay-alliance-detail__top-bar">
        {user ? (
          <Link href="/dashboard/alliance" className="pay-alliance-detail__back-btn" style={{ textDecoration: 'none' }}>
            <ArrowLeft size={16} />
            <span>Apartments</span>
          </Link>
        ) : (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <UpwardLogo size={26} />
            <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Upward</span>
          </div>
        )}

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={handleShare}
            className="pay-alliance-detail__share-btn"
          >
            <Share2 size={15} />
            <span>{copiedLink ? 'Copied' : 'Share'}</span>
          </button>
          {!user && (
            <Link
              href={loginHref}
              className="pay-alliance-detail__share-btn"
              style={{
                textDecoration: 'none',
                background: 'var(--skin-primary, var(--clay))',
                color: '#ffffff',
                borderColor: 'transparent',
              }}
            >
              <LogIn size={14} />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>

      {/* Referral Banner (only when referred by a distinct co-broker/agent, not the listing owner themselves) */}
      {isDistinctReferringPm && referringPm && (
        <AllianceReferralBanner
          referringPm={referringPm}
          clientName={referralContext?.clientName}
        />
      )}

      {/* Desktop 5-Photo Mosaic / Mobile Swipeable Gallery */}
      <AllianceGallery media={listing.media} title={listing.title} uuid={listing.uuid} />

      {/* 2-Column Editorial Detail Layout */}
      <div className="pay-alliance-detail__grid pay-alliance-detail__grid--editorial">
        {/* Flat Hairline-Divided Left Column */}
        <div className="pay-editorial-col">
          {/* Header Block */}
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
                {isShortlet ? 'About this space' : 'Property overview'}
              </h2>
              <p className="pay-editorial-prose">{listing.description}</p>
            </section>
          )}

          {/* Shortlet Structured Amenities */}
          {isShortlet && (
            <ShortletAmenitiesSection amenities={listing.shortletConfig?.amenities} />
          )}

          {/* Shortlet Interactive Availability Calendar */}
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
                basePrice={listing.price}
                currency={listing.currency}
                intent={listing.intent}
                packageFees={listing.packageFees}
                totalPackageAmount={listing.totalPackageAmount}
                contractPreview={listing.contractPreview}
              />
            </div>
          )}

          {/* Host & Optional Distinct Referring Partner */}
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
              nightlyPrice={Number(listing.price || 0)}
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
              isGuest={!user}
              loginHref={loginHref}
            />
          ) : (
            <div className="pay-alliance-sticky-card">
              <span className="pay-alliance-sticky-card__label">
                {isSale ? 'Purchase Price' : 'Annual Rent'}
              </span>

              <div>
                <span className="pay-alliance-sticky-card__price">
                  {formatPrice(listing.price, listing.currency)}
                </span>
                {listing.intent === 'RENT' && (
                  <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {' '}
                    / yr
                  </span>
                )}
              </div>

              <StageOnePackagePreview
                basePrice={listing.price}
                currency={listing.currency}
                intent={listing.intent}
                packageFees={listing.packageFees}
                totalPackageAmount={listing.totalPackageAmount}
                contractPreview={listing.contractPreview}
              />

              {listing.intent === 'RENT' && (
                <FlexibleRentComingSoon
                  annualRent={listing.price}
                  currency={listing.currency}
                  compact
                />
              )}

              <button
                type="button"
                onClick={() => setIsInquiryModalOpen(true)}
                className="pay-alliance-sticky-card__cta"
              >
                <MessageSquare size={17} />
                <span>I&apos;m Interested</span>
              </button>

              {!user && (
                <p className="pay-booking-card__guest-note">
                  Have an Upward account? <Link href={loginHref}>Sign in</Link>
                </p>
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

      {/* Mobile Sticky Bottom Bar (Airbnb-style all-in total + dates on left, CTA on right) */}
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
                    <span>{formatPrice(listing.price, listing.currency)}</span>
                    {listing.intent === 'RENT' && (
                      <span className="pay-alliance-detail__mobile-period">/yr</span>
                    )}
                  </div>
                </>
              )}
            </div>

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
        unitPrice={listing.price}
        currency={listing.currency}
        packageFees={listing.packageFees}
        shortletConfig={listing.shortletConfig}
        bookedDateRanges={listing.bookedDateRanges}
        referralToken={refToken}
        referringPm={isDistinctReferringPm ? referringPm : undefined}
        initialClientName={referralContext?.clientName || ''}
        initialClientEmail={referralContext?.clientEmail || ''}
        initialCheckInDate={checkInDate}
        initialCheckOutDate={checkOutDate}
        initialGuestsCount={guestsCount}
        isGuest={!user}
        signupHref={signupHref}
        loginHref={loginHref}
      />
    </div>
  );
}
