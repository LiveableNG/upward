'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Bed,
  Bath,
  Building,
  ArrowLeft,
  MessageSquare,
  Share2,
  Calendar,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  useAllianceListingDetail,
  useAllianceReferral,
} from '@/features/alliance/hooks/useAllianceMarketplace';
import { AllianceGallery } from '@/features/alliance/components/AllianceGallery';
import { AlliancePmProfileCard } from '@/features/alliance/components/AlliancePmProfileCard';
import { AllianceInquiryModal } from '@/features/alliance/components/AllianceInquiryModal';
import { AllianceRatingModal } from '@/features/alliance/components/AllianceRatingModal';
import { AllianceReferralBanner } from '@/features/alliance/components/AllianceReferralBanner';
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

  const { data: listing, isLoading, isError, error } = useAllianceListingDetail(uuid);
  const { data: referralContext } = useAllianceReferral(refToken);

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
        <Link href="/dashboard/alliance" className="pay-alliance-empty__btn">
          Back to Listings
        </Link>
      </div>
    );
  }

  const referringPm = referralContext?.referringPm;
  const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';

  const rawFee = listing.coBrokerCommissionRate ?? listing.subAgentCommissionRate ?? 0;
  const agentFee =
    refToken && rawFee > 0
      ? listing.coBrokerCommissionType === 'PERCENTAGE' && listing.price
        ? Math.round((listing.price * rawFee) / 100)
        : Math.round(rawFee)
      : 0;
  const showTotalPackage =
    Boolean(refToken) &&
    agentFee > 0 &&
    listing.includeCommissionInTotal !== false &&
    Boolean(listing.price && listing.price > 0);
  const displayPrice = showTotalPackage && listing.price ? listing.price + agentFee : listing.price;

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
              onClick={() => router.back()}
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
                  {listing.intent === 'SALE' ? 'For Sale' : 'For Rent'}
                </span>
                {listing.propertyType && (
                  <span className="pay-alliance-detail__tag pay-alliance-detail__tag--type">
                    {listing.propertyType}
                  </span>
                )}
                {listing.publishedAt && (
                  <span className="pay-alliance-detail__listed-date">
                    <Calendar size={12} />
                    <span>
                      Listed{' '}
                      {new Date(listing.publishedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </span>
                )}
              </div>

              <h1 className="pay-alliance-detail__property-title">{listing.title}</h1>

              <div className="pay-alliance-detail__location">
                <MapPin size={15} style={{ color: 'var(--clay)', flexShrink: 0 }} />
                <span>
                  {[listing.address, listing.city, listing.state, listing.country]
                    .filter(Boolean)
                    .join(', ') || 'Location details available upon inquiry'}
                </span>
              </div>

              {/* Clean Single-Row Non-Wrapping Highlights Strip */}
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
                {listing.targetType && (
                  <span className="pay-alliance-detail__spec-pill">
                    <Building size={14} />
                    <span>{listing.targetType === 'UNIT' ? 'Unit' : 'Full Property'}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Description */}
            {listing.description && (
              <div className="pay-alliance-detail__card">
                <h3 className="pay-alliance-detail__section-title">About this home</h3>
                <p className="pay-alliance-detail__description">{listing.description}</p>
              </div>
            )}

            {/* Referring PM Card */}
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
                {showTotalPackage
                  ? 'Total Package'
                  : listing.intent === 'SALE'
                    ? 'Purchase Price'
                    : 'Annual Rent'}
              </span>

              <div>
                <span className="pay-alliance-sticky-card__price">
                  {formatPrice(displayPrice, listing.currency)}
                </span>
                {listing.intent === 'RENT' && !showTotalPackage && (
                  <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {' '}
                    / yr
                  </span>
                )}
              </div>

              {showTotalPackage && listing.price && (
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '-4px 0 4px' }}>
                  {formatPrice(listing.price, listing.currency)} rent +{' '}
                  {formatPrice(agentFee, listing.currency)} one-time agent fee
                </p>
              )}

              <button
                type="button"
                onClick={() => setIsInquiryModalOpen(true)}
                className="pay-alliance-sticky-card__cta"
              >
                <MessageSquare size={17} />
                <span>I&apos;m Interested</span>
              </button>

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
                {showTotalPackage
                  ? 'Total Package'
                  : listing.intent === 'SALE'
                    ? 'Sale Price'
                    : 'Annual Rent'}
              </span>
              <div className="pay-alliance-detail__mobile-price">
                <span>{formatPrice(displayPrice, listing.currency)}</span>
                {listing.intent === 'RENT' && !showTotalPackage && (
                  <span className="pay-alliance-detail__mobile-period">/yr</span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsInquiryModalOpen(true)}
              className="pay-alliance-detail__mobile-btn"
            >
              <MessageSquare size={16} />
              <span>I&apos;m Interested</span>
            </button>
          </div>,
          document.body,
        )}

      {/* Inquiry Modal */}
      <AllianceInquiryModal
        isOpen={isInquiryModalOpen}
        onClose={() => setIsInquiryModalOpen(false)}
        listingUuid={listing.uuid}
        listingTitle={listing.title}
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
