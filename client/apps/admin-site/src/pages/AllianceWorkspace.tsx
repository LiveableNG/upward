import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  Building2,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import { showToast } from '@upward/client-core'
import { apiService } from '../services/api.service'
import {
  ConfirmModal,
  DataTable,
  Modal,
  StatusBadge,
  type ColumnDef,
} from '../components/common'

type AllianceTab = 'OVERVIEW' | 'VERIFICATIONS' | 'COMPANIES' | 'PARTNERS' | 'QUALIFICATIONS'

interface AllianceWorkspaceProps {
  token?: string
  adminRole?: string
}

interface VerificationRow {
  uuid: string
  pmId: number
  source: string
  displayName?: string | null
  companyName?: string | null
  email?: string | null
  phone?: string | null
  verificationStatus: string
  verificationMethod?: string | null
  niesvNumber?: string | null
  verificationDocUrl?: string | null
  signedVerificationDocUrl?: string | null
  isEnabled: boolean
  updatedAt: string
  company?: {
    uuid: string
    name: string
    rcNumber?: string | null
    status: string
    isPreVetted: boolean
  } | null
}

interface CompanyRow {
  uuid: string
  name: string
  slug: string
  rcNumber?: string | null
  status: string
  isPreVetted: boolean
  createdAt: string
  _count?: { members: number }
}

interface PartnerRow {
  uuid: string
  pmId: number
  pmUuid?: string | null
  source: string
  displayName: string
  companyName?: string | null
  email?: string | null
  phone?: string | null
  isEnabled: boolean
  verificationStatus: string
  verificationMethod?: string | null
  subAgentStatus?: string | null
  parentProfileId?: number | null
  parentName?: string | null
  updatedAt: string
}

interface QualificationRow {
  id: number
  uuid: string
  slug: string
  name: string
  description?: string | null
  isActive: boolean
}

export default function AllianceWorkspace({ token }: AllianceWorkspaceProps) {
  const location = useLocation()
  const navigate = useNavigate()

  const pathSuffix = location.pathname.split('/alliance/')[1]?.toUpperCase()
  const validTabs: AllianceTab[] = [
    'OVERVIEW',
    'VERIFICATIONS',
    'COMPANIES',
    'PARTNERS',
    'QUALIFICATIONS',
  ]
  const activeTab: AllianceTab =
    pathSuffix && validTabs.includes(pathSuffix as AllianceTab)
      ? (pathSuffix as AllianceTab)
      : 'OVERVIEW'

  const [verifications, setVerifications] = useState<VerificationRow[]>([])
  const [companies, setCompanies] = useState<CompanyRow[]>([])
  const [partners, setPartners] = useState<PartnerRow[]>([])
  const [qualifications, setQualifications] = useState<QualificationRow[]>([])
  const [loading, setLoading] = useState(false)

  // Filters
  const [verificationFilter, setVerificationFilter] = useState<string>('ALL')
  const [companyFilter, setCompanyFilter] = useState<string>('ALL')
  const [partnerSearch, setPartnerSearch] = useState<string>('')
  const [partnerSourceFilter, setPartnerSourceFilter] = useState<string>('ALL')

  // Modals
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean
    title: string
    message: string
    danger?: boolean
    onConfirm: () => Promise<void>
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: async () => undefined,
  })

  const [showAddCompanyModal, setShowAddCompanyModal] = useState(false)
  const [newCompanyName, setNewCompanyName] = useState('')
  const [newCompanyRc, setNewCompanyRc] = useState('')
  const [newCompanyPreVetted, setNewCompanyPreVetted] = useState(true)
  const [savingCompany, setSavingCompany] = useState(false)

  const [showAddQualModal, setShowAddQualModal] = useState(false)
  const [newQualName, setNewQualName] = useState('')
  const [newQualDesc, setNewQualDesc] = useState('')
  const [savingQual, setSavingQual] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [verRes, compRes, partRes, qualRes] = await Promise.all([
        apiService.get('/admin/alliance/verifications', token),
        apiService.get('/admin/alliance/companies', token),
        apiService.get('/admin/alliance/partners', token),
        apiService.get('/admin/alliance/qualifications?includeInactive=true', token),
      ])
      setVerifications(verRes?.data || [])
      setCompanies(compRes?.data || [])
      setPartners(partRes?.data || [])
      setQualifications(qualRes?.data || [])
    } catch (err: any) {
      showToast(err?.message || 'Failed to load Alliance workspace data', 'error')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  // Actions
  const handleReviewVerification = (row: VerificationRow, decision: 'VERIFIED' | 'REJECTED') => {
    const isApprove = decision === 'VERIFIED'
    setConfirmState({
      isOpen: true,
      title: isApprove ? 'Approve Verification' : 'Reject Verification',
      message: isApprove
        ? `Approve ${row.displayName || row.email || 'this agent'} (${row.verificationMethod || 'Alliance'}) and enable publishing access on Upward Alliance?`
        : `Reject verification for ${row.displayName || row.email || 'this agent'}? They will be notified to resubmit.`,
      danger: !isApprove,
      onConfirm: async () => {
        try {
          await apiService.patch(
            `/admin/alliance/verifications/${row.uuid}/review`,
            { decision },
            token,
          )
          showToast(
            isApprove ? 'Verification approved and Alliance enabled' : 'Verification rejected',
            'success',
          )
          await fetchAll()
        } catch (err: any) {
          showToast(err?.message || 'Failed to update verification', 'error')
        } finally {
          setConfirmState((prev) => ({ ...prev, isOpen: false }))
        }
      },
    })
  }

  const handleUpdateCompany = async (
    row: CompanyRow,
    patch: { status?: string; isPreVetted?: boolean },
    successMsg: string,
  ) => {
    try {
      await apiService.patch(`/admin/alliance/companies/${row.uuid}`, patch, token)
      showToast(successMsg, 'success')
      await fetchAll()
    } catch (err: any) {
      showToast(err?.message || 'Failed to update company', 'error')
    }
  }

  const handleCreateCompany = async () => {
    if (!newCompanyName.trim()) {
      showToast('Company name is required', 'error')
      return
    }
    setSavingCompany(true)
    try {
      await apiService.post(
        '/admin/alliance/companies',
        {
          name: newCompanyName.trim(),
          rcNumber: newCompanyRc.trim() || undefined,
          isPreVetted: newCompanyPreVetted,
        },
        token,
      )
      showToast('Approved company added to Alliance directory', 'success')
      setNewCompanyName('')
      setNewCompanyRc('')
      setNewCompanyPreVetted(true)
      setShowAddCompanyModal(false)
      await fetchAll()
    } catch (err: any) {
      showToast(err?.message || 'Failed to add company', 'error')
    } finally {
      setSavingCompany(false)
    }
  }

  const handleTogglePartnerEnablement = (row: PartnerRow) => {
    if (!row.pmUuid) {
      showToast('Missing PM UUID for this partner', 'error')
      return
    }
    const nextEnabled = !row.isEnabled
    setConfirmState({
      isOpen: true,
      title: nextEnabled ? 'Enable Alliance Publishing' : 'Disable Alliance Publishing',
      message: nextEnabled
        ? `Enable full Alliance publishing & team privileges for ${row.displayName}?`
        : `Disable Alliance publishing for ${row.displayName}? They will still be able to browse Discover and earn referral commissions.`,
      danger: !nextEnabled,
      onConfirm: async () => {
        try {
          await apiService.patch(
            `/admin/alliance/pms/${row.pmUuid}/enablement`,
            { isEnabled: nextEnabled },
            token,
          )
          showToast(
            nextEnabled ? 'Alliance enabled for partner' : 'Alliance disabled for partner',
            'success',
          )
          await fetchAll()
        } catch (err: any) {
          showToast(err?.message || 'Failed to toggle enablement', 'error')
        } finally {
          setConfirmState((prev) => ({ ...prev, isOpen: false }))
        }
      },
    })
  }

  const handlePromoteSubAgent = (row: PartnerRow) => {
    setConfirmState({
      isOpen: true,
      title: 'Promote Sub-Agent to Independent Principal',
      message: `Promote ${row.displayName} to an independent verified Principal? They will detach from ${row.parentName || 'their Principal'} and manage their own settlement accounts.`,
      onConfirm: async () => {
        try {
          await apiService.patch(`/admin/alliance/sub-agents/${row.uuid}/promote`, {}, token)
          showToast('Sub-agent promoted to Principal', 'success')
          await fetchAll()
        } catch (err: any) {
          showToast(err?.message || 'Failed to promote sub-agent', 'error')
        } finally {
          setConfirmState((prev) => ({ ...prev, isOpen: false }))
        }
      },
    })
  }

  const handleCreateQualification = async () => {
    if (!newQualName.trim()) {
      showToast('Qualification name is required', 'error')
      return
    }
    setSavingQual(true)
    try {
      await apiService.post(
        '/admin/alliance/qualifications',
        {
          name: newQualName.trim(),
          description: newQualDesc.trim() || undefined,
        },
        token,
      )
      showToast('Qualification created', 'success')
      setNewQualName('')
      setNewQualDesc('')
      setShowAddQualModal(false)
      await fetchAll()
    } catch (err: any) {
      showToast(err?.message || 'Failed to create qualification', 'error')
    } finally {
      setSavingQual(false)
    }
  }

  const handleDeactivateQualification = async (row: QualificationRow) => {
    try {
      await apiService.patch(`/admin/alliance/qualifications/${row.id}/deactivate`, {}, token)
      showToast('Qualification deactivated', 'success')
      await fetchAll()
    } catch (err: any) {
      showToast(err?.message || 'Failed to deactivate qualification', 'error')
    }
  }

  // Filtered datasets
  const filteredVerifications = useMemo(() => {
    if (verificationFilter === 'ALL') return verifications
    return verifications.filter((v) => v.verificationStatus === verificationFilter)
  }, [verifications, verificationFilter])

  const filteredCompanies = useMemo(() => {
    if (companyFilter === 'ALL') return companies
    return companies.filter((c) => c.status === companyFilter)
  }, [companies, companyFilter])

  const filteredPartners = useMemo(() => {
    return partners.filter((p) => {
      if (partnerSourceFilter !== 'ALL' && p.source !== partnerSourceFilter) return false
      if (partnerSearch.trim()) {
        const q = partnerSearch.trim().toLowerCase()
        const hay = `${p.displayName} ${p.companyName || ''} ${p.email || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [partners, partnerSourceFilter, partnerSearch])

  const pendingVerificationsCount = verifications.filter(
    (v) => v.verificationStatus === 'PENDING_VERIFICATION',
  ).length
  const pendingCompaniesCount = companies.filter((c) => c.status === 'PENDING').length
  const enabledPartnersCount = partners.filter((p) => p.isEnabled).length

  // Column definitions
  const verificationColumns: ColumnDef<VerificationRow>[] = [
    {
      key: 'agent',
      label: 'Agent / PM',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text)' }}>
            {row.displayName || 'Unnamed Partner'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {row.email || '—'} · {row.source}
          </div>
        </div>
      ),
    },
    {
      key: 'method',
      label: 'Method & Details',
      render: (row) => (
        <div style={{ fontSize: 13 }}>
          <div style={{ fontWeight: 600 }}>{row.verificationMethod || '—'}</div>
          {row.niesvNumber && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              NIESV: {row.niesvNumber}
            </div>
          )}
          {row.company && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {row.company.name}
              {row.company.rcNumber ? ` (RC: ${row.company.rcNumber})` : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'doc',
      label: 'Document',
      render: (row) => {
        const href = row.signedVerificationDocUrl || row.verificationDocUrl
        return href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              color: 'var(--accent)',
              fontWeight: 600,
              fontSize: 12.5,
              textDecoration: 'none',
            }}
          >
            View File <ExternalLink size={13} />
          </a>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>None</span>
        )
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => {
        const variant =
          row.verificationStatus === 'VERIFIED'
            ? 'success'
            : row.verificationStatus === 'PENDING_VERIFICATION'
              ? 'warning'
              : row.verificationStatus === 'REJECTED'
                ? 'danger'
                : 'secondary'
        return <StatusBadge variant={variant} label={row.verificationStatus.replace('_', ' ')} />
      },
    },
    {
      key: 'updated',
      label: 'Updated',
      render: (row) => (
        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          {new Date(row.updatedAt).toLocaleDateString()}
        </span>
      ),
    },
  ]

  const companyColumns: ColumnDef<CompanyRow>[] = [
    {
      key: 'name',
      label: 'Company Name',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text)' }}>{row.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {row.rcNumber ? `RC: ${row.rcNumber}` : 'No RC Number'}
          </div>
        </div>
      ),
    },
    {
      key: 'prevetted',
      label: 'Pre-Vetted',
      render: (row) => (
        <StatusBadge
          variant={row.isPreVetted ? 'accent' : 'secondary'}
          label={row.isPreVetted ? 'Pre-Vetted' : 'Standard'}
        />
      ),
    },
    {
      key: 'members',
      label: 'Members',
      render: (row) => <span style={{ fontWeight: 600 }}>{row._count?.members ?? 0}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge
          variant={
            row.status === 'APPROVED'
              ? 'success'
              : row.status === 'PENDING'
                ? 'warning'
                : 'danger'
          }
          label={row.status}
        />
      ),
    },
  ]

  const partnerColumns: ColumnDef<PartnerRow>[] = [
    {
      key: 'partner',
      label: 'Partner / Agent',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text)' }}>{row.displayName}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {row.companyName ? `${row.companyName} · ` : ''}
            {row.email || '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'source',
      label: 'Source & Role',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
          <StatusBadge variant="neutral" label={row.source} />
          {row.parentProfileId && (
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Sub-Agent ({row.subAgentStatus}) · {row.parentName || 'Principal'}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'verification',
      label: 'Verification',
      render: (row) => (
        <StatusBadge
          variant={
            row.verificationStatus === 'VERIFIED'
              ? 'success'
              : row.verificationStatus === 'PENDING_VERIFICATION'
                ? 'warning'
                : row.verificationStatus === 'REJECTED'
                  ? 'danger'
                  : 'secondary'
          }
          label={row.verificationStatus.replace('_', ' ')}
        />
      ),
    },
    {
      key: 'enabled',
      label: 'Publishing Access',
      render: (row) => (
        <StatusBadge
          variant={row.isEnabled ? 'success' : 'secondary'}
          label={row.isEnabled ? 'Enabled' : 'Disabled'}
        />
      ),
    },
  ]

  const qualificationColumns: ColumnDef<QualificationRow>[] = [
    {
      key: 'name',
      label: 'Badge / Qualification',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text)' }}>{row.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.slug}</div>
        </div>
      ),
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {row.description || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge
          variant={row.isActive ? 'success' : 'secondary'}
          label={row.isActive ? 'Active' : 'Inactive'}
        />
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>
            {activeTab === 'OVERVIEW' && 'Upward Alliance Overview'}
            {activeTab === 'VERIFICATIONS' && 'Agent & PM Verifications'}
            {activeTab === 'COMPANIES' && 'Approved Companies Directory'}
            {activeTab === 'PARTNERS' && 'Partners, Agents & Sub-Agents'}
            {activeTab === 'QUALIFICATIONS' && 'Alliance Qualifications & Badges'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Manage verification approvals, pre-vetted real estate firms, partner publishing access, and badges.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeTab === 'COMPANIES' && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setShowAddCompanyModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> Add Approved Company
            </button>
          )}
          {activeTab === 'QUALIFICATIONS' && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setShowAddQualModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> Add Qualification
            </button>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void fetchAll()}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'OVERVIEW' && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 16,
            }}
          >
            <div
              className="card"
              style={{ padding: 20, cursor: 'pointer' }}
              onClick={() => navigate('/alliance/verifications')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Pending Verifications
                </span>
                <ShieldCheck size={18} color="var(--warning)" />
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
                {pendingVerificationsCount}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {verifications.length} total submissions
              </div>
            </div>

            <div
              className="card"
              style={{ padding: 20, cursor: 'pointer' }}
              onClick={() => navigate('/alliance/companies')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Approved Companies
                </span>
                <Building2 size={18} color="var(--accent)" />
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
                {companies.filter((c) => c.status === 'APPROVED').length}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {pendingCompaniesCount} pending review
              </div>
            </div>

            <div
              className="card"
              style={{ padding: 20, cursor: 'pointer' }}
              onClick={() => navigate('/alliance/partners')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Active Publishing Partners
                </span>
                <Users size={18} color="var(--success)" />
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
                {enabledPartnersCount}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                out of {partners.length} total profiles
              </div>
            </div>

            <div
              className="card"
              style={{ padding: 20, cursor: 'pointer' }}
              onClick={() => navigate('/alliance/qualifications')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Qualifications &amp; Badges
                </span>
                <Award size={18} color="var(--accent)" />
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
                {qualifications.filter((q) => q.isActive).length}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                active credentials
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                Recent Pending Verifications
              </h3>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/alliance/verifications')}
                style={{ fontSize: 12.5 }}
              >
                View All
              </button>
            </div>
            <DataTable
              data={verifications
                .filter((v) => v.verificationStatus === 'PENDING_VERIFICATION')
                .slice(0, 5)}
              columns={verificationColumns}
              keyExtractor={(r) => r.uuid}
              isLoading={loading}
              emptyIcon={<ShieldCheck size={28} />}
              emptyTitle="No pending verifications"
              emptyDescription="All submitted NIESV and Company Directory verifications have been reviewed."
              rowActions={(row) => [
                {
                  label: 'Approve',
                  icon: <CheckCircle2 size={14} />,
                  onClick: () => handleReviewVerification(row, 'VERIFIED'),
                },
                {
                  label: 'Reject',
                  icon: <XCircle size={14} />,
                  danger: true,
                  onClick: () => handleReviewVerification(row, 'REJECTED'),
                },
              ]}
            />
          </div>
        </>
      )}

      {/* VERIFICATIONS TAB */}
      {activeTab === 'VERIFICATIONS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['ALL', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'].map((st) => (
              <button
                key={st}
                type="button"
                className={verificationFilter === st ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setVerificationFilter(st)}
                style={{ fontSize: 12.5 }}
              >
                {st === 'ALL' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <DataTable
            data={filteredVerifications}
            columns={verificationColumns}
            keyExtractor={(r) => r.uuid}
            isLoading={loading}
            emptyIcon={<ShieldCheck size={28} />}
            emptyTitle="No verification submissions"
            emptyDescription="Submitted NIESV certifications and Company Directory requests will appear here."
            rowActions={(row) => [
              ...(row.verificationStatus !== 'VERIFIED'
                ? [
                    {
                      label: 'Approve & Enable',
                      icon: <CheckCircle2 size={14} />,
                      onClick: () => handleReviewVerification(row, 'VERIFIED'),
                    },
                  ]
                : []),
              ...(row.verificationStatus !== 'REJECTED'
                ? [
                    {
                      label: 'Reject',
                      icon: <XCircle size={14} />,
                      danger: true,
                      onClick: () => handleReviewVerification(row, 'REJECTED'),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}

      {/* COMPANIES TAB */}
      {activeTab === 'COMPANIES' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
              <button
                key={st}
                type="button"
                className={companyFilter === st ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setCompanyFilter(st)}
                style={{ fontSize: 12.5 }}
              >
                {st}
              </button>
            ))}
          </div>

          <DataTable
            data={filteredCompanies}
            columns={companyColumns}
            keyExtractor={(r) => r.uuid}
            isLoading={loading}
            emptyIcon={<Building2 size={28} />}
            emptyTitle="No companies in directory"
            emptyDescription="Add an approved real estate firm or approve one submitted by an agent."
            rowActions={(row) => [
              ...(row.status !== 'APPROVED'
                ? [
                    {
                      label: 'Approve Company',
                      icon: <CheckCircle2 size={14} />,
                      onClick: () =>
                        void handleUpdateCompany(
                          row,
                          { status: 'APPROVED' },
                          `${row.name} approved and added to directory`,
                        ),
                    },
                  ]
                : []),
              {
                label: row.isPreVetted ? 'Remove Pre-Vetted' : 'Mark Pre-Vetted',
                icon: <ShieldCheck size={14} />,
                onClick: () =>
                  void handleUpdateCompany(
                    row,
                    { isPreVetted: !row.isPreVetted },
                    `${row.name} pre-vetted status updated`,
                  ),
              },
              ...(row.status !== 'REJECTED'
                ? [
                    {
                      label: 'Reject Company',
                      icon: <XCircle size={14} />,
                      danger: true,
                      onClick: () =>
                        void handleUpdateCompany(row, { status: 'REJECTED' }, `${row.name} rejected`),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}

      {/* PARTNERS TAB */}
      {activeTab === 'PARTNERS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 360 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                value={partnerSearch}
                onChange={(e) => setPartnerSearch(e.target.value)}
                placeholder="Search by name, company, or email..."
                className="form-input"
                style={{ paddingLeft: 34, width: '100%' }}
              />
            </div>

            {['ALL', 'UPWARD_PM', 'GOOD_TENANTS', 'ALLIANCE_DIRECT'].map((src) => (
              <button
                key={src}
                type="button"
                className={partnerSourceFilter === src ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setPartnerSourceFilter(src)}
                style={{ fontSize: 12.5 }}
              >
                {src === 'ALL' ? 'All Sources' : src.replace('_', ' ')}
              </button>
            ))}
          </div>

          <DataTable
            data={filteredPartners}
            columns={partnerColumns}
            keyExtractor={(r) => r.uuid}
            isLoading={loading}
            emptyIcon={<Users size={28} />}
            emptyTitle="No Alliance partners found"
            emptyDescription="No partners match the current filters."
            rowActions={(row) => [
              {
                label: row.isEnabled ? 'Disable Publishing' : 'Enable Publishing',
                icon: row.isEnabled ? <XCircle size={14} /> : <CheckCircle2 size={14} />,
                danger: row.isEnabled,
                onClick: () => handleTogglePartnerEnablement(row),
              },
              ...(row.parentProfileId
                ? [
                    {
                      label: 'Promote to Principal',
                      icon: <UserCheck size={14} />,
                      onClick: () => handlePromoteSubAgent(row),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}

      {/* QUALIFICATIONS TAB */}
      {activeTab === 'QUALIFICATIONS' && (
        <DataTable
          data={qualifications}
          columns={qualificationColumns}
          keyExtractor={(r) => r.uuid}
          isLoading={loading}
          emptyIcon={<Award size={28} />}
          emptyTitle="No qualifications yet"
          emptyDescription="Create Alliance badges such as NIESV Fellow or Upward Academy Graduate."
          rowActions={(row) =>
            row.isActive
              ? [
                  {
                    label: 'Deactivate',
                    icon: <XCircle size={14} />,
                    danger: true,
                    onClick: () => void handleDeactivateQualification(row),
                  },
                ]
              : []
          }
        />
      )}

      {/* Add Approved Company Modal */}
      <Modal
        isOpen={showAddCompanyModal}
        onClose={() => setShowAddCompanyModal(false)}
        title="Add Approved Company"
        description="Add a real estate firm to the Alliance Approved Companies directory."
        icon={<Building2 size={20} />}
        footerActions={
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', width: '100%' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowAddCompanyModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={savingCompany}
              onClick={() => void handleCreateCompany()}
            >
              {savingCompany ? 'Saving...' : 'Add Company'}
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
              Company Name *
            </label>
            <input
              type="text"
              className="form-input"
              style={{ width: '100%' }}
              value={newCompanyName}
              onChange={(e) => setNewCompanyName(e.target.value)}
              placeholder="e.g., Knight Frank Nigeria"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
              RC Number (optional)
            </label>
            <input
              type="text"
              className="form-input"
              style={{ width: '100%' }}
              value={newCompanyRc}
              onChange={(e) => setNewCompanyRc(e.target.value)}
              placeholder="e.g., RC-123456"
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={newCompanyPreVetted}
              onChange={(e) => setNewCompanyPreVetted(e.target.checked)}
            />
            <span>Mark as Pre-Vetted Real Estate Firm</span>
          </label>
        </div>
      </Modal>

      {/* Add Qualification Modal */}
      <Modal
        isOpen={showAddQualModal}
        onClose={() => setShowAddQualModal(false)}
        title="Add Qualification Badge"
        description="Create a credential badge that can be assigned to verified Alliance partners."
        icon={<Award size={20} />}
        footerActions={
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', width: '100%' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowAddQualModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={savingQual}
              onClick={() => void handleCreateQualification()}
            >
              {savingQual ? 'Saving...' : 'Create Badge'}
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
              Qualification Name *
            </label>
            <input
              type="text"
              className="form-input"
              style={{ width: '100%' }}
              value={newQualName}
              onChange={(e) => setNewQualName(e.target.value)}
              placeholder="e.g., NIESV Fellow"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
              Description (optional)
            </label>
            <textarea
              rows={3}
              className="form-input"
              style={{ width: '100%' }}
              value={newQualDesc}
              onChange={(e) => setNewQualDesc(e.target.value)}
              placeholder="Short description shown to tenants and partners"
            />
          </div>
        </div>
      </Modal>

      {/* Shared ConfirmModal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        danger={confirmState.danger}
        onConfirm={() => void confirmState.onConfirm()}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  )
}
