'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Briefcase,
  ArrowLeft,
} from 'lucide-react';
import {
  useAllianceMarketplace,
  useUserAllianceJourneys,
} from '@/features/alliance/hooks/useAllianceMarketplace';
import { AllianceListingCard } from '@/features/alliance/components/AllianceListingCard';
import { AllianceFilterBar } from '@/features/alliance/components/AllianceFilterBar';
import { UserAllianceJourneysList } from '@/features/alliance/components/UserAllianceJourneysList';
import type { PublicAllianceMarketplaceQuery } from '@/features/alliance/types/alliance.types';

export default function DashboardAlliancePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<'explore' | 'journeys'>(
    searchParams?.get('tab') === 'deals' ? 'journeys' : 'explore',
  );

  useEffect(() => {
    if (searchParams?.get('tab') === 'deals') {
      setActiveTab('journeys');
    }
  }, [searchParams]);

  const [query, setQuery] = useState<PublicAllianceMarketplaceQuery>({
    page: 1,
    limit: 12,
    sortBy: 'newest',
  });

  const { data, isLoading, isError, error, refetch } = useAllianceMarketplace(query);
  const { data: journeys } = useUserAllianceJourneys();

  const handleQueryChange = (updated: Partial<PublicAllianceMarketplaceQuery>) => {
    setQuery((prev) => ({ ...prev, ...updated }));
  };

  const handleResetFilters = () => {
    setQuery({ page: 1, limit: 12, sortBy: 'newest' });
  };

  const items = data?.data || [];
  const meta = data?.meta || { page: 1, limit: 12, total: 0, totalPages: 1 };
  const journeyCount = (journeys || []).length;

  return (
    <div className="pay-alliance">
      {/* Header — Single-line uniform upward-pay header (no back button on root BottomNav tab) */}
      <div className="pay-alliance__header">
        <div className="pay-alliance__top-bar">
          <div className="pay-alliance__top-left">
            <h1 className="pay-alliance__title">Apartments</h1>
            <p className="pay-alliance__subtitle">
              {activeTab === 'explore'
                ? 'Vetted homes & spaces ready to inspect'
                : 'Your inquiries, viewings & active deals'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'explore' ? 'journeys' : 'explore')}
            className={`pay-alliance__deals-btn ${
              activeTab === 'journeys' ? 'pay-alliance__deals-btn--active' : ''
            }`}
          >
            {activeTab === 'explore' ? (
              <>
                <Briefcase size={15} />
                <span>My Deals</span>
                {journeyCount > 0 && (
                  <span className="pay-alliance__count-badge">{journeyCount}</span>
                )}
              </>
            ) : (
              <>
                <Compass size={15} />
                <span>Browse</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* View Mode: My Recommendations & Deals Pipeline */}
      {activeTab === 'journeys' && (
        <div key="journeys" className="pay-alliance__tab-panel">
          <UserAllianceJourneysList onExploreClick={() => setActiveTab('explore')} />
        </div>
      )}

      {/* View Mode: Explore Properties */}
      {activeTab === 'explore' && (
        <div key="explore" className="pay-alliance__tab-panel">
          {/* Filter Bar */}
          <AllianceFilterBar
            query={query}
            onChange={handleQueryChange}
            onReset={handleResetFilters}
          />

          {/* Loading Skeleton */}
          {isLoading && (
            <div className="pay-alliance-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="pay-alliance-skeleton">
                  <div className="pay-alliance-skeleton__media" />
                  <div className="pay-alliance-skeleton__line" style={{ width: '70%' }} />
                  <div className="pay-alliance-skeleton__line" style={{ width: '45%' }} />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      paddingTop: '12px',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div className="pay-alliance-skeleton__line" style={{ width: '40%' }} />
                    <div className="pay-alliance-skeleton__line" style={{ width: '20%' }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error State */}
          {isError && !isLoading && (
            <div className="pay-alliance-empty" style={{ borderColor: '#fca5a5' }}>
              <div className="pay-alliance-empty__icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
                <AlertCircle size={28} />
              </div>
              <h3 className="pay-alliance-empty__title" style={{ color: '#991b1b' }}>
                Failed to Load Properties
              </h3>
              <p className="pay-alliance-empty__desc">
                {(error as any)?.message || 'Something went wrong while fetching listings.'}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="pay-alliance-empty__btn"
                style={{ background: '#dc2626' }}
              >
                Retry
              </button>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !isError && items.length === 0 && (
            <div className="pay-alliance-empty">
              <div className="pay-alliance-empty__icon">
                <Building2 size={28} />
              </div>
              <h3 className="pay-alliance-empty__title">No Properties Found</h3>
              <p className="pay-alliance-empty__desc">
                Try adjusting your search criteria or resetting filters to see available listings.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="pay-alliance-empty__btn"
              >
                Clear Filters
              </button>
            </div>
          )}

          {/* Grid */}
          {!isLoading && !isError && items.length > 0 && (
            <div className="pay-alliance-grid">
              {items.map((listing) => (
                <AllianceListingCard
                  key={listing.uuid}
                  listing={listing}
                  baseHref="/dashboard/alliance"
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!isLoading && !isError && meta.totalPages > 1 && (
            <div className="pay-alliance-pagination">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total listings)
              </span>
              <div className="pay-alliance-pagination__controls">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => handleQueryChange({ page: meta.page - 1 })}
                  className="pay-alliance-pagination__btn"
                >
                  <ChevronLeft size={16} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => handleQueryChange({ page: meta.page + 1 })}
                  className="pay-alliance-pagination__btn"
                >
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
