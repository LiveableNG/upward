import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Star, Building2, Zap } from 'lucide-react';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { MarketingFooter } from '@/components/layout/marketing-footer';
import {
  fetchPublicListings,
  getAllianceListingImage,
  type PublicAllianceListingCard,
} from '@/lib/alliance';
import '@/styles/web-alliance.css';

interface AlliancePageProps {
  searchParams: Promise<{
    intent?: string;
    propertyType?: string;
    city?: string;
    search?: string;
    page?: string;
  }>;
}

const INTENT_FILTERS = [
  { key: '', label: 'All Properties', href: '/alliance' },
  { key: 'RENT', label: 'For Rent', href: '/alliance?intent=RENT' },
  { key: 'SHORTLET', label: 'Shortlets', href: '/alliance?intent=SHORTLET' },
  { key: 'SALE', label: 'For Sale', href: '/alliance?intent=SALE' },
] as const;

export default async function WebAllianceMarketplacePage({ searchParams }: AlliancePageProps) {
  const resolvedParams = await searchParams;
  const page = resolvedParams.page ? parseInt(resolvedParams.page, 10) : 1;
  const activeIntent = resolvedParams.intent || '';

  const { items, meta } = await fetchPublicListings({
    intent: resolvedParams.intent,
    propertyType: resolvedParams.propertyType,
    city: resolvedParams.city,
    search: resolvedParams.search,
    page,
    limit: 12,
  });

  const formatPrice = (amount?: number | null, currency = 'NGN') => {
    if (amount === undefined || amount === null) return 'Price on request';
    const symbol = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${symbol}${Math.round(amount).toLocaleString()}`;
  };

  return (
    <div style={{ background: '#faf9f5', minHeight: '100vh', color: '#141413' }}>
      <MarketingHeader />

      {/* Clean Editorial Header */}
      <section style={{ paddingTop: 108, paddingBottom: 24, borderBottom: '1px solid rgba(20, 20, 19, 0.08)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 20px' }}>
          <h1
            style={{
              fontSize: 'clamp(1.75rem, 4vw, 2.4rem)',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              margin: '0 0 8px 0',
              lineHeight: 1.18,
            }}
          >
            Verified Apartments, Shortlets &amp; Homes
          </h1>
          <p style={{ fontSize: '0.96rem', color: '#685c49', maxWidth: 620, margin: 0, lineHeight: 1.55 }}>
            Browse vetted properties managed by accredited property managers. Transparent upfront pricing with zero hidden agent fees.
          </p>

          {/* Filter Pills */}
          <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {INTENT_FILTERS.map((f) => {
              const isActive = activeIntent === f.key;
              return (
                <Link
                  key={f.key || 'all'}
                  href={f.href}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 999,
                    fontSize: 13,
                    fontWeight: 600,
                    textDecoration: 'none',
                    background: isActive ? '#141413' : '#ffffff',
                    color: isActive ? '#ffffff' : '#141413',
                    border: '1px solid rgba(20, 20, 19, 0.12)',
                  }}
                >
                  {f.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Borderless Editorial Feed Grid */}
      <section style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 72px 20px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 20,
            fontSize: 13,
            color: '#685c49',
          }}
        >
          <span>
            Showing {items.length} of {meta.total} properties
          </span>
        </div>

        {items.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '72px 20px',
              background: '#fff',
              borderRadius: 20,
              border: '1px dashed rgba(20, 20, 19, 0.15)',
            }}
          >
            <Building2 size={44} color="#a8a29e" style={{ margin: '0 auto 14px' }} />
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 6px' }}>No properties found</h3>
            <p style={{ fontSize: 13.5, color: '#685c49', margin: '0 0 18px' }}>
              Try switching category to explore all verified listings.
            </p>
            <Link
              href="/alliance"
              style={{
                display: 'inline-block',
                background: '#141413',
                color: '#fff',
                padding: '10px 20px',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              View All Listings
            </Link>
          </div>
        ) : (
          <div className="web-alliance-grid">
            {items.map((listing: PublicAllianceListingCard) => {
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
                <Link
                  key={listing.uuid}
                  href={`/alliance/${listing.uuid}`}
                  className="web-alliance-card"
                >
                  <div className="web-alliance-card__media">
                    <img
                      src={getAllianceListingImage(listing)}
                      alt={listing.title}
                      className="web-alliance-card__img"
                      loading="lazy"
                    />
                    <span
                      className={`web-alliance-card__pill ${
                        isShortlet
                          ? 'web-alliance-card__pill--shortlet'
                          : isSale
                            ? 'web-alliance-card__pill--sale'
                            : ''
                      }`}
                    >
                      {isShortlet ? 'Shortlet' : isSale ? 'For Sale' : 'For Rent'}
                    </span>
                  </div>

                  <div className="web-alliance-card__body">
                    <div className="web-alliance-card__head">
                      <h3 className="web-alliance-card__title" title={listing.title}>
                        {listing.title}
                      </h3>
                      {totalRatings > 0 && ratingScore ? (
                        <span className="web-alliance-card__rating">
                          <Star size={12} fill="currentColor" />
                          <span>{ratingScore.toFixed(1)}</span>
                        </span>
                      ) : hasQualifications ? (
                        <ShieldCheck size={14} color="#16a34a" style={{ flexShrink: 0 }} />
                      ) : null}
                    </div>

                    <p className="web-alliance-card__sub">
                      {locationSummary}
                      {specParts.length > 0 ? ` · ${specParts.slice(0, 2).join(' · ')}` : ''}
                    </p>

                    <div className="web-alliance-card__price-row">
                      <div>
                        <span className="web-alliance-card__price">
                          {formatPrice(listing.price, listing.currency)}
                        </span>
                        {listing.intent === 'RENT' && (
                          <span className="web-alliance-card__period"> / yr</span>
                        )}
                        {isShortlet && (
                          <span className="web-alliance-card__period"> / night</span>
                        )}
                      </div>
                      {isInstantBook && (
                        <span className="web-alliance-card__instant">
                          <Zap size={11} />
                          <span>Instant</span>
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <MarketingFooter />
    </div>
  );
}
