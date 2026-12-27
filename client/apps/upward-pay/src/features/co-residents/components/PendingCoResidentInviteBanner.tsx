'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Home, Users, X } from 'lucide-react'
import { Modal } from '@/components/common/Modal'
import { useToast } from '@/components/common/Toast'
import type { PendingCoResidentInviteDto } from '../types'
import {
  usePendingCoResidentInvites,
  useRespondCoResidentInvite,
} from '../hooks/useCoResidents'
import '../styles/co-residents.css'

export function PendingCoResidentInviteBanner() {
  const router = useRouter()
  const { success: toastSuccess, error: toastError } = useToast()
  const { data } = usePendingCoResidentInvites(true)
  const respondMutation = useRespondCoResidentInvite()
  const [activeInvite, setActiveInvite] = useState<PendingCoResidentInviteDto | null>(null)

  const invites = data?.invites ?? []
  if (invites.length === 0) return null

  const first = invites[0]

  const handleRespond = async (
    invite: PendingCoResidentInviteDto,
    action: 'APPROVE' | 'DECLINE',
  ) => {
    try {
      await respondMutation.mutateAsync({ inviteUuid: invite.uuid, action })
      setActiveInvite(null)
      toastSuccess(
        action === 'APPROVE'
          ? 'You are now a co-resident of this home!'
          : 'Invitation declined.',
      )
      if (action === 'APPROVE') {
        router.push('/dashboard')
      }
    } catch (err: unknown) {
      toastError((err as { message?: string })?.message || 'Could not update invitation.')
    }
  }

  return (
    <>
      <div className="co-resident-banner" role="region" aria-label="Pending co-resident invitation">
        <div className="co-resident-banner__header">
          <div className="co-resident-banner__icon">
            <Users size={17} aria-hidden />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p className="co-resident-banner__title">
              {first.inviterName} invited you as a co-resident
            </p>
            <p className="co-resident-banner__desc">
              {first.propertyLabel}
              {invites.length > 1 ? ` · +${invites.length - 1} more` : ''}
            </p>
          </div>
        </div>
        <div className="co-resident-banner__actions">
          <button
            type="button"
            className="co-residents__btn co-residents__btn--primary"
            style={{ flex: 1 }}
            onClick={() => setActiveInvite(first)}
          >
            Review &amp; respond
          </button>
          <button
            type="button"
            className="co-residents__btn co-residents__btn--secondary"
            onClick={() => handleRespond(first, 'DECLINE')}
            disabled={respondMutation.isPending}
          >
            Decline
          </button>
        </div>
      </div>

      <Modal
        isOpen={Boolean(activeInvite)}
        onClose={() => setActiveInvite(null)}
        size="md"
      >
        {activeInvite ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)' }}>
                Join as co-resident?
              </h3>
              <button
                type="button"
                onClick={() => setActiveInvite(null)}
                aria-label="Close"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="co-resident-card">
              <div className="co-resident-card__identity">
                <div className="co-resident-card__avatar">
                  <Home size={16} aria-hidden />
                </div>
                <div className="co-resident-card__meta">
                  <p className="co-resident-card__name">{activeInvite.propertyLabel}</p>
                  <p className="co-resident-card__detail">
                    Invited by {activeInvite.inviterName}
                    {activeInvite.relationship ? ` · ${activeInvite.relationship}` : ''}
                  </p>
                </div>
              </div>
              <div className="co-resident-card__perms">
                <span
                  className={`co-resident-card__perm-pill${!activeInvite.permissions.canPayRent ? ' co-resident-card__perm-pill--off' : ''}`}
                >
                  Pay rent
                </span>
                <span
                  className={`co-resident-card__perm-pill${!activeInvite.permissions.canSaveRent ? ' co-resident-card__perm-pill--off' : ''}`}
                >
                  Save rent
                </span>
                <span
                  className={`co-resident-card__perm-pill${!activeInvite.permissions.canAccessComplaintsAndVisitors ? ' co-resident-card__perm-pill--off' : ''}`}
                >
                  Complaints &amp; visitors
                </span>
                <span
                  className={`co-resident-card__perm-pill${!activeInvite.permissions.canAccessBillsAndDocuments ? ' co-resident-card__perm-pill--off' : ''}`}
                >
                  Bills &amp; documents
                </span>
              </div>
            </div>

            <p className="co-residents__subtitle" style={{ margin: 0 }}>
              Approving links your account to this unit as your primary home. Your marketplace wallet, orders, and personal goals remain completely separate. Rent savings mature to this unit&apos;s landlord.
              {!activeInvite.isPmConnected
                ? ' My Home and Loans unlock automatically once the main resident connects to a property manager.'
                : ''}
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--secondary"
                style={{ flex: 1 }}
                disabled={respondMutation.isPending}
                onClick={() => handleRespond(activeInvite, 'DECLINE')}
              >
                Decline
              </button>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--primary"
                style={{ flex: 1 }}
                disabled={respondMutation.isPending}
                onClick={() => handleRespond(activeInvite, 'APPROVE')}
              >
                <Check size={15} aria-hidden />
                <span>Approve &amp; join</span>
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  )
}
