'use client';

import React, { useState, useEffect } from 'react';
import { Search, X, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import type {
  PublicAllianceMarketplaceQuery,
  AllianceListingIntent,
} from '../types/alliance.types';

interface AllianceFilterBarProps {
  query: PublicAllianceMarketplaceQuery;
  onChange: (updated: Partial<PublicAllianceMarketplaceQuery>) => void;
  onReset: () => void;
}

const PROPERTY_TYPES = ['Apartment', 'Duplex', 'Penthouse', 'Maisonette', 'Studio', 'Commercial'];
const BEDROOM_OPTIONS = [
  { label: 'Any', value: undefined },
  { label: '1+ Bed', value: 1 },
  { label: '2+ Beds', value: 2 },
  { label: '3+ Beds', value: 3 },
  { label: '4+ Beds', value: 4 },
] as const;

const SORT_OPTIONS: Array<{ label: string; value: 'newest' | 'price_asc' | 'price_desc' }> = [
  { label: 'Newest First', value: 'newest' },
  { label: 'Price: Low to High', value: 'price_asc' },
  { label: 'Price: High to Low', value: 'price_desc' },
];

export const AllianceFilterBar: React.FC<AllianceFilterBarProps> = ({
  query,
  onChange,
  onReset,
}) => {
  const [searchInput, setSearchInput] = useState(query.search || '');
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Draft filter state inside BottomSheetModal
  const [draftIntent, setDraftIntent] = useState<AllianceListingIntent | undefined>(query.intent);
  const [draftSort, setDraftSort] = useState<'newest' | 'price_asc' | 'price_desc'>(
    query.sortBy || 'newest',
  );
  const [draftType, setDraftType] = useState<string | undefined>(query.propertyType);
  const [draftBeds, setDraftBeds] = useState<number | undefined>(query.bedrooms);

  useEffect(() => {
    setSearchInput(query.search || '');
  }, [query.search]);

  const openFilterSheet = () => {
    setDraftIntent(query.intent);
    setDraftSort(query.sortBy || 'newest');
    setDraftType(query.propertyType);
    setDraftBeds(query.bedrooms);
    setIsSheetOpen(true);
  };

  const handleApplyFilters = () => {
    onChange({
      intent: draftIntent,
      sortBy: draftSort,
      propertyType: draftType,
      bedrooms: draftBeds,
      page: 1,
    });
    setIsSheetOpen(false);
  };

  const handleResetSheet = () => {
    setDraftIntent(undefined);
    setDraftSort('newest');
    setDraftType(undefined);
    setDraftBeds(undefined);
    onReset();
    setIsSheetOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onChange({ search: searchInput.trim() || undefined, page: 1 });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    onChange({ search: undefined, page: 1 });
  };

  const activeSheetCount = [
    query.propertyType,
    query.bedrooms,
    query.sortBy && query.sortBy !== 'newest' ? query.sortBy : undefined,
    query.minPrice,
    query.maxPrice,
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(query.intent || activeSheetCount > 0 || query.search);

  return (
    <div className="pay-alliance-filters">
      {/* Row 1: Pill Search Bar + Filter BottomSheet Trigger */}
      <div className="pay-alliance-filters__search-row">
        <form onSubmit={handleSearchSubmit} className="pay-alliance-filters__search-form">
          <Search className="pay-alliance-filters__search-icon" size={16} />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search area, estate, or title..."
            className="pay-alliance-filters__search-input"
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="pay-alliance-filters__search-clear"
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={openFilterSheet}
          className={`pay-alliance-filters__trigger ${
            activeSheetCount > 0 ? 'pay-alliance-filters__trigger--active' : ''
          }`}
          aria-label="Open filters"
        >
          <SlidersHorizontal size={16} />
          {activeSheetCount > 0 && (
            <span className="pay-alliance-filters__trigger-badge">{activeSheetCount}</span>
          )}
        </button>
      </div>

      {/* Row 2: Single Non-Wrapping Horizontal Quick-Filter Chips */}
      <div className="pay-alliance-filters__chips" role="tablist" aria-label="Quick listing filters">
        {(
          [
            { label: 'All', active: !query.intent && !query.propertyType && !query.bedrooms, onClick: () => onChange({ intent: undefined, propertyType: undefined, bedrooms: undefined, page: 1 }) },
            { label: 'For Rent', active: query.intent === 'RENT', onClick: () => onChange({ intent: query.intent === 'RENT' ? undefined : 'RENT', page: 1 }) },
            { label: 'Shortlet', active: query.intent === 'SHORTLET', onClick: () => onChange({ intent: query.intent === 'SHORTLET' ? undefined : 'SHORTLET', page: 1 }) },
            { label: 'For Sale', active: query.intent === 'SALE', onClick: () => onChange({ intent: query.intent === 'SALE' ? undefined : 'SALE', page: 1 }) },
            { label: '1+ Bed', active: query.bedrooms === 1, onClick: () => onChange({ bedrooms: query.bedrooms === 1 ? undefined : 1, page: 1 }) },
            { label: '2+ Beds', active: query.bedrooms === 2, onClick: () => onChange({ bedrooms: query.bedrooms === 2 ? undefined : 2, page: 1 }) },
            { label: '3+ Beds', active: query.bedrooms === 3, onClick: () => onChange({ bedrooms: query.bedrooms === 3 ? undefined : 3, page: 1 }) },
            { label: 'Apartment', active: query.propertyType === 'Apartment', onClick: () => onChange({ propertyType: query.propertyType === 'Apartment' ? undefined : 'Apartment', page: 1 }) },
            { label: 'Duplex', active: query.propertyType === 'Duplex', onClick: () => onChange({ propertyType: query.propertyType === 'Duplex' ? undefined : 'Duplex', page: 1 }) },
            { label: 'Penthouse', active: query.propertyType === 'Penthouse', onClick: () => onChange({ propertyType: query.propertyType === 'Penthouse' ? undefined : 'Penthouse', page: 1 }) },
          ]
        ).map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={chip.onClick}
            className={`pay-alliance-filters__chip ${
              chip.active ? 'pay-alliance-filters__chip--active' : ''
            }`}
          >
            {chip.label}
          </button>
        ))}

        {hasAnyFilter && (
          <button
            type="button"
            onClick={onReset}
            className="pay-alliance-filters__chip pay-alliance-filters__chip--reset"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Reusable BottomSheetModal for Full Filters */}
      <BottomSheetModal
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        title="Filter Apartments"
        subtitle="Refine homes by listing type, rooms, and price order"
        maxWidth="sm"
        footer={
          <div className="pay-alliance-sheet__footer">
            <button
              type="button"
              onClick={handleResetSheet}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--secondary"
            >
              Reset All
            </button>
            <button
              type="button"
              onClick={handleApplyFilters}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
            >
              Show Apartments
            </button>
          </div>
        }
      >
        <div className="pay-alliance-sheet__sections">
          {/* Listing Intent */}
          <div className="pay-alliance-sheet__section">
            <span className="pay-alliance-sheet__label">Listing Type</span>
            <div className="pay-alliance-sheet__pills">
              {(
                [
                  { label: 'All', value: undefined },
                  { label: 'For Rent', value: 'RENT' as AllianceListingIntent },
                  { label: 'Shortlet', value: 'SHORTLET' as AllianceListingIntent },
                  { label: 'For Sale', value: 'SALE' as AllianceListingIntent },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDraftIntent(opt.value)}
                  className={`pay-alliance-sheet__pill ${
                    draftIntent === opt.value ? 'pay-alliance-sheet__pill--active' : ''
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort By */}
          <div className="pay-alliance-sheet__section">
            <span className="pay-alliance-sheet__label">Sort By</span>
            <div className="pay-alliance-sheet__pills">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraftSort(opt.value)}
                  className={`pay-alliance-sheet__pill ${
                    draftSort === opt.value ? 'pay-alliance-sheet__pill--active' : ''
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bedrooms */}
          <div className="pay-alliance-sheet__section">
            <span className="pay-alliance-sheet__label">Bedrooms</span>
            <div className="pay-alliance-sheet__pills">
              {BEDROOM_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDraftBeds(opt.value)}
                  className={`pay-alliance-sheet__pill ${
                    draftBeds === opt.value ? 'pay-alliance-sheet__pill--active' : ''
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Property Type */}
          <div className="pay-alliance-sheet__section">
            <span className="pay-alliance-sheet__label">Property Type</span>
            <div className="pay-alliance-sheet__pills">
              <button
                type="button"
                onClick={() => setDraftType(undefined)}
                className={`pay-alliance-sheet__pill ${
                  !draftType ? 'pay-alliance-sheet__pill--active' : ''
                }`}
              >
                All Types
              </button>
              {PROPERTY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setDraftType(draftType === type ? undefined : type)}
                  className={`pay-alliance-sheet__pill ${
                    draftType === type ? 'pay-alliance-sheet__pill--active' : ''
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </div>
      </BottomSheetModal>
    </div>
  );
};
