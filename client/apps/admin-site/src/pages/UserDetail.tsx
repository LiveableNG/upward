import React, { useState, useEffect, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  DollarSign,
  Activity,
  Home,
  Send,
  Edit2,
  ShieldAlert,
  User,
  FileText,
  ChevronDown,
  ChevronUp,
  Compass,
  Clock,
  History,
  CheckCircle2,
  AlertCircle,
  CalendarRange,
  Plus,
  Trash2,
  StickyNote,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { apiService } from '../services/api.service'
import { showToast } from '@upward/client-core'
import { useAuth } from '../contexts/AuthContext'
import { DataTable } from '../components/common/table/DataTable'
import type { ColumnDef } from '../components/common/table/DataTable'
import { UserVouchersSection } from '../features/dashboard/components/UserVouchersSection'

interface UserDetailProps {
  token: string
}

interface UserDetailData {
  type: 'TENANT' | 'PENDING_TENANT'
  id: string
  uuid: string
  email: string
  firstName: string
  lastName: string
  phone: string
  hearAboutUs?: string | null
  upwardScore?: {
    score: number
    maxScore: number
    band: string
    color: string
    metrics?: {
      ptPercentage: number
      longestStreak: number
      currentStreak: number
      totalCycles: number
      historyYears: number
      discipline: number
      savingsBonus: number
      avgDaysLeadTime: number
    }
    cycles?: any[]
  }
  credibilityRequests?: Array<{
    id: number
    uuid: string
    propertyUuid: string
    propertyAddress: string
    pmDetails: {
      companyName?: string | null
      managerName?: string | null
      email?: string | null
      phone?: string | null
    }
    status: string
    sentToPmAt: string
    fulfilledAt?: string | null
    yearsOfHistory: number
    submittedRecordsCount: number
    submittedRecords: Array<{
      id: number
      uuid: string
      amountOwed: number
      amountPaid: number
      dueDate: string
      paidAt?: string | null
      status: string
      source: string
    }>
  }>
  savingsWalletEnabled?: boolean
  isFromInvite: boolean
  isFromWaitlist: boolean
  invitedAt?: string | null
  joinedAt?: string | null
  createdAt: string
  updatedAt: string
  properties: any[]
  transactions: any[]
  supportTickets: any[]
  activityLogs: any[]
  adminNotes?: Array<{
    id: number
    uuid: string
    userId: number
    category: string
    note: string
    adminEmail?: string
    adminName?: string
    createdAt: string
  }>
}

const UserDetail: React.FC<UserDetailProps> = ({ token }) => {
  const { uuid } = useParams<{ uuid: string }>()
  const { auth } = useAuth()
  const isDeveloper = auth?.user?.role === 'DEVELOPER'
  const canManageConnections =
    auth?.user?.role === 'SUPERADMIN' || auth?.user?.role === 'DEVELOPER'
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<UserDetailData | null>(null)
  const [expandedReqId, setExpandedReqId] = useState<number | null>(null)
  const [expandedPropHistory, setExpandedPropHistory] = useState<Record<number, boolean>>({})
  const [resendingPropUuid, setResendingPropUuid] = useState<string | null>(null)
  const [resettingPropUuid, setResettingPropUuid] = useState<string | null>(null)
  const [confirmResetPropUuid, setConfirmResetPropUuid] = useState<string | null>(null)

  const handleResendConnection = async (propertyUuid: string) => {
    setResendingPropUuid(propertyUuid)
    try {
      await apiService.post(`/admin/connections/${propertyUuid}/resend`, {}, token)
      showToast('Connection event re-queued for GoodTenants!')
      await fetchUserDetails()
    } catch (err: any) {
      showToast(err?.message || 'Failed to resend connection to GT', true)
    } finally {
      setResendingPropUuid(null)
    }
  }

  const handleResetConnection = async (propertyUuid: string) => {
    setResettingPropUuid(propertyUuid)
    try {
      await apiService.delete(`/admin/connections/${propertyUuid}/reset`, token)
      setConfirmResetPropUuid(null)
      showToast('Pending connection reset! User can reconnect cleanly.')
      await fetchUserDetails()
    } catch (err: any) {
      showToast(err?.message || 'Failed to reset pending connection', true)
    } finally {
      setResettingPropUuid(null)
    }
  }

  const togglePropHistory = (propId: number) => {
    setExpandedPropHistory((prev) => ({
      ...prev,
      [propId]: !prev[propId],
    }))
  }

  const totalPropertiesRent = useMemo(() => {
    if (!user?.properties || user.properties.length === 0) return 0
    return user.properties.reduce((sum: number, p: any) => sum + (Number(p.rentAmount) || 0), 0)
  }, [user?.properties])

  // Notification Form State
  const [notifTitle, setNotifTitle] = useState('')
  const [notifMessage, setNotifMessage] = useState('')
  const [sendingNotif, setSendingNotif] = useState(false)

  // Edit Profile Form State
  const [editFirstName, setEditFirstName] = useState('')
  const [editLastName, setEditLastName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [updatingProfile, setUpdatingProfile] = useState(false)

  // Savings Wallet
  const [updatingSavingsWallet, setUpdatingSavingsWallet] = useState(false)

  // Admin Notes State
  const [adminNotes, setAdminNotes] = useState<any[]>([])
  const [newNoteText, setNewNoteText] = useState('')
  const [newNoteCategory, setNewNoteCategory] = useState<'PAID_OUTSIDE' | 'GENERAL'>('PAID_OUTSIDE')
  const [addingNote, setAddingNote] = useState(false)
  const [deletingNoteUuid, setDeletingNoteUuid] = useState<string | null>(null)

  const fetchUserDetails = async () => {
    if (!uuid) return
    setLoading(true)
    try {
      const res = await apiService.get(`/admin/users/${uuid}`, token)
      setUser(res.data)
      setAdminNotes(res.data.adminNotes || [])
      // Initialize edit fields
      setEditFirstName(res.data.firstName || '')
      setEditLastName(res.data.lastName || '')
      setEditEmail(res.data.email || '')
      setEditPhone(res.data.phone || '')
    } catch (err) {
      console.error(err)
      showToast('Failed to load user details', true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUserDetails()
  }, [uuid])

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!uuid || !notifTitle.trim() || !notifMessage.trim()) return

    setSendingNotif(true)
    try {
      await apiService.post(
        `/admin/users/${uuid}/notify`,
        {
          title: notifTitle,
          message: notifMessage,
        },
        token,
      )

      showToast('Notification sent successfully!')
      setNotifTitle('')
      setNotifMessage('')
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Failed to send notification', true)
    } finally {
      setSendingNotif(false)
    }
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!uuid) return

    setUpdatingProfile(true)
    try {
      await apiService.patch(
        `/admin/users/${uuid}`,
        {
          firstName: editFirstName,
          lastName: editLastName,
          email: editEmail,
          phone: editPhone,
        },
        token,
      )

      showToast('User profile updated successfully!')
      fetchUserDetails()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Failed to update user profile', true)
    } finally {
      setUpdatingProfile(false)
    }
  }

  const handleToggleSavingsWallet = async () => {
    if (!uuid || !user) return
    setUpdatingSavingsWallet(true)
    try {
      const nextEnabled = !user.savingsWalletEnabled
      await apiService.patch(`/admin/savings-wallet/users/${uuid}`, { enabled: nextEnabled }, token)
      showToast(
        nextEnabled ? 'Savings wallet enabled (₦1,000 prefunded)' : 'Savings wallet disabled',
      )
      fetchUserDetails()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Failed to update savings wallet status', true)
    } finally {
      setUpdatingSavingsWallet(false)
    }
  }

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!uuid || !newNoteText.trim()) return

    setAddingNote(true)
    try {
      const res = await apiService.post(
        `/admin/users/${uuid}/notes`,
        {
          note: newNoteText.trim(),
          category: newNoteCategory,
        },
        token,
      )

      const created = res.data || res
      setAdminNotes((prev) => [created, ...prev])
      setNewNoteText('')
      setNewNoteCategory('PAID_OUTSIDE')
      showToast('Admin note recorded successfully')
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Failed to record note', true)
    } finally {
      setAddingNote(false)
    }
  }

  const handleDeleteNote = async (noteUuid: string) => {
    if (!noteUuid) return
    setDeletingNoteUuid(noteUuid)
    try {
      await apiService.delete(`/admin/users/notes/${noteUuid}`, token)
      setAdminNotes((prev) => prev.filter((n) => n.uuid !== noteUuid))
      showToast('Note deleted')
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Failed to delete note', true)
    } finally {
      setDeletingNoteUuid(null)
    }
  }

  const hasPaidOutside = useMemo(() => {
    return adminNotes.some((n: any) => n.category === 'PAID_OUTSIDE')
  }, [adminNotes])

  const transactionColumns: ColumnDef<any>[] = [
    {
      key: 'reference',
      label: 'Reference',
      render: (tx) => tx.reference,
    },
    {
      key: 'narration',
      label: 'Narration',
      render: (tx) => tx.narration,
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (tx) => (
        <span
          style={{
            fontWeight: 600,
            color: tx.status === 'SUCCESS' ? 'var(--success)' : 'var(--text-muted)',
          }}
        >
          ₦{tx.amount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (tx) => (
        <span
          className="badge"
          style={{
            backgroundColor:
              tx.status === 'SUCCESS' ? 'var(--success-faint)' : 'var(--danger-faint)',
            color: tx.status === 'SUCCESS' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {tx.status}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: 'Date',
      render: (tx) => (
        <span style={{ color: 'var(--text-muted)' }}>
          {new Date(tx.createdAt).toLocaleDateString()}
        </span>
      ),
    },
  ]

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '128px', color: 'var(--text-muted)' }}>
        <div style={{ margin: '0 auto 12px auto' }} className="loader" />
        <span>Loading tenant audit profile...</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="page-container text-center" style={{ paddingTop: '64px' }}>
        <ShieldAlert size={48} style={{ color: 'var(--warning)', marginBottom: '16px' }} />
        <h3>Tenant profile not found</h3>
        <Link to="/metrics" className="btn btn-secondary" style={{ marginTop: '16px' }}>
          <ArrowLeft size={16} /> Return to Metrics
        </Link>
      </div>
    )
  }

  return (
    <div className="page-container fade-in" style={{ paddingTop: '16px' }}>
      {/* Back & Breadcrumb header */}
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
          <Link to="/metrics" className="btn btn-secondary" style={{ padding: '8px 12px' }}>
            <ArrowLeft size={16} />
          </Link>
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
            <User size={24} />
          </div>
          <div>
            <h1 className="section-title" style={{ margin: 0 }}>
              Tenant Profile
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: '4px 0 0 0' }}>
              Ecosystem Registry / {user.email}
            </p>
          </div>
        </div>

        {/* Header Score Badge */}
        {user.upwardScore && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              padding: '8px 14px',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
                Credibility Score
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', justifyContent: 'flex-end', marginTop: '1px' }}>
                <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text)' }}>{user.upwardScore.score}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>/ {user.upwardScore.maxScore}</span>
              </div>
            </div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '10px',
                backgroundColor: `${user.upwardScore.color}15`,
                color: user.upwardScore.color,
                border: `1px solid ${user.upwardScore.color}30`,
              }}
            >
              {user.upwardScore.band}
            </span>
          </div>
        )}
      </div>

      {/* Prominent Paid Outside Alert Banner */}
      {hasPaidOutside && (
        <div
          style={{
            backgroundColor: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: '12px',
            padding: '14px 18px',
            color: '#92400e',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            marginBottom: '24px',
            boxShadow: '0 2px 8px rgba(245, 158, 11, 0.1)',
          }}
        >
          <AlertCircle size={22} style={{ color: '#d97706', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '13px', color: '#78350f', letterSpacing: '0.02em' }}>
              PAID OUTSIDE APP — DO NOT DISTURB WITH RENT REMINDERS
            </div>
            <div style={{ fontSize: '12px', color: '#92400e', marginTop: '2px', lineHeight: 1.4 }}>
              This tenant has already made payment directly to the property manager or platform outside the app. Avoid manual collection calls or sending redundant payment alerts.
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 2fr',
          gap: '24px',
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: Overview & Quick Actions */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            position: 'sticky',
            top: '84px',
            alignSelf: 'start',
          }}
        >
          {/* Identity Card */}
          <div className="card" style={{ padding: '24px', textAlign: 'center' }}>
            <div
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent-faint)',
                color: 'var(--accent)',
                fontSize: '28px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px auto',
                border: '1px solid rgba(217, 119, 87, 0.15)',
              }}
            >
              {user.firstName ? user.firstName[0] : 'U'}
            </div>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>
              {user.firstName ? `${user.firstName} ${user.lastName}` : 'Invite Pending'}
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '12px',
                  backgroundColor:
                    user.type === 'TENANT' ? 'var(--success-faint)' : 'var(--warning-faint)',
                  color: user.type === 'TENANT' ? 'var(--success)' : 'var(--warning)',
                  textTransform: 'uppercase',
                }}
              >
                {user.type === 'TENANT' ? 'Onboarded Tenant' : 'Shadow / Guest'}
              </span>
              {hasPaidOutside && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(245, 158, 11, 0.12)',
                    color: '#d97706',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    textTransform: 'uppercase',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <AlertCircle size={11} /> Paid Outside
                </span>
              )}
            </div>

            {/* Clean Score Card inside Identity block */}
            {user.upwardScore && (
              <div
                style={{
                  marginTop: '20px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--surface-hover)',
                  border: '1px solid var(--border)',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Credibility Score
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '8px',
                      backgroundColor: `${user.upwardScore.color}15`,
                      color: user.upwardScore.color,
                      border: `1px solid ${user.upwardScore.color}30`,
                    }}
                  >
                    {user.upwardScore.band}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>
                    {user.upwardScore.score}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    / {user.upwardScore.maxScore}
                  </span>
                </div>
                <div style={{ width: '100%', height: '5px', borderRadius: '4px', backgroundColor: 'var(--border)', marginTop: '8px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, ((user.upwardScore.score - 300) / 600) * 100))}%`,
                      height: '100%',
                      backgroundColor: user.upwardScore.color,
                      borderRadius: '4px',
                      transition: 'width 0.5s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Profile Contact info list */}
            <div
              style={{
                marginTop: '24px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                fontSize: '13px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--text-secondary)',
                }}
              >
                <Mail size={14} style={{ color: 'var(--text-muted)' }} />
                <span>{user.email}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--text-secondary)',
                }}
              >
                <Phone size={14} style={{ color: 'var(--text-muted)' }} />
                <span>{user.phone || 'No phone set'}</span>
              </div>
              {user.invitedAt && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                  <span>Invited on {new Date(user.invitedAt).toLocaleDateString()}</span>
                </div>
              )}
              {user.joinedAt && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <Calendar size={14} style={{ color: 'var(--success)' }} />
                  <span>Joined on {new Date(user.joinedAt).toLocaleDateString()}</span>
                </div>
              )}
              {user.hearAboutUs && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <Compass size={14} style={{ color: 'var(--accent)' }} />
                  <span>Source: <strong>{user.hearAboutUs}</strong></span>
                </div>
              )}
              {!user.invitedAt && !user.joinedAt && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                  <span>Member since {new Date(user.createdAt).toLocaleDateString()}</span>
                </div>
              )}
            </div>
          </div>

          {/* Savings Wallet */}
          <div className="card" style={{ padding: '24px' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '15px' }}>Savings wallet</h4>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '0 0 12px 0' }}>
              Enable per tenant. First-time enablement prefunds ₦1,000 automatically.
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Status:{' '}
                <span
                  style={{
                    fontWeight: 700,
                    color: user.savingsWalletEnabled ? 'var(--success)' : 'var(--text-muted)',
                  }}
                >
                  {user.savingsWalletEnabled ? 'ENABLED' : 'DISABLED'}
                </span>
              </div>
              <button
                type="button"
                disabled={updatingSavingsWallet || user.type === 'PENDING_TENANT'}
                className="btn btn-primary"
                onClick={handleToggleSavingsWallet}
                style={{ height: '38px' }}
              >
                {updatingSavingsWallet
                  ? 'Updating...'
                  : user.savingsWalletEnabled
                    ? 'Disable'
                    : 'Enable'}
              </button>
            </div>
            {user.type === 'PENDING_TENANT' ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '12px', margin: '10px 0 0 0' }}>
                This profile is pending; enable after the user is onboarded.
              </p>
            ) : null}
          </div>

          {/* Contact & In-App Notification Tool */}
          <div className="card" style={{ padding: '24px' }}>
            <h4 style={{ margin: '0 0 16px 0', fontSize: '15px' }}>Send In-App Notification</h4>
            {user.type === 'PENDING_TENANT' ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0 }}>
                In-app notifications are not available. This user has been invited but hasn't
                created their password credentials.
              </p>
            ) : (
              <form
                onSubmit={handleSendNotification}
                style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      marginBottom: '4px',
                    }}
                  >
                    Title
                  </label>
                  <input
                    type="text"
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="Enter alert title..."
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      marginBottom: '4px',
                    }}
                  >
                    Message
                  </label>
                  <textarea
                    value={notifMessage}
                    onChange={(e) => setNotifMessage(e.target.value)}
                    placeholder="Type notifications detail message..."
                    className="input"
                    style={{ height: '80px', resize: 'none', padding: '8px' }}
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingNotif}
                  className="btn btn-primary"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    height: '38px',
                  }}
                >
                  <Send size={14} /> {sendingNotif ? 'Sending alert...' : 'Dispatch Message'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Details list & Logs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Vouchers & Gaming Rewards */}
          {user.type === 'TENANT' && user.uuid && (
            <UserVouchersSection
              userUuid={user.uuid}
              userFirstName={user.firstName}
              userEmail={user.email}
              token={token}
            />
          )}

          {/* Admin Notes & Follow-up History */}
          <div className="card" style={{ padding: '24px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <StickyNote size={18} style={{ color: 'var(--accent)' }} />
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                  Admin Notes & Follow-up History
                </h4>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '100px',
                    backgroundColor: 'var(--surface-hover)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {adminNotes.length}
                </span>
              </div>
              {hasPaidOutside && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: '100px',
                    backgroundColor: 'rgba(245, 158, 11, 0.12)',
                    color: '#d97706',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <AlertCircle size={12} /> Paid Outside App
                </span>
              )}
            </div>

            {/* Quick Add Form */}
            <form
              onSubmit={handleAddNote}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                marginBottom: '18px',
                background: 'var(--surface-hover)',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Category:
                </span>
                <button
                  type="button"
                  onClick={() => setNewNoteCategory('PAID_OUTSIDE')}
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '100px',
                    cursor: 'pointer',
                    backgroundColor:
                      newNoteCategory === 'PAID_OUTSIDE' ? '#f59e0b' : 'transparent',
                    color: newNoteCategory === 'PAID_OUTSIDE' ? '#ffffff' : 'var(--text-muted)',
                    border:
                      newNoteCategory === 'PAID_OUTSIDE'
                        ? '1px solid #f59e0b'
                        : '1px solid var(--border)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Paid Outside App
                </button>
                <button
                  type="button"
                  onClick={() => setNewNoteCategory('GENERAL')}
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '100px',
                    cursor: 'pointer',
                    backgroundColor:
                      newNoteCategory === 'GENERAL' ? 'var(--text)' : 'transparent',
                    color:
                      newNoteCategory === 'GENERAL' ? 'var(--surface)' : 'var(--text-muted)',
                    border:
                      newNoteCategory === 'GENERAL'
                        ? '1px solid var(--text)'
                        : '1px solid var(--border)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  General Note
                </button>
              </div>

              <div>
                <textarea
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Record payment details, external receipt info, or admin follow-up notes..."
                  rows={3}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text)',
                    fontSize: '13px',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  disabled={addingNote || !newNoteText.trim()}
                  className="btn btn-primary"
                  style={{
                    height: '36px',
                    padding: '0 16px',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Plus size={14} /> {addingNote ? 'Saving...' : 'Add Note'}
                </button>
              </div>
            </form>

            {/* Note Thread List */}
            {adminNotes.length === 0 ? (
              <div
                style={{
                  color: 'var(--text-muted)',
                  fontSize: '13px',
                  textAlign: 'center',
                  padding: '20px',
                  border: '1px dashed var(--border)',
                  borderRadius: '10px',
                }}
              >
                No admin notes recorded for this tenant yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '350px', overflowY: 'auto' }}>
                {adminNotes.map((n: any) => {
                  const isPo = n.category === 'PAID_OUTSIDE'
                  return (
                    <div
                      key={n.uuid || n.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '10px',
                        background: 'var(--surface)',
                        border: isPo
                          ? '1px solid rgba(245, 158, 11, 0.35)'
                          : '1px solid var(--border)',
                        boxShadow: isPo ? '0 1px 4px rgba(245, 158, 11, 0.05)' : 'none',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '100px',
                              backgroundColor: isPo
                                ? 'rgba(245, 158, 11, 0.12)'
                                : 'var(--surface-hover)',
                              color: isPo ? '#d97706' : 'var(--text-secondary)',
                              border: isPo
                                ? '1px solid rgba(245, 158, 11, 0.25)'
                                : '1px solid var(--border)',
                            }}
                          >
                            {isPo ? 'Paid Outside' : 'General'}
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            by <strong>{n.adminEmail || 'Admin'}</strong>
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>•</span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {new Date(n.createdAt).toLocaleDateString('en-GB', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.uuid)}
                          disabled={deletingNoteUuid === n.uuid}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--text-muted)',
                            padding: '4px',
                            borderRadius: '4px',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                          title="Delete note"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div
                        style={{
                          fontSize: '13px',
                          color: 'var(--text)',
                          whiteSpace: 'pre-wrap',
                          lineHeight: 1.5,
                        }}
                      >
                        {n.note}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Edit Profile Details */}
          {isDeveloper && (
            <div className="card" style={{ padding: '24px' }}>
              <h4
                style={{
                  margin: '0 0 16px 0',
                  fontSize: '15px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <Edit2 size={16} /> Edit Profile Details
              </h4>
              <form
                onSubmit={handleUpdateProfile}
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}
              >
                <div>
                  <label className="section-label" style={{ marginBottom: '4px' }}>
                    First Name
                  </label>
                  <input
                    type="text"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="section-label" style={{ marginBottom: '4px' }}>
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="section-label" style={{ marginBottom: '4px' }}>
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="section-label" style={{ marginBottom: '4px' }}>
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="input"
                  />
                </div>
                <div
                  style={{
                    gridColumn: 'span 2',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    marginTop: '8px',
                  }}
                >
                  <button
                    type="submit"
                    disabled={updatingProfile}
                    className="btn btn-primary"
                    style={{ height: '38px' }}
                  >
                    {updatingProfile ? 'Saving updates...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Rent History Requests & Credibility Impact */}
          <div className="card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4
                style={{
                  margin: 0,
                  fontSize: '15px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <FileText size={16} style={{ color: 'var(--accent)' }} /> Rent History Requests &amp; Score Impact
              </h4>
              {user.upwardScore?.metrics && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    color: 'var(--success)',
                  }}
                >
                  {user.upwardScore.metrics.historyYears} Yrs History Included
                </span>
              )}
            </div>

            {/* Rent Score Breakdown Metrics Grid */}
            {user.upwardScore?.metrics && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '10px',
                  marginBottom: '20px',
                  padding: '12px',
                  backgroundColor: 'var(--surface-hover)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    History Length
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '2px' }}>
                    {user.upwardScore.metrics.historyYears} yrs
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    On-Time Rate
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '2px', color: 'var(--success)' }}>
                    {user.upwardScore.metrics.ptPercentage.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Longest Streak
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '2px' }}>
                    {user.upwardScore.metrics.longestStreak} cycles
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Discipline
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '2px' }}>
                    {user.upwardScore.metrics.discipline.toFixed(0)}%
                  </div>
                </div>
              </div>
            )}

            {/* List of Requests */}
            {user.credibilityRequests && user.credibilityRequests.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {user.credibilityRequests.map((req) => {
                  const isExpanded = expandedReqId === req.id
                  return (
                    <div
                      key={req.id}
                      style={{
                        padding: '16px',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--surface)',
                        border: '1px solid var(--border)',
                        boxShadow: 'var(--shadow-xs)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text)' }}>
                              {req.pmDetails.companyName || req.pmDetails.managerName || 'Property Manager / Landlord'}
                            </span>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '10px',
                                textTransform: 'uppercase',
                                backgroundColor:
                                  req.status === 'COMPLETED'
                                    ? 'var(--success-faint)'
                                    : req.status === 'REJECTED'
                                    ? 'var(--danger-faint)'
                                    : 'var(--warning-faint)',
                                color:
                                  req.status === 'COMPLETED'
                                    ? 'var(--success)'
                                    : req.status === 'REJECTED'
                                    ? 'var(--danger)'
                                    : 'var(--warning)',
                              }}
                            >
                              {req.status === 'COMPLETED' ? 'Fulfilled' : req.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            Property: <strong>{req.propertyAddress}</strong>
                          </div>
                          {req.pmDetails.email && (
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                              PM Email: {req.pmDetails.email} {req.pmDetails.phone && `• Phone: ${req.pmDetails.phone}`}
                            </div>
                          )}
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <span
                            style={{
                              fontSize: '12px',
                              fontWeight: 700,
                              color: req.status === 'COMPLETED' ? 'var(--success)' : 'var(--text-muted)',
                              display: 'block',
                            }}
                          >
                            {req.yearsOfHistory} Yrs Received
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', display: 'block' }}>
                            {req.submittedRecordsCount} records
                          </span>
                        </div>
                      </div>

                      {/* Timestamps */}
                      <div
                        style={{
                          display: 'flex',
                          gap: '16px',
                          marginTop: '12px',
                          paddingTop: '10px',
                          borderTop: '1px dashed var(--border)',
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <div>
                          Sent to PM:{' '}
                          <strong style={{ color: 'var(--text)', fontWeight: 600 }}>
                            {new Date(req.sentToPmAt).toLocaleString()}
                          </strong>
                        </div>
                        <div>
                          Fulfilled:{' '}
                          <strong style={{ color: req.fulfilledAt ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
                            {req.fulfilledAt ? new Date(req.fulfilledAt).toLocaleString() : 'Pending Response'}
                          </strong>
                        </div>
                      </div>

                      {/* Submitted Records Expandable */}
                      {req.submittedRecords && req.submittedRecords.length > 0 && (
                        <div style={{ marginTop: '10px' }}>
                          <button
                            type="button"
                            onClick={() => setExpandedReqId(isExpanded ? null : req.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--accent)',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: 0,
                            }}
                          >
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            {isExpanded ? 'Hide Submitted Rent Records' : `View ${req.submittedRecords.length} Submitted Rent Records`}
                          </button>

                          {isExpanded && (
                            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {req.submittedRecords.map((cycle) => (
                                <div
                                  key={cycle.id}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    fontSize: '12px',
                                    padding: '8px 12px',
                                    borderRadius: '6px',
                                    backgroundColor: 'var(--surface-hover)',
                                    border: '1px solid var(--border)',
                                  }}
                                >
                                  <div>
                                    <span style={{ fontWeight: 600 }}>₦{cycle.amountOwed.toLocaleString()}</span>
                                    <span style={{ color: 'var(--text-muted)', marginLeft: '8px' }}>
                                      Due: {new Date(cycle.dueDate).toLocaleDateString()}
                                    </span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {cycle.paidAt && (
                                      <span style={{ color: 'var(--text-secondary)' }}>
                                        Paid: {new Date(cycle.paidAt).toLocaleDateString()}
                                      </span>
                                    )}
                                    <span
                                      style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        padding: '1px 6px',
                                        borderRadius: '4px',
                                        backgroundColor:
                                          cycle.status.includes('ON_TIME') || cycle.status === 'PAID'
                                            ? 'var(--success-faint)'
                                            : 'var(--warning-faint)',
                                        color:
                                          cycle.status.includes('ON_TIME') || cycle.status === 'PAID'
                                            ? 'var(--success)'
                                            : 'var(--warning)',
                                      }}
                                    >
                                      {cycle.status}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0 }}>
                No rent history requests have been initiated by this tenant yet.
              </p>
            )}
          </div>

          {/* Properties section */}
          <div className="card" style={{ padding: '24px' }}>
            <h4
              style={{
                margin: '0 0 16px 0',
                fontSize: '15px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Home size={16} /> Linked Tenancy Properties ({user.properties?.length || 0})
              </span>
              {totalPropertiesRent > 0 && (
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--clay)', background: 'var(--clay-faint)', padding: '2px 10px', borderRadius: '100px' }}>
                  Total Rent: ₦{totalPropertiesRent.toLocaleString()}
                </span>
              )}
            </h4>
            {user.properties && user.properties.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  maxHeight: '600px',
                  overflowY: 'auto',
                  paddingRight: '4px',
                }}
              >
                {user.properties.map((prop: any) => {
                  const isHistoryOpen = !!expandedPropHistory[prop.id]
                  const periods = prop.tenancyPeriods || []
                  const hasPeriods = periods.length > 0
                  const isSettled = prop.amountRemaining === 0 && prop.isFirstRent === false
                  const isPartial = (prop.amountPaid || 0) > 0 && (prop.amountRemaining || 0) > 0
                  const isFirstRent = prop.isFirstRent

                  const rentAmount = prop.rentAmount || 0
                  const amountPaid = prop.amountPaid || 0
                  const amountRemaining = prop.amountRemaining || 0
                  const paidPercent = rentAmount > 0 ? Math.min(100, Math.round((amountPaid / rentAmount) * 100)) : 0

                  const formatPeriodDate = (d: any) => {
                    if (!d) return '—'
                    const date = new Date(d)
                    return isNaN(date.getTime())
                      ? '—'
                      : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
                  }

                  return (
                    <div
                      key={prop.id}
                      style={{
                        borderRadius: 'var(--radius-lg, 10px)',
                        backgroundColor: 'var(--surface-hover)',
                        border: '1px solid var(--border)',
                        overflow: 'hidden',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {/* Property Header */}
                      <div
                        style={{
                          padding: '16px 20px',
                          borderBottom: '1px solid var(--border)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '16px',
                          backgroundColor: 'rgba(255, 255, 255, 0.02)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 600, fontSize: '15px' }}>
                              {prop.pmUnit?.property?.address ||
                                prop.location?.address ||
                                prop.address ||
                                'Property Tenancy'}
                            </span>
                            {prop.pmUnit && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(79, 70, 229, 0.1)',
                                  color: '#6366f1',
                                  fontWeight: 600,
                                }}
                              >
                                Unit: {prop.pmUnit.unitName}
                              </span>
                            )}
                            {!prop.pmUnit && prop.unitName && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(79, 70, 229, 0.1)',
                                  color: '#6366f1',
                                  fontWeight: 600,
                                }}
                              >
                                {[prop.blockName, prop.unitName].filter(Boolean).join(' · ')}
                              </span>
                            )}
                            {prop.residentType === 'LANDLORD' && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(14, 165, 233, 0.12)',
                                  color: '#0284c7',
                                  fontWeight: 600,
                                }}
                              >
                                Landlord
                              </span>
                            )}
                            {prop.verificationStatus && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '12px',
                                  backgroundColor:
                                    prop.verificationStatus === 'APPROVED' || prop.isVerified
                                      ? 'rgba(16, 185, 129, 0.12)'
                                      : prop.verificationStatus === 'REJECTED' ||
                                          prop.verificationStatus === 'FAILED'
                                        ? 'rgba(239, 68, 68, 0.12)'
                                        : 'rgba(245, 158, 11, 0.14)',
                                  color:
                                    prop.verificationStatus === 'APPROVED' || prop.isVerified
                                      ? '#10b981'
                                      : prop.verificationStatus === 'REJECTED' ||
                                          prop.verificationStatus === 'FAILED'
                                        ? '#dc2626'
                                        : '#d97706',
                                  fontWeight: 600,
                                }}
                              >
                                {prop.verificationStatus}
                              </span>
                            )}
                          </div>
                          <span
                            style={{
                              fontSize: '12px',
                              color: 'var(--text-secondary)',
                              display: 'block',
                              marginTop: '3px',
                            }}
                          >
                            {[
                              prop.location?.subarea,
                              prop.location?.area || prop.pmUnit?.property?.area || prop.city,
                              prop.location?.state || prop.pmUnit?.property?.state || prop.state,
                              prop.location?.country || 'Nigeria',
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                          <span
                            style={{
                              fontSize: '12px',
                              color: 'var(--text-muted)',
                              display: 'block',
                              marginTop: '4px',
                            }}
                          >
                            Managed by:{' '}
                            {prop.pm ? (
                              <Link
                                to={`/pms/${prop.pm.uuid}`}
                                style={{
                                  color: 'var(--accent)',
                                  textDecoration: 'none',
                                  fontWeight: 600,
                                }}
                              >
                                {prop.pm.businessName || 'Property Manager'}
                              </Link>
                            ) : (
                              prop.company?.name || 'Upward Platform'
                            )}
                          </span>

                          {(prop.externalPropertyId || prop.externalUnitId) && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                              {prop.externalPropertyId && (
                                <span
                                  style={{
                                    fontSize: '10px',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: 'rgba(0, 0, 0, 0.04)',
                                    color: 'var(--text-secondary)',
                                    border: '1px solid var(--border)',
                                    fontFamily: 'monospace',
                                  }}
                                >
                                  Ext Prop: {prop.externalPropertyId}
                                </span>
                              )}
                              {prop.externalUnitId && (
                                <span
                                  style={{
                                    fontSize: '10px',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: 'rgba(0, 0, 0, 0.04)',
                                    color: 'var(--text-secondary)',
                                    border: '1px solid var(--border)',
                                    fontFamily: 'monospace',
                                  }}
                                >
                                  Ext Unit: {prop.externalUnitId}
                                </span>
                              )}
                            </div>
                          )}

                          {prop.latestWebhook && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                marginTop: '8px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  backgroundColor:
                                    prop.latestWebhook.status === 'SENT' ||
                                    prop.latestWebhook.status === 'DELIVERED' ||
                                    prop.latestWebhook.status === 'SUCCESS'
                                      ? 'rgba(16, 185, 129, 0.12)'
                                      : prop.latestWebhook.status === 'DEAD_LETTER' ||
                                          prop.latestWebhook.status === 'FAILED'
                                        ? 'rgba(239, 68, 68, 0.12)'
                                        : 'rgba(245, 158, 11, 0.14)',
                                  color:
                                    prop.latestWebhook.status === 'SENT' ||
                                    prop.latestWebhook.status === 'DELIVERED' ||
                                    prop.latestWebhook.status === 'SUCCESS'
                                      ? '#059669'
                                      : prop.latestWebhook.status === 'DEAD_LETTER' ||
                                          prop.latestWebhook.status === 'FAILED'
                                        ? '#dc2626'
                                        : '#d97706',
                                }}
                              >
                                GT Webhook: {prop.latestWebhook.status}
                                {prop.latestWebhook.responseCode
                                  ? ` (${prop.latestWebhook.responseCode})`
                                  : ''}
                              </span>
                              {prop.latestWebhook.errorMessage &&
                                (prop.latestWebhook.status === 'DEAD_LETTER' ||
                                  prop.latestWebhook.status === 'FAILED') && (
                                  <span style={{ fontSize: '11px', color: '#dc2626' }}>
                                    {prop.latestWebhook.errorMessage}
                                  </span>
                                )}
                            </div>
                          )}

                          {canManageConnections &&
                            !prop.isVerified &&
                            !prop.externalUnitId &&
                            (prop.verificationStatus === 'PENDING' ||
                              prop.verificationStatus === 'REJECTED' ||
                              prop.verificationStatus === 'FAILED') && (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  marginTop: '10px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                {prop.company?.platformId && (
                                  <button
                                    type="button"
                                    disabled={
                                      resendingPropUuid === prop.uuid ||
                                      resettingPropUuid === prop.uuid
                                    }
                                    onClick={() => handleResendConnection(prop.uuid)}
                                    className="btn btn-secondary"
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      height: '30px',
                                      padding: '0 10px',
                                      fontSize: '12px',
                                    }}
                                  >
                                    <RefreshCw size={12} />
                                    {resendingPropUuid === prop.uuid
                                      ? 'Resending...'
                                      : 'Resend to GT'}
                                  </button>
                                )}

                                {confirmResetPropUuid === prop.uuid ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={resettingPropUuid === prop.uuid}
                                      onClick={() => handleResetConnection(prop.uuid)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        height: '30px',
                                        padding: '0 10px',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        borderRadius: '8px',
                                        border: '1px solid #dc2626',
                                        backgroundColor: '#dc2626',
                                        color: '#ffffff',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {resettingPropUuid === prop.uuid
                                        ? 'Resetting...'
                                        : 'Confirm Reset'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={resettingPropUuid === prop.uuid}
                                      onClick={() => setConfirmResetPropUuid(null)}
                                      className="btn btn-secondary"
                                      style={{
                                        height: '30px',
                                        padding: '0 10px',
                                        fontSize: '12px',
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={
                                      resendingPropUuid === prop.uuid ||
                                      resettingPropUuid === prop.uuid
                                    }
                                    onClick={() => setConfirmResetPropUuid(prop.uuid)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      height: '30px',
                                      padding: '0 10px',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      borderRadius: '8px',
                                      border: '1px solid rgba(220, 38, 38, 0.35)',
                                      backgroundColor: 'rgba(220, 38, 38, 0.08)',
                                      color: '#dc2626',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <RotateCcw size={12} />
                                    Reset Connection
                                  </button>
                                )}
                              </div>
                            )}
                        </div>

                        {/* Tenancy Lifespan Summary Tag */}
                        <div
                          style={{
                            textAlign: 'right',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: '4px',
                          }}
                        >
                          {prop.tenancyDurationMonths > 0 && (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                color: '#10b981',
                                fontSize: '12px',
                                fontWeight: 600,
                              }}
                            >
                              <Clock size={12} />
                              <span>
                                Tenancy: {prop.tenancyDurationYears} yrs ({prop.tenancyDurationMonths} mos)
                              </span>
                            </div>
                          )}
                          {prop.initialStartDate && (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Onboarded: {formatPeriodDate(prop.initialStartDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Active Rental Cycle Box */}
                      <div style={{ padding: '16px 20px', backgroundColor: 'rgba(0, 0, 0, 0.01)' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '10px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <CalendarRange size={14} style={{ color: 'var(--accent)' }} />
                            <span style={{ fontSize: '13px', fontWeight: 600 }}>Active Rental Cycle</span>
                            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                              ({formatPeriodDate(prop.rentStartDate)} — {formatPeriodDate(prop.rentEndDate)})
                            </span>
                          </div>
                          <div>
                            {isSettled ? (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(16, 185, 129, 0.1)',
                                  color: '#10b981',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <CheckCircle2 size={12} /> Fully Settled
                              </span>
                            ) : isFirstRent ? (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(245, 158, 11, 0.1)',
                                  color: '#f59e0b',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <AlertCircle size={12} /> Onboarding Cycle
                              </span>
                            ) : isPartial ? (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(59, 130, 246, 0.1)',
                                  color: '#3b82f6',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <Activity size={12} /> Partially Paid ({paidPercent}%)
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  borderRadius: '12px',
                                  backgroundColor: 'rgba(156, 163, 175, 0.1)',
                                  color: 'var(--text-muted)',
                                  fontWeight: 600,
                                }}
                              >
                                Active
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Progress Bar & Amount Metrics */}
                        <div style={{ marginTop: '8px' }}>
                          <div
                            style={{
                              height: '6px',
                              width: '100%',
                              backgroundColor: 'var(--border)',
                              borderRadius: '3px',
                              overflow: 'hidden',
                              marginBottom: '8px',
                            }}
                          >
                            <div
                              style={{
                                height: '100%',
                                width: `${paidPercent}%`,
                                backgroundColor: isSettled ? '#10b981' : 'var(--accent)',
                                borderRadius: '3px',
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(3, 1fr)',
                              gap: '12px',
                              marginTop: '10px',
                              padding: '10px 12px',
                              backgroundColor: 'var(--surface)',
                              borderRadius: 'var(--radius-md, 8px)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            <div>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>
                                Rent Amount
                              </span>
                              <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                {rentAmount > 0 ? `₦${rentAmount.toLocaleString()}` : <span style={{ color: 'var(--text-muted)' }}>Not specified</span>}
                              </span>
                            </div>
                            <div>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>
                                Amount Paid
                              </span>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#10b981' }}>
                                ₦{amountPaid.toLocaleString()}
                              </span>
                            </div>
                            <div>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>
                                Remaining Balance
                              </span>
                              <span
                                style={{
                                  fontSize: '13px',
                                  fontWeight: 600,
                                  color: amountRemaining > 0 ? '#ef4444' : 'var(--text-muted)',
                                }}
                              >
                                ₦{amountRemaining.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Tenancy History Accordion */}
                      {hasPeriods && (
                        <div style={{ borderTop: '1px solid var(--border)' }}>
                          <button
                            type="button"
                            onClick={() => togglePropHistory(prop.id)}
                            style={{
                              width: '100%',
                              padding: '12px 20px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              backgroundColor: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--text)',
                              fontSize: '13px',
                              fontWeight: 600,
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <History size={14} style={{ color: 'var(--accent)' }} />
                              Tenancy Periods History ({periods.length} {periods.length === 1 ? 'cycle' : 'cycles'})
                            </span>
                            <span
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '12px',
                                color: 'var(--accent)',
                              }}
                            >
                              {isHistoryOpen ? 'Hide History' : 'View Timeline'}
                              {isHistoryOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </span>
                          </button>

                          {isHistoryOpen && (
                            <div
                              style={{
                                padding: '0 20px 16px 20px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '10px',
                              }}
                            >
                              {periods.map((tp: any, idx: number) => {
                                const isTpSettled = tp.status === 'SETTLED'
                                const isLatest = idx === periods.length - 1
                                return (
                                  <div
                                    key={tp.id || idx}
                                    style={{
                                      padding: '12px 14px',
                                      borderRadius: 'var(--radius-md, 8px)',
                                      backgroundColor: 'var(--surface)',
                                      border: '1px solid var(--border)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '8px',
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 6px',
                                            borderRadius: '4px',
                                            backgroundColor: 'rgba(255, 255, 255, 0.08)',
                                            color: 'var(--text)',
                                          }}
                                        >
                                          Cycle #{tp.sequenceNumber || idx + 1}
                                        </span>
                                        <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                          {formatPeriodDate(tp.startDate)} — {formatPeriodDate(tp.endDate)}
                                        </span>
                                        {tp.isInitial && (
                                          <span
                                            style={{
                                              fontSize: '10px',
                                              color: 'var(--text-muted)',
                                              fontWeight: 500,
                                            }}
                                          >
                                            (Initial Onboarding)
                                          </span>
                                        )}
                                        {isLatest && !tp.isInitial && (
                                          <span style={{ fontSize: '10px', color: 'var(--accent)', fontWeight: 600 }}>
                                            (Current Active)
                                          </span>
                                        )}
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <span style={{ fontWeight: 600, fontSize: '13px' }}>
                                          ₦{(tp.rentAmount || rentAmount).toLocaleString()}
                                        </span>
                                        <span
                                          style={{
                                            fontSize: '10px',
                                            padding: '2px 6px',
                                            borderRadius: '4px',
                                            fontWeight: 600,
                                            backgroundColor: isTpSettled
                                              ? 'rgba(16, 185, 129, 0.1)'
                                              : 'rgba(59, 130, 246, 0.1)',
                                            color: isTpSettled ? '#10b981' : '#3b82f6',
                                          }}
                                        >
                                          {tp.status || (isTpSettled ? 'SETTLED' : 'ACTIVE')}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Associated Payments List */}
                                    {tp.payments && tp.payments.length > 0 && (
                                      <div
                                        style={{
                                          marginTop: '4px',
                                          paddingTop: '6px',
                                          borderTop: '1px dashed var(--border)',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '4px',
                                        }}
                                      >
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            color: 'var(--text-muted)',
                                            fontWeight: 600,
                                          }}
                                        >
                                          Applied Payments ({tp.payments.length}):
                                        </span>
                                        {tp.payments.map((pay: any, pIdx: number) => (
                                          <div
                                            key={pay.id || pIdx}
                                            style={{
                                              fontSize: '11px',
                                              display: 'flex',
                                              justifyContent: 'space-between',
                                              color: 'var(--text-secondary)',
                                            }}
                                          >
                                            <span>
                                              ₦{(pay.amount || 0).toLocaleString()} • {formatPeriodDate(pay.paymentDate)}
                                              {pay.notes && ` • ${pay.notes}`}
                                            </span>
                                            <span style={{ color: '#10b981', fontWeight: 500 }}>
                                              {pay.status || 'SUCCESS'}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0 }}>
                No active tenancy properties are linked to this profile.
              </p>
            )}
          </div>

          {/* Transaction Ledger */}
          <div className="card" style={{ padding: '24px' }}>
            <h4
              style={{
                margin: '0 0 16px 0',
                fontSize: '15px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <DollarSign size={16} /> Transaction Ledger
            </h4>
            <DataTable
              data={user.transactions || []}
              columns={transactionColumns}
              emptyTitle="No successful transaction history recorded for this user."
              keyExtractor={(tx) => tx.id.toString()}
            />
          </div>

          {/* Activity Log Feed */}
          <div className="card" style={{ padding: '24px' }}>
            <h4
              style={{
                margin: '0 0 16px 0',
                fontSize: '15px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Activity size={16} /> App Action Logs
            </h4>
            {user.activityLogs && user.activityLogs.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  maxHeight: '300px',
                  overflowY: 'auto',
                  paddingRight: '4px',
                }}
              >
                {user.activityLogs.map((log: any) => (
                  <div
                    key={log.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--surface-hover)',
                      border: '1px solid var(--border)',
                      fontSize: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: '4px',
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{log.action}</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {new Date(log.createdAt).toLocaleDateString()} •{' '}
                        {new Date(log.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p style={{ margin: '0 0 4px 0', color: 'var(--text-secondary)' }}>
                      {log.description}
                    </p>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      IP: {log.ipAddress || 'unknown'} • App: {log.app}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: 0 }}>
                No recorded application events or checkins for this user.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default UserDetail
