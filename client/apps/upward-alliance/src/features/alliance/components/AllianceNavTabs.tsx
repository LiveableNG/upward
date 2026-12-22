'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Compass, List, Users, DollarSign } from 'lucide-react'
import { cn } from '@upward/ui'

interface AllianceNavTabsProps {
  activeTab?: 'discover' | 'my-listings' | 'referrals' | 'commissions'
  counts?: {
    listings?: number
    referrals?: number
    commissions?: number
  }
}

export function AllianceNavTabs({ activeTab, counts }: AllianceNavTabsProps) {
  const pathname = usePathname()

  const tabs = [
    {
      id: 'discover',
      label: 'Discover Network',
      href: '/discover',
      icon: Compass,
      isActive: activeTab === 'discover' || pathname === '/discover' || pathname.startsWith('/discover/'),
      count: undefined,
    },
    {
      id: 'my-listings',
      label: 'My Listings',
      href: '/listings',
      icon: List,
      isActive: activeTab === 'my-listings' || pathname === '/listings' || pathname.startsWith('/listings/'),
      count: counts?.listings,
    },
    {
      id: 'referrals',
      label: 'Referrals & Leads',
      href: '/referrals',
      icon: Users,
      isActive: activeTab === 'referrals' || pathname === '/referrals' || pathname.startsWith('/referrals/'),
      count: counts?.referrals,
    },
    {
      id: 'commissions',
      label: 'Commissions',
      href: '/commissions',
      icon: DollarSign,
      isActive: activeTab === 'commissions' || pathname === '/commissions' || pathname.startsWith('/commissions/'),
      count: counts?.commissions,
    },
  ]

  return (
    <nav className="alliance-segmented-nav" aria-label="Alliance sections">
      {tabs.map((tab) => {
        const Icon = tab.icon
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={cn(
              'alliance-segmented-tab',
              tab.isActive && 'alliance-segmented-tab--active'
            )}
          >
            <Icon size={16} />
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span className="alliance-segmented-tab__badge">{tab.count}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
