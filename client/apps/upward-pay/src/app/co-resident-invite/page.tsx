'use client'

import React, { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, Check, Home, Loader2, Users } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { useToast } from '@/components/common/Toast'
import FallbackSuspense from '@/components/FallbackSuspense'
import {
  useAcceptCoResidentInviteByToken,
  usePublicCoResidentInvite,
} from '@/features/co-residents/hooks/useCoResidents'
import {
  clearPendingCoResidentToken,
  savePendingCoResidentToken,
} from '@/features/co-residents/utils/coResidentContext'
import '@/features/co-residents/styles/co-residents.css'

function CoResidentInviteContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const { isLoggedIn, loading: authLoading } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()

  const { data: invite, isLoading, isError } = usePublicCoResidentInvite(token)
  const acceptMutation = useAcceptCoResidentInviteByToken()

  const handleAcceptLoggedIn = async () => {
    if (!token) return
    try {
      await acceptMutation.mutateAsync(token)
      clearPendingCoResidentToken()
      toastSuccess('You have joined as a co-resident!')
      router.replace('/dashboard')
    } catch (err: unknown) {
      toastError((err as { message?: string })?.message || 'Could not accept invitation.')
    }
  }

  const handleNavigateAuth = (mode: 'signup' | 'login') => {
    if (!token) return
    savePendingCoResidentToken(token)
    router.push(
      `/signup?mode=${mode}&coResidentToken=${encodeURIComponent(token)}`,
    )
  }

  if (isLoading || authLoading) {
    return (
      <div className="co-resident-invite-page">
        <div className="co-resident-invite-page__card" style={{ alignItems: 'center' }}>
          <Loader2 size={24} className="animate-spin" style={{ color: 'var(--clay)' }} />
          <p className="co-residents__subtitle" style={{ margin: 0 }}>
            Loading invitation…
          </p>
        </div>
      </div>
    )
  }

  if (!token || isError || !invite || !invite.valid) {
    return (
      <div className="co-resident-invite-page">
        <div className="co-resident-invite-page__card" style={{ textAlign: 'center', alignItems: 'center' }}>
          <AlertCircle size={32} style={{ color: '#b91c1c' }} aria-hidden />
          <h1 className="co-residents__title" style={{ fontSize: '1.15rem' }}>
            {invite?.expired ? 'Invitation expired' : 'Invitation unavailable'}
          </h1>
          <p className="co-residents__subtitle" style={{ margin: 0 }}>
            Ask the main resident to send you a fresh co-resident invitation link.
          </p>
          <button
            type="button"
            className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
            onClick={() => router.push(isLoggedIn ? '/dashboard' : '/signup')}
          >
            {isLoggedIn ? 'Go to dashboard' : 'Go to Upward'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="co-resident-invite-page">
      <div className="co-resident-invite-page__card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="co-resident-banner__icon">
            <Users size={18} aria-hidden />
          </div>
          <div>
            <h1 className="co-residents__title" style={{ fontSize: '1.125rem' }}>
              Co-resident invitation
            </h1>
            <p className="co-residents__subtitle" style={{ margin: 0 }}>
              From {invite.inviterFirstName}
            </p>
          </div>
        </div>

        <div className="co-resident-card">
          <div className="co-resident-card__identity">
            <div className="co-resident-card__avatar">
              <Home size={17} aria-hidden />
            </div>
            <div className="co-resident-card__meta">
              <p className="co-resident-card__name">{invite.propertyLabel}</p>
              <p className="co-resident-card__detail">
                {[invite.companyName, invite.unitName, invite.relationship]
                  .filter(Boolean)
                  .join(' · ') || 'Shared home unit'}
              </p>
            </div>
          </div>

          <div className="co-resident-card__perms">
            <span
              className={`co-resident-card__perm-pill${!invite.permissions.canPayRent ? ' co-resident-card__perm-pill--off' : ''}`}
            >
              Pay rent
            </span>
            <span
              className={`co-resident-card__perm-pill${!invite.permissions.canSaveRent ? ' co-resident-card__perm-pill--off' : ''}`}
            >
              Save rent
            </span>
            <span
              className={`co-resident-card__perm-pill${!invite.permissions.canAccessComplaintsAndVisitors ? ' co-resident-card__perm-pill--off' : ''}`}
            >
              Complaints &amp; visitors
            </span>
            <span
              className={`co-resident-card__perm-pill${!invite.permissions.canAccessBillsAndDocuments ? ' co-resident-card__perm-pill--off' : ''}`}
            >
              Bills &amp; documents
            </span>
          </div>
        </div>

        <p className="co-residents__subtitle" style={{ margin: 0 }}>
          Your marketplace wallet, orders, and personal goals stay completely separate. Rent savings mature to this unit&apos;s landlord.
          {!invite.isPmConnected
            ? ' My Home and Loans unlock automatically once connected to a property manager.'
            : ''}
        </p>

        {isLoggedIn ? (
          <button
            type="button"
            disabled={acceptMutation.isPending}
            className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
            onClick={handleAcceptLoggedIn}
          >
            {acceptMutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Check size={16} aria-hidden />
            )}
            <span>Approve &amp; join unit</span>
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
              onClick={() => handleNavigateAuth('signup')}
            >
              Create account &amp; join
            </button>
            <button
              type="button"
              className="co-residents__btn co-residents__btn--secondary co-residents__btn--full"
              onClick={() => handleNavigateAuth('login')}
            >
              I already have an account
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default function CoResidentInvitePage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading invitation…" />}>
      <CoResidentInviteContent />
    </Suspense>
  )
}
