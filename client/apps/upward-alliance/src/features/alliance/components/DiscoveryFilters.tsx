'use client'

import React from 'react'
import {
  AllianceListingIntent,
  AllianceTargetType,
  DiscoverAllianceListingsParams,
} from '../types/alliance.types'
import { ControlBar } from '@upward/ui'
import { SearchInput } from '@upward/ui'
import { FilterGroup } from '@upward/ui'
import { FilterDropdown } from '@upward/ui'
import { ArrowUpDown, Tag, Layers, Bookmark, BookmarkCheck } from 'lucide-react'

interface DiscoveryFiltersProps {
  filters: DiscoverAllianceListingsParams
  onFiltersChange: (filters: DiscoverAllianceListingsParams) => void
}

export function DiscoveryFilters({ filters, onFiltersChange }: DiscoveryFiltersProps) {
  const handleIntentChange = (intentValue: string) => {
    const intent = intentValue === 'ALL' ? undefined : (intentValue as AllianceListingIntent)
    onFiltersChange({ ...filters, intent, page: 1 })
  }

  const handleTargetTypeChange = (targetValue: string) => {
    const targetType = targetValue === 'ALL' ? undefined : (targetValue as AllianceTargetType)
    onFiltersChange({ ...filters, targetType, page: 1 })
  }

  const handleSortChange = (sortValue: string) => {
    const sortBy = sortValue as 'newest' | 'price_asc' | 'price_desc'
    onFiltersChange({ ...filters, sortBy, page: 1 })
  }

  const handleSearchChange = (search: string) => {
    onFiltersChange({ ...filters, search: search.trim() || undefined, page: 1 })
  }

  return (
    <div style={{ marginBottom: '20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ flex: '1 1 280px', maxWidth: '420px' }}>
          <SearchInput
            value={filters.search || ''}
            onChange={handleSearchChange}
            placeholder="Search by title, location, or property type..."
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${filters.trackedOnly ? 'btn--primary' : 'btn--secondary'}`}
            style={{
              height: '38px',
              padding: '0 14px',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
            onClick={() =>
              onFiltersChange({
                ...filters,
                trackedOnly: filters.trackedOnly ? undefined : true,
                page: 1,
              })
            }
          >
            {filters.trackedOnly ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            <span>Tracked</span>
          </button>

          <FilterDropdown
            label="Intent"
            value={filters.intent || 'ALL'}
            icon={Tag}
            options={[
              { label: 'All Intent', value: 'ALL' },
              { label: 'For Rent', value: 'RENT' },
              { label: 'For Sale', value: 'SALE' },
            ]}
            onChange={handleIntentChange}
          />

          <FilterDropdown
            label="Target Level"
            value={filters.targetType || 'ALL'}
            icon={Layers}
            options={[
              { label: 'All Targets', value: 'ALL' },
              { label: 'Property Level', value: 'PROPERTY' },
              { label: 'Unit Level', value: 'UNIT' },
            ]}
            onChange={handleTargetTypeChange}
          />

          <FilterDropdown
            label="Sort By"
            value={filters.sortBy || 'newest'}
            icon={ArrowUpDown}
            options={[
              { label: 'Newest Published', value: 'newest' },
              { label: 'Price: Low to High', value: 'price_asc' },
              { label: 'Price: High to Low', value: 'price_desc' },
            ]}
            onChange={handleSortChange}
          />
        </div>
      </div>
    </div>
  )
}
