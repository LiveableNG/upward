'use client'

import React, { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Settings,
  Users,
  LogOut,
  X,
  ChevronLeft,
  ChevronRight,
  PanelLeft,
  Contact,
  FileText,
  Inbox,
  Search,
  Sparkles,
  MoreVertical,
  Award,
  Compass,
  List,
  DollarSign,
  ShieldCheck,
} from 'lucide-react'
import { UpwardLogo } from '@/components/common/UpwardLogo'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/lib/utils'
import { useCredibilityRequests } from '@/features/pm/hooks/useCredibilityRequests'
import { listHomeRequests } from '@/features/pm/services/homeRequestService'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSubscription } from '@/features/pm/hooks/useSubscription'
import { usePricingModal } from '@/features/pm/hooks/usePricingModal'
import { useToast } from '@upward/ui'

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/dashboard' },
  { icon: Building2, label: 'Properties', href: '/properties' },
  { icon: ShieldCheck, label: 'Alliance', href: '#alliance-sso', isExclusive: true, isAllianceLauncher: true },
  { icon: Contact, label: 'Landlords', href: '/landlords' },
  { icon: Users, label: 'Tenants', href: '/tenants' },
  { icon: Search, label: 'Home Requests', href: '/home-requests' },
  { icon: Inbox, label: 'Requests', href: '/requests' },
  { icon: FileText, label: 'Documents', href: '/documents' },
  { icon: CreditCard, label: 'Payments', href: '/payments' },
  { icon: Settings, label: 'Settings', href: '/settings' },
]

export function Sidebar({ isOpen, onClose, isCollapsed, onToggleCollapse }: {
  isOpen?: boolean,
  onClose?: () => void,
  isCollapsed?: boolean,
  onToggleCollapse?: () => void
}) {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const { subscription } = useSubscription()
  const { openPricing } = usePricingModal()

  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsSettingsMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const { data: credibilityRequests = [] } = useCredibilityRequests()
  const { data: joinRequests = [] } = useQuery({
    queryKey: ['tenant-join-requests'],
    queryFn: async () => {
      const res = await api.get('/pm/tenants/join-requests')
      return res || []
    }
  })
  const { data: homeRequests = [] } = useQuery({
    queryKey: ['pm-home-requests'],
    queryFn: listHomeRequests,
  })

  const toast = useToast()
  const [isLaunchingAlliance, setIsLaunchingAlliance] = useState(false)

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
  })

  const handleLaunchAlliance = async () => {
    if (isLaunchingAlliance) return
    setIsLaunchingAlliance(true)
    try {
      const res: any = await api.post('/pm/alliance/profile/sso-token', {})
      const launchUrl = res?.data?.launchUrl || res?.launchUrl
      if (!launchUrl) {
        throw new Error('Unable to generate Alliance launch URL')
      }
      onClose?.()
      window.location.href = launchUrl
    } catch (err: any) {
      toast.error(err?.message || 'Unable to launch Upward Alliance right now')
      setIsLaunchingAlliance(false)
    }
  }

  const totalRequests = (credibilityRequests?.length || 0) + (joinRequests?.length || 0)
  const newHomeRequests = homeRequests.filter((request) => request.status === 'submitted').length

  const isEmployee = user?.accountType === 'PM_EMPLOYEE'

  const visibleNavItems = navItems.filter((item) => {
    if (item.label === 'Alliance') {
      const isEnabled =
        allianceProfile?.isEnabled === true || (allianceProfile as any)?.data?.isEnabled === true
      return isEnabled
    }
    return true
  })

  return (
    <>
      <div
        className={cn('sidebar-backdrop', isOpen && 'sidebar-backdrop--open')}
        onClick={onClose}
      />
      <aside className={cn('sidebar', isOpen && 'sidebar--open', isCollapsed && 'sidebar--collapsed')}>
        <div
          className="sidebar__header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed && !isOpen ? 'center' : 'space-between',
            flexDirection: isCollapsed && !isOpen ? 'column' : 'row',
            gap: 8,
            padding: '16px 14px',
          }}
        >
          <Link href="/dashboard" className="sidebar__logo" onClick={onClose} style={{ gap: 10 }}>
            <UpwardLogo size={26} color="var(--forest)" />
            {(!isCollapsed || isOpen) && (
              <span className="sidebar__brand" style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Upward PM
              </span>
            )}
          </Link>
          {!isOpen && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
              aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                borderRadius: 8,
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <PanelLeft size={20} strokeWidth={1.75} />
            </button>
          )}
          {isOpen && (
            <button className="sidebar__close" onClick={onClose}>
              <X size={20} />
            </button>
          )}
        </div>

        <nav className="sidebar__nav" style={{ padding: '12px 0 0 0' }}>
          <div className="sidebar__section" style={{ marginTop: 8 }}>
            <ul className="sidebar__list">
              {visibleNavItems.map((item) => {
                const Icon = item.icon
                const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`)
                const hasBadge =
                  (item.label === 'Requests' && totalRequests > 0) ||
                  (item.label === 'Home Requests' && newHomeRequests > 0)
                const badgeCount =
                  item.label === 'Home Requests' ? newHomeRequests : totalRequests

                return (
                  <li key={item.href} className="sidebar__item" style={item.label === 'Settings' ? { position: 'relative' } : undefined}>
                    {(item as any).isAllianceLauncher ? (
                      <button
                        type="button"
                        disabled={isLaunchingAlliance}
                        className="sidebar__link"
                        style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', cursor: 'pointer' }}
                        onClick={handleLaunchAlliance}
                      >
                        <div className="sidebar__link-icon-wrap">
                          <Icon size={21} strokeWidth={1.75} />
                        </div>
                        {(!isCollapsed || isOpen) && (
                          <>
                            <span style={{ flex: 1 }}>
                              {isLaunchingAlliance ? 'Opening Alliance...' : item.label}
                            </span>
                            <span className="sidebar__badge--exclusive">EXCLUSIVE</span>
                          </>
                        )}
                        <div className="sidebar__tooltip">Alliance Network (Exclusive)</div>
                      </button>
                    ) : (
                      <Link
                        href={item.href}
                        prefetch={item.href === '/dashboard' ? undefined : false}
                        className={cn(
                          'sidebar__link',
                          isActive && 'sidebar__link--active'
                        )}
                        onClick={onClose}
                      >
                        <div className="sidebar__link-icon-wrap">
                          <Icon size={21} strokeWidth={isActive ? 2 : 1.7} />
                          {hasBadge && isCollapsed && (
                            <span className="sidebar__badge sidebar__badge--dot" />
                          )}
                        </div>
                        {(!isCollapsed || isOpen) && (
                          <>
                            <span style={{ flex: 1 }}>{item.label}</span>
                            {hasBadge && (
                              <span className="sidebar__badge">{badgeCount}</span>
                            )}
                          </>
                        )}
                        <div className="sidebar__tooltip">{item.label}</div>
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>


        </nav>
      </aside>
    </>
  )
}
