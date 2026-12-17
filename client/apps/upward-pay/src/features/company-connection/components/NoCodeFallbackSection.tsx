'use client'

import { useEffect, useState } from 'react'
import { Building2, ChevronRight, Search, X } from 'lucide-react'
import { useSearchConnectableCompanies } from '../hooks/useCompanyConnection'
import type { ConnectableCompany } from '../types'

interface NoCodeFallbackSectionProps {
  onSelectCompany: (company: ConnectableCompany) => void
  onSkip: () => void
}

/**
 * Modular fallback for tenants without an estate code or link.
 * Isolated here so the product team can swap or adjust the fallback
 * (search & select, request access, or skip) without restructuring
 * the primary code-entry screen.
 */
export function NoCodeFallbackSection({
  onSelectCompany,
  onSkip,
}: NoCodeFallbackSectionProps) {
  const [showSearch, setShowSearch] = useState(false)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  const hasSearchTerm = debouncedQuery.length >= 2

  const { data: companies = [], isLoading } = useSearchConnectableCompanies(
    debouncedQuery,
    showSearch && hasSearchTerm,
  )

  return (
    <div className="company-connect__fallback">
      <div className="company-connect__divider">
        <span>or</span>
      </div>

      {!showSearch ? (
        <button
          type="button"
          className="company-connect__fallback-toggle"
          onClick={() => setShowSearch(true)}
        >
          <Search size={16} aria-hidden />
          <span>Don&apos;t have a code? Search for your community or manager</span>
        </button>
      ) : (
        <div className="company-connect__card">
          <div className="company-connect__field">
            <label htmlFor="estate-search-input" className="company-connect__label">
              <span>Search for your community or manager</span>
            </label>
            <div className="company-connect__input-wrap">
              <span className="company-connect__input-icon" aria-hidden>
                <Search size={17} />
              </span>
              <input
                id="estate-search-input"
                type="text"
                className="company-connect__input company-connect__input--with-icon"
                placeholder="Type community, company, or manager"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="organization"
                autoFocus
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('')
                    setDebouncedQuery('')
                  }}
                  style={{
                    position: 'absolute',
                    right: 12,
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    padding: 4,
                  }}
                >
                  <X size={16} />
                </button>
              ) : null}
            </div>
          </div>

          {hasSearchTerm ? (
            isLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="company-connect__skeleton animate-pulse" />
                <div className="company-connect__skeleton animate-pulse" />
              </div>
            ) : companies.length > 0 ? (
              <div className="company-connect__results" role="listbox" aria-label="Matching communities">
                {companies.map((company) => (
                  <button
                    key={company.uuid}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="company-connect__result-item"
                    onClick={() => onSelectCompany(company)}
                  >
                    <div className="company-connect__selected-main">
                      <span className="company-connect__selected-icon" aria-hidden>
                        <Building2 size={18} />
                      </span>
                      <span className="company-connect__selected-text">
                        <span className="company-connect__selected-name">{company.name}</span>
                        {company.address ? (
                          <span className="company-connect__selected-addr">{company.address}</span>
                        ) : null}
                        {company.manager ? (
                          <span className="company-connect__selected-manager">
                            Manager: {[company.manager.name, company.manager.email].filter(Boolean).join(' · ')}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <ChevronRight size={16} color="var(--text-muted)" aria-hidden />
                  </button>
                ))}
              </div>
            ) : (
              <div className="company-connect__empty">
                No community or manager found matching &ldquo;{debouncedQuery}&rdquo;.
              </div>
            )
          ) : null}
        </div>
      )}

      <button type="button" className="company-connect__skip" onClick={onSkip}>
        Skip for now
      </button>
    </div>
  )
}
