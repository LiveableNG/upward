'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Bed,
  Bath,
  ArrowLeft,
  MessageSquare,
  Share2,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  ArrowUpRight,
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
import { useAuth } from '@/features/auth/AuthContext';
import { getPublicWebUrl, copyTextToClipboard } from '@/lib/utils';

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

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: listing, isLoading, isError, error } = useAllianceListingDetail(uuid, refToken);
  const { data: referralContext } = useAllianceReferral(refToken);
  const { data: userJourneys } = useUserAllianceJourneys();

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
    return `${symbol}${amount.toLocaleString()}`;
  };

  if (isLoading) {
    return (
      <div className="pay-alliance-detail pay-alliance-detail--v2">
        <div className="skeleton-shimmer" style={{ width: '100%', aspectRatio: '4 / 3', maxHeight: 400 }} />
        <div className="pay-alliance-detail__body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="pay-alliance-detail__card" style={{ gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="skeleton-shimmer" style={{ width: 72, height: 22, borderRadius: 999 }} />
              <div className="skeleton-shimmer" style={{ width: 84, height: 22, borderRadius: 999 }} />
            </div>
            <div className="skeleton-shimmer" style={{ width: '80%', height: 26, borderRadius: 8 }} />
            <div className="skeleton-shimmer" style={{ width: '55%', height: 16, borderRadius: 6 }} />
            <div style={{ display: 'flex', gap: 8, paddingTop: 10 }}>
              <div className="skeleton-shimmer" style={{ width: 78, height: 30, borderRadius: 999 }} />
              <div className="skeleton-shimmer" style={{ width: 78, height: 30, borderRadius: 999 }} />
              <div className="skeleton-shimmer" style={{ width: 68, height: 30, borderRadius: 999 }} />
            </div>
          </div>
          <div className="pay-alliance-detail__card" style={{ gap: 10 }}>
            <div className="skeleton-shimmer" style={{ width: '40%', height: 18, borderRadius: 6 }} />
            <div className="skeleton-shimmer" style={{ width: '100%', height: 14, borderRadius: 6 }} />
            <div className="skeleton-shimmer" style={{ width: '88%', height: 14, borderRadius: 6 }} />
          </div>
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

  const referringPm = referralContext?.referringPm || listing.referringPm || undefined;
  const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';

  // Tenant browse/detail always displays clean Base Annual Rent; move-in charges & one-time
  // agency fee are itemized transparently inside the Total Package offer at the contract stage.
  const displayPrice = listing.price;

  return (
    <div className="pay-alliance-detail pay-alliance-detail--v2">
      {/* Immersive Swipeable Gallery with Floating Translucent Back & Share */}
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

      {/* Uniformly Padded Main Content */}
      <div className="pay-alliance-detail__body">
        {/* Referral Banner (if referred) */}
        {referringPm && (
          <AllianceReferralBanner
            referringPm={referringPm}
            clientName={referralContext?.clientName}
          />
        )}

        {/* 2-Column Detail Grid */}
        <div className="pay-alliance-detail__grid">
          {/* Main Column */}
          <div className="pay-alliance-detail__main-col">
            {/* Header Summary */}
            <div className="pay-alliance-detail__card">
              <div className="pay-alliance-detail__badges-row">
                <span className="pay-alliance-detail__tag pay-alliance-detail__tag--intent">
                  {listing.intent === 'SALE'
                    ? 'For Sale'
                    : listing.intent === 'SHORTLET'
                      ? 'Shortlet'
                      : 'For Rent'}
                </span>
                {listing.intent === 'SALE' && listing.titleDocumentType && (
                  <span className="pay-alliance-detail__tag pay-alliance-detail__tag--type">
                    {listing.titleDocumentType}
                  </span>
                )}
                {listing.propertyType && (
                  <span className="pay-alliance-detail__tag pay-alliance-detail__tag--type">
                    {listing.propertyType}
                  </span>
                )}
              </div>

              <h1 className="pay-alliance-detail__property-title">{listing.title}</h1>

              <div className="pay-alliance-detail__location">
                <MapPin size={15} style={{ color: 'var(--clay)', flexShrink: 0 }} />
                <span>
                  {(() => {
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
                  })()}
                </span>
              </div>

              {/* Clean Single-Row Highlights Strip (Bedrooms & Bathrooms only) */}
              {((listing.bedrooms !== null && listing.bedrooms !== undefined) ||
                (listing.bathrooms !== null && listing.bathrooms !== undefined)) && (
                <div className="pay-alliance-detail__specs-strip">
                  {listing.bedrooms !== null && listing.bedrooms !== undefined && (
                    <span className="pay-alliance-detail__spec-pill">
                      <Bed size={14} />
                      <span>
                        {listing.bedrooms} {listing.bedrooms === 1 ? 'Bed' : 'Beds'}
                      </span>
                    </span>
                  )}
                  {listing.bathrooms !== null && listing.bathrooms !== undefined && (
                    <span className="pay-alliance-detail__spec-pill">
                      <Bath size={14} />
                      <span>
                        {listing.bathrooms} {listing.bathrooms === 1 ? 'Bath' : 'Baths'}
                      </span>
                    </span>
                  )}
                </div>
              )}
              {listing.intent === 'SHORTLET' && listing.shortletConfig && (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '6px' }}>
                  Min {listing.shortletConfig.minNights || 1} night
                  {(listing.shortletConfig.minNights || 1) > 1 ? 's' : ''} · Up to{' '}
                  {listing.shortletConfig.maxGuests || 2} guests · Check-in{' '}
                  {listing.shortletConfig.checkInTime || '2:00 PM'}
                </div>
              )}
            </div>

            {/* Description */}
            {listing.description && (
              <div className="pay-alliance-detail__card">
                <h3 className="pay-alliance-detail__section-title">About this home</h3>
                <p className="pay-alliance-detail__description">{listing.description}</p>
              </div>
            )}

            {listing.intent === 'SHORTLET' && listing.shortletConfig?.houseRules && (
              <div className="pay-alliance-detail__card">
                <h3 className="pay-alliance-detail__section-title">House Rules</h3>
                <p className="pay-alliance-detail__description" style={{ whiteSpace: 'pre-line' }}>
                  {listing.shortletConfig.houseRules}
                </p>
              </div>
            )}

            {/* Mobile Upfront Package & Contract Preview */}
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

            {/* Referring PM Card */}
            {listing.intent === 'RENT' && (
              <div className="pay-flex-rent__mobile-only">
                <FlexibleRentComingSoon
                  annualRent={displayPrice}
                  currency={listing.currency}
                />
              </div>
            )}

            {referringPm && (
              <AlliancePmProfileCard
                pm={referringPm}
                ratingSummary={referralContext?.listing?.ratingSummary}
                roleLabel="Your Referring Partner"
              />
            )}

            {/* Listing PM Card */}
            <AlliancePmProfileCard
              pm={listing.pm}
              ratingSummary={listing.ratingSummary}
              roleLabel="Managed By"
            />
          </div>

          {/* Desktop Right Sticky Card */}
          <div className="pay-alliance-detail__desktop-cta">
            <div className="pay-alliance-sticky-card">
              <span className="pay-alliance-sticky-card__label">
                {listing.intent === 'SALE'
                  ? 'Purchase Price'
                  : listing.intent === 'SHORTLET'
                    ? 'Nightly Rate'
                    : 'Annual Rent'}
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
                {listing.intent === 'SHORTLET' && (
                  <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {' '}
                    / night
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

              {refToken && (
                <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '-4px 0 4px' }}>
                  Standard move-in charges are itemized transparently in your offer before payment.
                </p>
              )}

              {existingActiveJourney ? (
                <Link
                  href={
                    isDealConverted
                      ? '/dashboard/my-home'
                      : existingActiveJourney.shareToken
                        ? `/alliance/deal/${existingActiveJourney.shareToken}`
                        : '/dashboard/alliance?tab=deals'
                  }
                  className="pay-alliance-sticky-card__cta"
                  style={{ textDecoration: 'none' }}
                >
                  <CheckCircle2 size={17} />
                  <span>{isDealConverted ? 'Go to My Home' : 'Open Deal Room'}</span>
                  <ArrowUpRight size={15} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsInquiryModalOpen(true)}
                  className="pay-alliance-sticky-card__cta"
                >
                  <MessageSquare size={17} />
                  <span>
                    {listing.intent === 'SHORTLET' ? 'Request Booking' : "I'm Interested"}
                  </span>
                </button>
              )}

              <div className="pay-alliance-sticky-card__footer">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} style={{ color: 'var(--clay)' }} />
                  <span>Upward Verified Listing</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar — Portaled to document.body so PageTransition transform never traps position:fixed */}
      {mounted &&
        createPortal(
          <div className="pay-alliance-detail__mobile-cta">
            <div className="pay-alliance-detail__mobile-price-col">
              <span className="pay-alliance-detail__mobile-price-label">
                {listing.intent === 'SALE'
                  ? 'Sale Price'
                  : listing.intent === 'SHORTLET'
                    ? 'Nightly Rate'
                    : 'Annual Rent'}
              </span>
              <div className="pay-alliance-detail__mobile-price">
                <span>{formatPrice(displayPrice, listing.currency)}</span>
                {listing.intent === 'RENT' && (
                  <span className="pay-alliance-detail__mobile-period">/yr</span>
                )}
                {listing.intent === 'SHORTLET' && (
                  <span className="pay-alliance-detail__mobile-period">/night</span>
                )}
              </div>
            </div>
            {existingActiveJourney ? (
              <Link
                href={
                  isDealConverted
                    ? '/dashboard/my-home'
                    : existingActiveJourney.shareToken
                      ? `/alliance/deal/${existingActiveJourney.shareToken}`
                      : '/dashboard/alliance?tab=deals'
                }
                className="pay-alliance-detail__mobile-btn"
                style={{ textDecoration: 'none' }}
              >
                <CheckCircle2 size={16} />
                <span>{isDealConverted ? 'Go to My Home' : 'Deal Room'}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setIsInquiryModalOpen(true)}
                className="pay-alliance-detail__mobile-btn"
              >
                <MessageSquare size={16} />
                <span>
                  {listing.intent === 'SHORTLET' ? 'Request Booking' : "I'm Interested"}
                </span>
              </button>
            )}
          </div>,
          document.body,
        )}

      {/* Inquiry Modal */}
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
        referringPm={referringPm}
        initialClientName={userName || referralContext?.clientName || ''}
        initialClientEmail={user?.email || ''}
      />

      {/* Rating Modal */}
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
