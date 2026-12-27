'use client'

import React, { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Check,
  Copy,
  Info,
  Loader2,
  LogOut,
  Settings2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import type {
  CoResidentAccessPreset,
  CoResidentMemberDto,
} from '../types'
import { PayPageShell } from '@/features/dashboard/components/payment/PayPageShell'
import { Modal } from '@/components/common/Modal'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/features/auth/AuthContext'
import {
  useLeaveUnitAsCoResident,
  useRevokeCoResident,
  useUnitCoResidents,
  useUpdateCoResidentPermissions,
} from '../hooks/useCoResidents'
import { InviteCoResidentModal } from './InviteCoResidentModal'
import { PendingCoResidentInviteBanner } from './PendingCoResidentInviteBanner'
import '../styles/co-residents.css'

export function CoResidentsScreen() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()

  const activeProperties = useMemo(
    () => (user?.properties || []).filter((p) => !p.isPastTenancy && p.uuid),
    [user?.properties],
  )

  const requestedUuid = searchParams.get('propertyUuid')
  const [selectedOverride, setSelectedOverride] = useState<string | null>(null)
  const selectedUuid =
    selectedOverride ||
    (requestedUuid && activeProperties.some((p) => p.uuid === requestedUuid)
      ? requestedUuid
      : activeProperties[0]?.uuid || null)

  const selectedProperty =
    activeProperties.find((p) => p.uuid === selectedUuid) || null

  const { data, isLoading } = useUnitCoResidents(selectedUuid)
  const updatePermsMutation = useUpdateCoResidentPermissions(selectedUuid)
  const revokeMutation = useRevokeCoResident(selectedUuid)
  const leaveMutation = useLeaveUnitAsCoResident()

  const [inviteOpen, setInviteOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<CoResidentMemberDto | null>(null)
  const [editPreset, setEditPreset] = useState<CoResidentAccessPreset>('FULL')
  const [editPerms, setEditPerms] = useState({
    canPayRent: true,
    canSaveRent: true,
    canAccessComplaintsAndVisitors: true,
    canAccessBillsAndDocuments: true,
  })
  const [confirmRevoke, setConfirmRevoke] = useState<CoResidentMemberDto | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [copiedUuid, setCopiedUuid] = useState<string | null>(null)

  const isMainResident = data?.role === 'MAIN_RESIDENT'
  const myCoResidentUuid = selectedProperty?.coResidentUuid || null

  const openEditPermissions = (member: CoResidentMemberDto) => {
    setEditingMember(member)
    setEditPreset(member.accessPreset)
    setEditPerms({ ...member.permissions })
  }

  const handleSavePermissions = async () => {
    if (!editingMember) return
    try {
      await updatePermsMutation.mutateAsync({
        coResidentUuid: editingMember.uuid,
        payload: {
          accessPreset: editPreset,
          ...(editPreset === 'FULL'
            ? {
                canPayRent: true,
                canSaveRent: true,
                canAccessComplaintsAndVisitors: true,
                canAccessBillsAndDocuments: true,
              }
            : editPerms),
        },
      })
      toastSuccess('Permissions updated.')
      setEditingMember(null)
    } catch (err: unknown) {
      toastError((err as { message?: string })?.message || 'Could not update permissions.')
    }
  }

  const handleConfirmRevoke = async () => {
    if (!confirmRevoke) return
    try {
      await revokeMutation.mutateAsync(confirmRevoke.uuid)
      toastSuccess(
        confirmRevoke.status === 'ACTIVE'
          ? 'Co-resident removed from this unit.'
          : 'Invitation cancelled.',
      )
      setConfirmRevoke(null)
    } catch (err: unknown) {
      toastError((err as { message?: string })?.message || 'Action failed.')
    }
  }

  const handleConfirmLeave = async () => {
    if (!myCoResidentUuid) return
    try {
      await leaveMutation.mutateAsync(myCoResidentUuid)
      toastSuccess('You have left this shared unit.')
      setConfirmLeave(false)
      router.push('/dashboard')
    } catch (err: unknown) {
      toastError((err as { message?: string })?.message || 'Could not leave unit.')
    }
  }

  const handleCopyInvite = async (member: CoResidentMemberDto) => {
    if (!member.inviteUrl) return
    try {
      await navigator.clipboard.writeText(member.inviteUrl)
      setCopiedUuid(member.uuid)
      toastSuccess('Invite link copied!')
      setTimeout(() => setCopiedUuid(null), 2000)
    } catch {
      toastError('Could not copy invite link.')
    }
  }

  const statusBadge = (status: string) => {
    if (status === 'ACTIVE') return 'co-resident-card__badge co-resident-card__badge--active'
    return 'co-resident-card__badge co-resident-card__badge--pending'
  }

  const statusLabel = (status: string) => {
    if (status === 'ACTIVE') return 'Active'
    if (status === 'PENDING_APPROVAL') return 'Awaiting approval'
    if (status === 'PENDING_SIGNUP') return 'Invite sent'
    return status
  }

  return (
    <PayPageShell
      title="Co-residents"
      subtitle="Share your home unit with family or roommates."
      showBack
      onBack={() => router.back()}
    >
      <div className="co-residents">
        <PendingCoResidentInviteBanner />

        {activeProperties.length > 1 ? (
          <div className="co-resident-invite__field">
            <label className="co-resident-invite__label" htmlFor="co-res-prop-select">
              Home unit
            </label>
            <select
              id="co-res-prop-select"
              className="co-resident-invite__input"
              value={selectedUuid || ''}
              onChange={(e) => setSelectedOverride(e.target.value)}
            >
              {activeProperties.map((p) => (
                <option key={p.uuid} value={p.uuid}>
                  {[p.unitName, p.location?.address || p.address].filter(Boolean).join(' · ') ||
                    'Your home'}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {!selectedUuid ? (
          <div className="co-residents__card">
            <div className="co-residents__empty">
              <Users size={26} aria-hidden />
              <p style={{ margin: 0 }}>
                Add your home details first before inviting co-residents.
              </p>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--primary"
                onClick={() => router.push('/dashboard/setup/rental')}
              >
                Add rental details
              </button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="co-residents__card" style={{ alignItems: 'center', padding: 32 }}>
            <Loader2 size={22} className="animate-spin" style={{ color: 'var(--clay)' }} />
          </div>
        ) : data ? (
          <>
            <div className="co-residents__notice">
              <Info size={16} className="co-residents__notice-icon" aria-hidden />
              <span>
                {data.isPmConnected
                  ? 'Rent payments and home features can be shared based on permissions. Marketplace wallet, orders, and personal goals always stay separate.'
                  : 'Co-residents can save and pay rent toward the same landlord. My Home and Loans unlock automatically once your unit connects to a property manager.'}
              </span>
            </div>

            <div className="co-residents__card">
              <div className="co-residents__header">
                <div>
                  <h2 className="co-residents__title">Household members</h2>
                  <p className="co-residents__subtitle">
                    {data.coResidents.length} co-resident
                    {data.coResidents.length === 1 ? '' : 's'} linked to this unit
                  </p>
                </div>
                {isMainResident ? (
                  <button
                    type="button"
                    className="co-residents__btn co-residents__btn--primary"
                    onClick={() => setInviteOpen(true)}
                  >
                    <UserPlus size={15} aria-hidden />
                    <span>Invite</span>
                  </button>
                ) : null}
              </div>

              <div className="co-residents__list">
                {/* Main resident row */}
                <div className="co-resident-card">
                  <div className="co-resident-card__top">
                    <div className="co-resident-card__identity">
                      <div className="co-resident-card__avatar">
                        {(data.mainResident.firstName || 'M')[0].toUpperCase()}
                      </div>
                      <div className="co-resident-card__meta">
                        <p className="co-resident-card__name">
                          {`${data.mainResident.firstName} ${data.mainResident.lastName}`.trim()}
                        </p>
                        {data.mainResident.email ? (
                          <p className="co-resident-card__detail">{data.mainResident.email}</p>
                        ) : null}
                      </div>
                    </div>
                    <span className="co-resident-card__badge co-resident-card__badge--main">
                      Main resident
                    </span>
                  </div>
                </div>

                {data.coResidents.length === 0 ? (
                  <div className="co-residents__empty">
                    <Users size={22} aria-hidden />
                    <span>
                      {isMainResident
                        ? 'No co-residents added yet. Invite a spouse, family member, or roommate to share this unit.'
                        : 'You are the only co-resident on this unit.'}
                    </span>
                  </div>
                ) : (
                  data.coResidents.map((member) => (
                    <div key={member.uuid} className="co-resident-card">
                      <div className="co-resident-card__top">
                        <div className="co-resident-card__identity">
                          <div className="co-resident-card__avatar">
                            {(member.firstName || 'C')[0].toUpperCase()}
                          </div>
                          <div className="co-resident-card__meta">
                            <p className="co-resident-card__name">
                              {`${member.firstName} ${member.lastName}`.trim()}
                            </p>
                            <p className="co-resident-card__detail">
                              {[member.relationship, member.email || member.phone]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>
                        <span className={statusBadge(member.status)}>
                          {statusLabel(member.status)}
                        </span>
                      </div>

                      <div className="co-resident-card__perms">
                        <span
                          className={`co-resident-card__perm-pill${!member.permissions.canPayRent ? ' co-resident-card__perm-pill--off' : ''}`}
                        >
                          Pay rent
                        </span>
                        <span
                          className={`co-resident-card__perm-pill${!member.permissions.canSaveRent ? ' co-resident-card__perm-pill--off' : ''}`}
                        >
                          Save rent
                        </span>
                        <span
                          className={`co-resident-card__perm-pill${!member.permissions.canAccessComplaintsAndVisitors ? ' co-resident-card__perm-pill--off' : ''}`}
                        >
                          Complaints &amp; visitors
                        </span>
                        <span
                          className={`co-resident-card__perm-pill${!member.permissions.canAccessBillsAndDocuments ? ' co-resident-card__perm-pill--off' : ''}`}
                        >
                          Bills &amp; documents
                        </span>
                      </div>

                      {isMainResident ? (
                        <div className="co-resident-card__actions">
                          {member.inviteUrl ? (
                            <button
                              type="button"
                              className="co-residents__btn co-residents__btn--secondary"
                              onClick={() => handleCopyInvite(member)}
                            >
                              {copiedUuid === member.uuid ? (
                                <Check size={14} aria-hidden />
                              ) : (
                                <Copy size={14} aria-hidden />
                              )}
                              <span>
                                {copiedUuid === member.uuid ? 'Copied' : 'Copy link'}
                              </span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="co-residents__btn co-residents__btn--secondary"
                            onClick={() => openEditPermissions(member)}
                          >
                            <Settings2 size={14} aria-hidden />
                            <span>Permissions</span>
                          </button>
                          <button
                            type="button"
                            className="co-residents__btn co-residents__btn--danger"
                            onClick={() => setConfirmRevoke(member)}
                          >
                            <Trash2 size={14} aria-hidden />
                            <span>{member.status === 'ACTIVE' ? 'Remove' : 'Cancel'}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>

              {!isMainResident && myCoResidentUuid ? (
                <button
                  type="button"
                  className="co-residents__btn co-residents__btn--danger co-residents__btn--full"
                  onClick={() => setConfirmLeave(true)}
                >
                  <LogOut size={15} aria-hidden />
                  <span>Leave this unit</span>
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {selectedUuid ? (
        <InviteCoResidentModal
          isOpen={inviteOpen}
          onClose={() => setInviteOpen(false)}
          propertyUuid={selectedUuid}
        />
      ) : null}

      <Modal
        isOpen={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        size="md"
      >
        {editingMember ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text)' }}>
                Edit access for {editingMember.firstName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="co-resident-invite__presets">
              <button
                type="button"
                className={`co-resident-invite__preset${editPreset === 'FULL' ? ' co-resident-invite__preset--active' : ''}`}
                onClick={() => setEditPreset('FULL')}
              >
                <span className="co-resident-invite__preset-title">Full access</span>
                <span className="co-resident-invite__preset-desc">All features enabled</span>
              </button>
              <button
                type="button"
                className={`co-resident-invite__preset${editPreset === 'CUSTOM' ? ' co-resident-invite__preset--active' : ''}`}
                onClick={() => setEditPreset('CUSTOM')}
              >
                <span className="co-resident-invite__preset-title">Custom</span>
                <span className="co-resident-invite__preset-desc">Pick specific features</span>
              </button>
            </div>

            {editPreset === 'CUSTOM' ? (
              <div className="co-resident-invite__toggles">
                <label className="co-resident-invite__toggle-row">
                  <span>Pay rent</span>
                  <input
                    type="checkbox"
                    checked={editPerms.canPayRent}
                    onChange={(e) =>
                      setEditPerms((p) => ({ ...p, canPayRent: e.target.checked }))
                    }
                  />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Save rent (same landlord at maturity)</span>
                  <input
                    type="checkbox"
                    checked={editPerms.canSaveRent}
                    onChange={(e) =>
                      setEditPerms((p) => ({ ...p, canSaveRent: e.target.checked }))
                    }
                  />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Complaints &amp; visitor access</span>
                  <input
                    type="checkbox"
                    checked={editPerms.canAccessComplaintsAndVisitors}
                    onChange={(e) =>
                      setEditPerms((p) => ({
                        ...p,
                        canAccessComplaintsAndVisitors: e.target.checked,
                      }))
                    }
                  />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Estate bills &amp; documents</span>
                  <input
                    type="checkbox"
                    checked={editPerms.canAccessBillsAndDocuments}
                    onChange={(e) =>
                      setEditPerms((p) => ({
                        ...p,
                        canAccessBillsAndDocuments: e.target.checked,
                      }))
                    }
                  />
                </label>
              </div>
            ) : null}

            <button
              type="button"
              disabled={updatePermsMutation.isPending}
              className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
              onClick={handleSavePermissions}
            >
              {updatePermsMutation.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : null}
              <span>Save permissions</span>
            </button>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(confirmRevoke)}
        onClose={() => setConfirmRevoke(null)}
        size="sm"
      >
        {confirmRevoke ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text)' }}>
              {confirmRevoke.status === 'ACTIVE'
                ? 'Remove co-resident?'
                : 'Cancel invitation?'}
            </h3>
            <p className="co-residents__subtitle" style={{ margin: 0 }}>
              {confirmRevoke.status === 'ACTIVE'
                ? `${confirmRevoke.firstName} will lose access to this shared unit. Their personal marketplace wallet, orders, and goals will not be affected.`
                : `Cancel the pending invitation for ${confirmRevoke.firstName}?`}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--secondary"
                style={{ flex: 1 }}
                disabled={revokeMutation.isPending}
                onClick={() => setConfirmRevoke(null)}
              >
                Keep
              </button>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--danger"
                style={{ flex: 1 }}
                disabled={revokeMutation.isPending}
                onClick={handleConfirmRevoke}
              >
                {confirmRevoke.status === 'ACTIVE' ? 'Remove' : 'Cancel invite'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        size="sm"
      >
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text)' }}>
            Leave this shared unit?
          </h3>
          <p className="co-residents__subtitle" style={{ margin: 0 }}>
            You will lose access to this unit&apos;s rent payments and My Home features. Your personal marketplace wallet, orders, and goals remain yours.
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="co-residents__btn co-residents__btn--secondary"
              style={{ flex: 1 }}
              disabled={leaveMutation.isPending}
              onClick={() => setConfirmLeave(false)}
            >
              Stay
            </button>
            <button
              type="button"
              className="co-residents__btn co-residents__btn--danger"
              style={{ flex: 1 }}
              disabled={leaveMutation.isPending}
              onClick={handleConfirmLeave}
            >
              Leave unit
            </button>
          </div>
        </div>
      </Modal>
    </PayPageShell>
  )
}
