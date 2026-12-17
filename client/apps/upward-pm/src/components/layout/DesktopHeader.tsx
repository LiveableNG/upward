'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  LogOut,
  ShieldCheck,
  Building2,
  MoreVertical,
  Settings,
  ArrowLeftRight,
  Sparkles,
  BadgeCheck,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useVerificationStatus } from '@/features/pm/hooks/useVerification'
import { NotificationsMenu } from '@/components/common/NotificationsMenu'
import { useSubscription } from '@/features/pm/hooks/useSubscription'
import { usePricingModal } from '@/features/pm/hooks/usePricingModal'
import { api } from '@/lib/api'
import { UpwardLogo, useToast } from '@upward/ui'

export function DesktopHeader() {
  const { user, logout } = useAuth()
  const { data: verification } = useVerificationStatus()
  const { subscription } = useSubscription()
  const { openPricing } = usePricingModal()
  const toast = useToast()

  const [openMenu, setOpenMenu] = useState<'workspace' | 'account' | null>(null)
  const [isLaunchingAlliance, setIsLaunchingAlliance] = useState(false)
  const menusRef = useRef<HTMLDivElement>(null)

  const { data: allianceProfile } = useQuery({
    queryKey: ['pm-alliance-profile-check'],
    queryFn: async () => {
      try {
        return await api.get('/pm/alliance/profile')
      } catch {
        return null
      }
    },
    staleTime: 60_000,
    retry: false,
    enabled: Boolean(user),
  })

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menusRef.current && !menusRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    const avatarRingClass =
    subscription?.tier === 'TIER_3'
      ? 'desktop-header__avatar-ring--enterprise'
      : subscription?.tier === 'TIER_2'
        ? 'desktop-header__avatar-ring--pro'
        : 'desktop-header__avatar-ring--default'

  return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  if (!user) return null

  const isPending = verification?.status === 'PENDING'
  const isEmployee = user.accountType === 'PM_EMPLOYEE'
  const isAllianceEnabled =
    allianceProfile?.isEnabled === true || (allianceProfile as any)?.data?.isEnabled === true

  const planLabel =
    subscription?.tier === 'TIER_3'
      ? 'Enterprise Plan'
      : subscription?.tier === 'TIER_2'
        ? 'Professional Plan'
        : 'Free Plan'

  const companyDisplay = isEmployee
    ? user.employer?.companyName || 'Property Team'
    : user.businessName || `${user.firstName} ${user.lastName}`

  const handleLaunchAlliance = async () => {
    if (isLaunchingAlliance) return
    setIsLaunchingAlliance(true)
    try {
      const res: any = await api.post('/pm/alliance/profile/sso-token', {})
      const launchUrl = res?.data?.launchUrl || res?.launchUrl
      if (!launchUrl) throw new Error('Unable to generate Alliance launch URL')
      setOpenMenu(null)
      window.location.href = launchUrl
    } catch (err: any) {
      toast.error(err?.message || 'Unable to switch to Upward Alliance right now')
      setIsLaunchingAlliance(false)
    }
  }

  const avatarRingClass =
    subscription?.tier === 'TIER_3'
      ? 'desktop-header__avatar-ring--enterprise'
      : subscription?.tier === 'TIER_2'
        ? 'desktop-header__avatar-ring--pro'
        : 'desktop-header__avatar-ring--default'

  return (
    <header className="desktop-header">
      <div className="desktop-header__search" />

      <div className="desktop-header__actions" ref={menusRef}>
        {/* Notification Bell */}
        <NotificationsMenu />

        {/* Play Console–style Workspace & Platform Switcher Pill */}
        <div className="desktop-header__menu-wrap">
          <button
            type="button"
            className={`desktop-header__workspace-pill ${openMenu === 'workspace' ? 'desktop-header__workspace-pill--open' : ''}`}
            onClick={() => setOpenMenu((prev) => (prev === 'workspace' ? null : 'workspace'))}
            title="Workspace, plan & platform switcher"
            aria-label="Workspace, plan & platform switcher"
          >
            <Building2 size={16} />
            <MoreVertical size={15} />
          </button>

          {openMenu === 'workspace' && (
            <div className="desktop-header__popover">
              <div className="desktop-header__popover-head">
                <span className="desktop-header__popover-title">{companyDisplay}</span>
                <span className="desktop-header__popover-sub">
                  {isEmployee ? 'Employee' : 'Admin'} • {planLabel}
                </span>
              </div>

              <div className="desktop-header__popover-group">
                <Link
                  href="/settings"
                  prefetch={false}
                  className="desktop-header__popover-item"
                  onClick={() => setOpenMenu(null)}
                >
                  <Settings size={16} />
                  <span>Manage account & settings</span>
                </Link>

                {!isEmployee &&
                  process.env.NEXT_PUBLIC_DISABLE_SUBSCRIPTIONS !== 'true' && (
                    <button
                      type="button"
                      className="desktop-header__popover-item"
                      onClick={() => {
                        setOpenMenu(null)
                        openPricing()
                      }}
                    >
                      <Sparkles size={16} />
                      <span>
                        {subscription?.tier === 'FREE' ? 'Upgrade subscription plan' : 'Manage subscription'}
                      </span>
                    </button>
                  )}

                {isAllianceEnabled && (
                  <button
                    type="button"
                    disabled={isLaunchingAlliance}
                    className="desktop-header__popover-item"
                    onClick={handleLaunchAlliance}
                  >
                    <ArrowLeftRight size={16} />
                    <span>
                      {isLaunchingAlliance ? 'Opening Upward Alliance...' : 'Switch to Upward Alliance'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Circular User/Company Avatar with Subscription Tier Ring */}
        <div className="desktop-header__menu-wrap">
          <button
            type="button"
            className={`desktop-header__avatar-ring ${avatarRingClass} ${openMenu === 'account' ? 'desktop-header__avatar-ring--open' : ''}`}
            onClick={() => setOpenMenu((prev) => (prev === 'account' ? null : 'account'))}
            title={`${user.firstName} ${user.lastName} (${planLabel})`}
            aria-label="Account menu"
          >
            <span className="desktop-header__avatar-inner">
              {user.profilePic ? (
                <UserAvatar
                  src={user.profilePic}
                  alt={`${user.firstName} ${user.lastName}`}
                  size={36}
                  initials={`${user.firstName?.[0] || 'P'}${user.lastName?.[0] || 'M'}`}
                />
              ) : (
                <UpwardLogo size={21} color="var(--forest)" />
              )}
            </span>
          </button>

          {openMenu === 'account' && (
            <div className="desktop-header__popover">
              <div className="desktop-header__popover-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="desktop-header__popover-title">
                    {user.firstName} {user.lastName}
                  </span>
                  {user.isVerified && <BadgeCheck size={15} color="var(--forest)" />}
                </div>
                <span className="desktop-header__popover-sub">{user.email}</span>
                {!isEmployee && (
                  <span
                    className={`desktop-header__status-pill ${
                      user.isVerified
                        ? 'desktop-header__status-pill--verified'
                        : isPending
                          ? 'desktop-header__status-pill--pending'
                          : 'desktop-header__status-pill--unverified'
                    }`}
                  >
                    {user.isVerified ? 'Verified' : isPending ? 'Pending Review' : 'Unverified'}
                  </span>
                )}
              </div>

              <div className="desktop-header__popover-group">
                <Link
                  href="/settings"
                  prefetch={false}
                  className="desktop-header__popover-item"
                  onClick={() => setOpenMenu(null)}
                >
                  <ShieldCheck size={16} />
                  <span>Account & Verification</span>
                </Link>
                <button
                  type="button"
                  className="desktop-header__popover-item desktop-header__popover-item--danger"
                  onClick={() => {
                    setOpenMenu(null)
                    logout()
                  }}
                >
                  <LogOut size={16} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
