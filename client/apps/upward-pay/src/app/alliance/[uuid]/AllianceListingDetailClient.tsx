'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Bed,
  Bath,
  Building,
  ArrowLeft,
  Share2,
  Calendar,
  AlertCircle,
  ShieldCheck,
  LogIn,
} from 'lucide-react';
import {
  useAllianceListingDetail,
  useAllianceReferral,
} from '@/features/alliance/hooks/useAllianceMarketplace';
import { AllianceGallery } from '@/features/alliance/components/AllianceGallery';
import { AlliancePmProfileCard } from '@/features/alliance/components/AlliancePmProfileCard';
import { FlexibleRentComingSoon } from '@/features/alliance/components/FlexibleRentComingSoon';
import { AllianceReferralBanner } from '@/features/alliance/components/AllianceReferralBanner';
import { UpwardLogo } from '@/components/PoweredByUpward';
import { useAuth } from '@/features/auth/AuthContext';
import { getPublicWebUrl, copyTextToClipboard } from '@/lib/utils';

export function AllianceListingDetailClient() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: isAuthLoading } = useAuth();

  const uuid = params?.uuid as string;
  const refToken = searchParams?.get('ref') || undefined;

  const [copiedLink, setCopiedLink] = useState(false);

  const { data: listing, isLoading, isError, error } = useAllianceListingDetail(uuid, refToken);
  const { data: referralContext } = useAllianceReferral(refToken);

  // If the user is already signed in on Upward Pay, seamlessly hand them off to the
  // authenticated dashboard flow (My Deals for referred links, or listing detail).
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
        <Link href="/alliance" className="pay-alliance-empty__btn">
          Back to Apartments
        </Link>
      </div>
    );
  }

  const referringPm = referralContext?.referringPm;
  const postAuthTarget = refToken
    ? `/dashboard/alliance?tab=deals`
    : `/dashboard/alliance/${uuid}`;
  const loginHref = `/login?redirect=${encodeURIComponent(postAuthTarget)}`;
  const signupHref = `/signup?redirect=${encodeURIComponent(postAuthTarget)}`;

  return (
    <div className="pay-alliance-detail" style={{ padding: '20px 20px 80px 20px' }}>
      {/* Public Top Bar — Brand mark (no broken "Back to Marketplace" for logged-out guests) */}
      <div className="pay-alliance-detail__top-bar">
        {user ? (
          <Link href="/dashboard/alliance" className="pay-alliance-detail__back-btn" style={{ textDecoration: 'none' }}>
            <ArrowLeft size={16} />
            <span>Back to Apartments</span>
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
            <span>{copiedLink ? 'Copied Link!' : 'Share'}</span>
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

      {/* Referral Banner (if referred) */}
      {referringPm && (
        <AllianceReferralBanner
          referringPm={referringPm}
          clientName={referralContext?.clientName}
        />
      )}

      {/* Gallery */}
      <AllianceGallery media={listing.media} title={listing.title} uuid={listing.uuid} />

      {/* 2-Column Detail Grid */}
      <div className="pay-alliance-detail__grid">
        {/* Main Column */}
        <div className="pay-alliance-detail__main-col">
          {/* Header Card */}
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
            </div>

            <h1 className="pay-alliance-detail__property-title">{listing.title}</h1>

            <div className="pay-alliance-detail__location">
              <MapPin size={16} style={{ color: 'var(--clay)', flexShrink: 0 }} />
              <span>
                {[listing.address, listing.city, listing.state, listing.country]
                  .filter(Boolean)
                  .join(', ') || 'Location details available upon inquiry'}
              </span>
            </div>
          </div>

          {/* Features Grid */}
          <div className="pay-alliance-features">
            {listing.bedrooms !== null && listing.bedrooms !== undefined && (
              <div className="pay-alliance-features__box">
                <Bed size={22} className="pay-alliance-features__box-icon" />
                <div>
                  <span className="pay-alliance-features__box-label">Bedrooms</span>
                  <span className="pay-alliance-features__box-val">{listing.bedrooms} Beds</span>
                </div>
              </div>
            )}

            {listing.bathrooms !== null && listing.bathrooms !== undefined && (
              <div className="pay-alliance-features__box">
                <Bath size={22} className="pay-alliance-features__box-icon" />
                <div>
                  <span className="pay-alliance-features__box-label">Bathrooms</span>
                  <span className="pay-alliance-features__box-val">{listing.bathrooms} Baths</span>
                </div>
              </div>
            )}

            {listing.targetType && (
              <div className="pay-alliance-features__box">
                <Building size={22} className="pay-alliance-features__box-icon" />
                <div>
                  <span className="pay-alliance-features__box-label">Type</span>
                  <span className="pay-alliance-features__box-val">{listing.targetType}</span>
                </div>
              </div>
            )}

            {listing.publishedAt && (
              <div className="pay-alliance-features__box">
                <Calendar size={22} className="pay-alliance-features__box-icon" />
                <div>
                  <span className="pay-alliance-features__box-label">Listed</span>
                  <span className="pay-alliance-features__box-val">
                    {new Date(listing.publishedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          {listing.description && (
            <div className="pay-alliance-detail__card">
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0 }}>
                Property Overview
              </h3>
              <p
                style={{
                  fontSize: '13.5px',
                  lineHeight: '1.65',
                  color: 'var(--text-secondary)',
                  whiteSpace: 'pre-line',
                  margin: 0,
                }}
              >
                {listing.description}
              </p>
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
            roleLabel="Listing Property Manager"
          />
        </div>

        {/* Right Sticky Card — Clean Base Annual Rent + Auth-Gated Action */}
        <div>
          <div className="pay-alliance-sticky-card">
            <span className="pay-alliance-sticky-card__label">
              {listing.intent === 'SALE' ? 'Purchase Price' : 'Annual Rent'}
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

            {listing.intent === 'RENT' && (
              <FlexibleRentComingSoon
                annualRent={listing.price}
                currency={listing.currency}
                compact
              />
            )}

            {referringPm && (
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '-2px 0 4px', lineHeight: 1.5 }}>
                Sign in to accept or decline this referral from <strong>{referringPm.displayName}</strong>.
                Move-in fees are itemized in your Total Package offer.
              </p>
            )}

            <Link
              href={loginHref}
              className="pay-alliance-sticky-card__cta"
              style={{ textDecoration: 'none' }}
            >
              <LogIn size={17} />
              <span>{referringPm ? 'Sign in to Respond' : 'Sign in to Express Interest'}</span>
            </Link>

            <div style={{ textAlign: 'center', fontSize: '12.5px', color: 'var(--text-muted)' }}>
              New to Upward?{' '}
              <Link
                href={signupHref}
                style={{ color: 'var(--skin-primary, var(--clay))', fontWeight: 700, textDecoration: 'none' }}
              >
                Create free account
              </Link>
            </div>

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
  );
}
