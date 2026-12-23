import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  Filter,
  KeyRound,
  Link2,
  MapPin,
  RefreshCcw,
  Search,
  Users,
  XCircle,
} from 'lucide-react'
import { showToast } from '@upward/client-core'
import { Modal } from '../components/common/modal/Modal'
import { apiService } from '../services/api.service'

interface CompanyPropertyItem {
  id: number
  uuid: string
  externalPropertyId: string
  label: string
  address: string | null
}

interface CompanyConnectCodeItem {
  uuid: string
  code: string
  linkToken: string
  connectLink: string
  label: string | null
  isActive: boolean
  expiresAt: string | null
  createdAt: string
}

interface CompanyListItem {
  id: number
  uuid: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  externalCompanyId: string | null
  whitelabelCode: string | null
  collectRentEnabled: boolean
  onboardingConfig?: {
    unitInput?: {
      mode: 'FREE_TEXT' | 'BLOCK_DROPDOWN_AND_FLAT'
      blockLabel?: string
      blockOptions?: string[]
      blockPrefix?: string
      blockStart?: number
      blockCount?: number
      flatLabel?: string
      flatPrefix?: string
      flatPlaceholder?: string
      flatInputType?: 'ALPHANUMERIC' | 'NUMERIC'
    }
  } | null
  platformName: string | null
  activeCode: string | null
  linkToken: string | null
  connectLink: string | null
  connectCodes: CompanyConnectCodeItem[]
  syncedProperties: CompanyPropertyItem[]
  syncedPropertiesCount: number
  connectedTenantsCount: number
  createdAt: string
  updatedAt: string
}

interface CompaniesMeta {
  total: number
  page: number
  limit: number
  totalPages: number
  totalCompanies: number
  enabledCount: number
  totalSyncedProperties: number
}

interface CompaniesProps {
  token: string
}

const Companies: React.FC<CompaniesProps> = ({ token }) => {
  const [companies, setCompanies] = useState<CompanyListItem[]>([])
  const [meta, setMeta] = useState<CompaniesMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    totalCompanies: 0,
    enabledCount: 0,
    totalSyncedProperties: 0,
  })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED'>('ALL')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [selectedCompany, setSelectedCompany] = useState<CompanyListItem | null>(null)
  const [modalPropertySearch, setModalPropertySearch] = useState('')

  const fetchCompanies = async (pageNum = page, searchValue = search) => {
    setLoading(true)
    try {
      const query = new URLSearchParams({
        page: pageNum.toString(),
        limit: '20',
        status: statusFilter,
        ...(searchValue.trim() ? { search: searchValue.trim() } : {}),
      })
      const response = await apiService.get(`/admin/companies?${query.toString()}`, token)
      if (response) {
        setCompanies(response.data || [])
        if (response.meta) {
          setMeta(response.meta)
        }
      }
    } catch (error) {
      console.error('Failed to fetch companies:', error)
      showToast('Failed to load companies directory', true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCompanies(page)
  }, [page, statusFilter])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    fetchCompanies(1, search)
  }

  const handleCopy = (value: string, key: string, label: string) => {
    navigator.clipboard.writeText(value)
    setCopiedKey(key)
    showToast(`${label} copied!`)
    window.setTimeout(() => setCopiedKey(null), 2000)
  }

  const openPropertiesModal = (company: CompanyListItem) => {
    setModalPropertySearch('')
    setSelectedCompany(company)
  }

  const filteredModalProperties = selectedCompany
    ? selectedCompany.syncedProperties.filter((prop) => {
        const q = modalPropertySearch.trim().toLowerCase()
        if (!q) return true
        return (
          prop.label.toLowerCase().includes(q) ||
          (prop.address && prop.address.toLowerCase().includes(q)) ||
          prop.externalPropertyId.toLowerCase().includes(q)
        )
      })
    : []

  return (
    <div className="page-container">
      {/* Header */}
      <div
        className="page-header flex-mobile-column"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '24px',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            className="icon-container"
            style={{
              background: 'var(--accent-faint)',
              color: 'var(--accent)',
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Building2 size={24} />
          </div>
          <div>
            <h1 className="section-title" style={{ margin: 0 }}>
              Companies &amp; Communities
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: '4px 0 0 0' }}>
              Share community onboarding codes, direct connect links, and inspect synced properties.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchCompanies(page)}
          className="btn btn-outline"
          disabled={loading}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            backgroundColor: 'var(--white)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RefreshCcw size={16} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div className="card" style={{ padding: '18px 20px' }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              letterSpacing: '0.05em',
            }}
          >
            Total Companies
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '6px', color: 'var(--text)' }}>
            {meta.totalCompanies}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              letterSpacing: '0.05em',
            }}
          >
            Connect Enabled
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '6px', color: 'var(--success)' }}>
            {meta.enabledCount}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              letterSpacing: '0.05em',
            }}
          >
            Synced Properties
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '6px', color: 'var(--accent)' }}>
            {meta.totalSyncedProperties}
          </div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="card" style={{ marginBottom: '24px', padding: '16px' }}>
        <form
          onSubmit={handleSearchSubmit}
          style={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: '12px',
            alignItems: 'center',
          }}
        >
          <div style={{ flex: '1 1 300px', position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder="Search by company name, code, link token, email, or property..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 12px 12px 42px',
                borderRadius: '12px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                fontSize: '14px',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '200px' }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <Filter
                size={16}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'ALL' | 'ENABLED' | 'DISABLED')
                  setPage(1)
                }}
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 36px',
                  borderRadius: '12px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  fontSize: '14px',
                  fontWeight: 600,
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ENABLED">Connect Enabled</option>
                <option value="DISABLED">Connect Disabled</option>
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ padding: '12px 20px' }}>
            Search
          </button>
        </form>
      </div>

      {/* Directory List */}
      {loading ? (
        <div className="card" style={{ padding: '48px', textAlign: 'center' }}>
          <div className="loader" style={{ margin: '0 auto' }} />
          <p style={{ marginTop: '12px', color: 'var(--text-muted)', fontSize: '13px' }}>
            Loading companies...
          </p>
        </div>
      ) : companies.length === 0 ? (
        <div className="card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Building2 size={32} style={{ opacity: 0.4, marginBottom: '10px' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>No matching companies found</p>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px' }}>
            Synced Good Tenant companies will appear here once enabled.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {companies.map((company) => {
            const codeKey = `code-${company.uuid}`
            const linkKey = `link-${company.uuid}`
            const hasShare = Boolean(company.activeCode && company.connectLink)

            return (
              <div
                key={company.uuid}
                className="card"
                style={{
                  padding: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  opacity: company.collectRentEnabled ? 1 : 0.8,
                }}
              >
                {/* Header */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontWeight: 800, fontSize: '16px', color: 'var(--text)' }}>
                        {company.name}
                      </span>
                      {company.collectRentEnabled ? (
                        <span
                          className="badge"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: 'var(--success-faint)',
                            color: 'var(--success)',
                          }}
                        >
                          <CheckCircle2 size={12} /> Enabled
                        </span>
                      ) : (
                        <span
                          className="badge"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: 'var(--surface)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <XCircle size={12} /> Disabled
                        </span>
                      )}
                      {company.externalCompanyId && (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            color: 'var(--text-secondary)',
                            background: 'var(--surface)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '2px 8px',
                          }}
                        >
                          GT #{company.externalCompanyId}
                        </span>
                      )}
                      {company.onboardingConfig?.unitInput?.mode === 'BLOCK_DROPDOWN_AND_FLAT' && (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            color: 'var(--accent)',
                            background: 'var(--accent-faint)',
                            border: '1px solid var(--accent-muted)',
                            borderRadius: '6px',
                            padding: '2px 8px',
                          }}
                        >
                          {company.onboardingConfig.unitInput.blockPrefix || 'Block'}{' '}
                          {company.onboardingConfig.unitInput.blockStart ?? 1}–
                          {(company.onboardingConfig.unitInput.blockStart ?? 1) +
                            (company.onboardingConfig.unitInput.blockCount ??
                              company.onboardingConfig.unitInput.blockOptions?.length ??
                              0) -
                            1}{' '}
                          + {company.onboardingConfig.unitInput.flatPrefix || 'Flat'}
                          {company.onboardingConfig.unitInput.flatInputType === 'NUMERIC'
                            ? ' (numbers only)'
                            : ''}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        marginTop: '4px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {company.email || company.phone || 'No contact info'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => openPropertiesModal(company)}
                      className="btn btn-outline"
                      style={{
                        padding: '8px 14px',
                        fontSize: '13px',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <MapPin size={14} />
                      Properties
                    </button>
                    <Link
                      to={`/pms/${company.uuid}`}
                      className="btn btn-primary"
                      style={{
                        padding: '8px 14px',
                        fontSize: '13px',
                        fontWeight: 600,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      Details
                      <ChevronRight size={14} />
                    </Link>
                  </div>
                </div>

                {/* Share row */}
                {hasShare ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(200px, 1fr) minmax(280px, 2fr)',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <KeyRound size={11} /> Community code
                        </div>
                        <code
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '14px',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {company.activeCode}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(company.activeCode!, codeKey, 'Community code')
                        }
                        className="btn btn-outline"
                        style={{
                          padding: '7px 12px',
                          fontSize: '12px',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {copiedKey === codeKey ? (
                          <>
                            <Check size={13} /> Copied
                          </>
                        ) : (
                          <>
                            <Copy size={13} /> Copy
                          </>
                        )}
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Link2 size={11} /> Connect link
                        </div>
                        <div
                          title={company.connectLink!}
                          style={{
                            fontSize: '13px',
                            color: 'var(--text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {company.connectLink}
                        </div>
                      </div>
                      <div style={{ display: 'inline-flex', gap: '6px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(company.connectLink!, linkKey, 'Connect link')
                          }
                          className="btn btn-outline"
                          style={{
                            padding: '7px 12px',
                            fontSize: '12px',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                          }}
                        >
                          {copiedKey === linkKey ? (
                            <>
                              <Check size={13} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={13} /> Copy
                            </>
                          )}
                        </button>
                        <a
                          href={company.connectLink!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline"
                          title="Open connect link"
                          style={{
                            padding: '7px 10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px dashed var(--border)',
                      fontSize: '12px',
                      color: 'var(--text-muted)',
                    }}
                  >
                    No active community code or connect link for this company.
                  </div>
                )}

                {/* Stats */}
                <div
                  style={{
                    display: 'flex',
                    gap: '18px',
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <MapPin size={13} style={{ color: 'var(--accent)' }} />
                    <strong style={{ color: 'var(--text)' }}>{company.syncedPropertiesCount}</strong>{' '}
                    properties
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Users size={13} />
                    <strong style={{ color: 'var(--text)' }}>{company.connectedTenantsCount}</strong>{' '}
                    residents
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 4px',
          }}
        >
          <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Page {meta.page} of {meta.totalPages} ({meta.total} total)
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn-pagination"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <ArrowLeft size={14} /> Previous
            </button>
            <button
              type="button"
              className="btn-pagination"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              Next <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Company Properties & Share Modal */}
      <Modal
        isOpen={Boolean(selectedCompany)}
        onClose={() => setSelectedCompany(null)}
        title={selectedCompany?.name || 'Company Details'}
        description={
          selectedCompany
            ? selectedCompany.externalCompanyId
              ? `Good Tenant · GT #${selectedCompany.externalCompanyId}`
              : 'Upward company'
            : undefined
        }
        icon={<Building2 size={20} />}
        maxWidth="640px"
        footerActions={
          selectedCompany && (
            <>
              <button
                type="button"
                onClick={() => setSelectedCompany(null)}
                className="btn btn-outline"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Close
              </button>
              <Link
                to={`/pms/${selectedCompany.uuid}`}
                className="btn btn-primary"
                style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
              >
                Open Full Profile
              </Link>
            </>
          )
        }
      >
        {selectedCompany && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Shareable Code & Link */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
              }}
            >
              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                }}
              >
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  <KeyRound size={12} /> Community Code
                </div>
                {selectedCompany.activeCode ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <code style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '14px' }}>
                      {selectedCompany.activeCode}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          selectedCompany.activeCode!,
                          `modal-code-${selectedCompany.uuid}`,
                          'Community code',
                        )
                      }
                      className="btn btn-outline"
                      style={{ padding: '4px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      {copiedKey === `modal-code-${selectedCompany.uuid}` ? (
                        <>
                          <Check size={12} /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={12} /> Copy
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No active code</span>
                )}
              </div>

              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                }}
              >
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  <Link2 size={12} /> Connect Link
                </div>
                {selectedCompany.connectLink ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span
                      title={selectedCompany.connectLink}
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {selectedCompany.connectLink}
                    </span>
                    <div style={{ display: 'inline-flex', gap: '4px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            selectedCompany.connectLink!,
                            `modal-link-${selectedCompany.uuid}`,
                            'Connect link',
                          )
                        }
                        className="btn btn-outline"
                        style={{ padding: '4px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        {copiedKey === `modal-link-${selectedCompany.uuid}` ? (
                          <Check size={12} />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                      <a
                        href={selectedCompany.connectLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline"
                        style={{ padding: '4px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center' }}
                      >
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                ) : (
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Unavailable</span>
                )}
              </div>
            </div>

            {/* Synced Properties List */}
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                  gap: '12px',
                }}
              >
                <span style={{ fontSize: '13px', fontWeight: 700 }}>
                  Synced Properties ({selectedCompany.syncedProperties.length})
                </span>
                {selectedCompany.syncedProperties.length > 5 && (
                  <div style={{ position: 'relative', width: '220px' }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                      }}
                    />
                    <input
                      type="text"
                      value={modalPropertySearch}
                      onChange={(e) => setModalPropertySearch(e.target.value)}
                      placeholder="Filter properties..."
                      className="input"
                      style={{ width: '100%', paddingLeft: '30px', height: '32px', fontSize: '12px' }}
                    />
                  </div>
                )}
              </div>

              {filteredModalProperties.length === 0 ? (
                <div
                  style={{
                    padding: '20px',
                    textAlign: 'center',
                    borderRadius: '10px',
                    border: '1px dashed var(--border)',
                    fontSize: '13px',
                    color: 'var(--text-muted)',
                  }}
                >
                  No synced properties match your filter.
                </div>
              ) : (
                <div
                  style={{
                    maxHeight: '280px',
                    overflowY: 'auto',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                  }}
                >
                  {filteredModalProperties.map((prop, index) => (
                    <div
                      key={prop.uuid}
                      style={{
                        padding: '10px 14px',
                        borderBottom:
                          index === filteredModalProperties.length - 1
                            ? 'none'
                            : '1px solid var(--border-light)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text)' }}>
                          {prop.label}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {prop.address || 'No street address'}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          color: 'var(--text-secondary)',
                          flexShrink: 0,
                        }}
                      >
                        GT #{prop.externalPropertyId}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default Companies
