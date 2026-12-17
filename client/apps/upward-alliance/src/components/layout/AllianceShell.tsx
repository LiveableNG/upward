'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  Building2,
  Share2,
  Coins,
  UserCog,
  ArrowLeft,
  LogOut,
  Menu,
  X,
  Plus,
  Layers,
  Link2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { UpwardLogo } from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

const NAV_ITEMS = [
  { href: '/discover', label: 'Discover Network', icon: Compass },
  { href: '/listings', label: 'My Listings', icon: Building2 },
  { href: '/listings/bulk', label: 'Bulk Upload (5-10)', icon: Layers },
  { href: '/shares', label: 'Shared Links', icon: Link2 },
  { href: '/referrals', label: 'Referrals & Leads', icon: Share2 },
  { href: '/team', label: 'Team & Sub-Agents', icon: Users },
  { href: '/commissions', label: 'Commissions', icon: Coins },
  { href: '/verify', label: 'Verification', icon: ShieldCheck },
  { href: '/settings', label: 'Alliance Profile', icon: UserCog },
];

export function AllianceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, identitySource, returnUrl, isLoading, isAuthenticated, logout } = useAllianceAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isPublicRoute =
    pathname === '/' ||
    pathname.startsWith('/sso') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/shared') ||
    pathname.startsWith('/join');
  if (isPublicRoute) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="alliance-shell__loading">
        <div className="alliance-shell__spinner" />
        <p>Loading Upward Alliance...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const upwardPmUrl = process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002';
    const gtUrl = process.env.NEXT_PUBLIC_GT_DASHBOARD_URL || 'https://dashboard.goodtenants.io';

    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <div className="alliance-shell__brand alliance-shell__brand--centered">
            <UpwardLogo size={30} color="var(--forest)" />
            <span className="alliance-shell__brand-title">Alliance</span>
            <span className="alliance-shell__badge">EXCLUSIVE</span>
          </div>
          <h1>Launch from your Property Manager Dashboard</h1>
          <p>
            Upward Alliance is accessed seamlessly from your Upward PM or Good Tenants dashboard —
            no separate password required.
          </p>
          <div className="alliance-shell__unauth-actions">
            <Link href="/login" className="btn btn--primary">
              Quick Web Sign-In (OTP)
            </Link>
            <a href={upwardPmUrl} className="btn btn--secondary">
              Open Upward PM
            </a>
            <a href={gtUrl} className="btn btn--secondary">
              Open Good Tenants
            </a>
          </div>
        </div>
      </div>
    );
  }

  const hostLabel =
    identitySource === 'GOOD_TENANTS' ? 'Back to Good Tenants' : 'Back to Upward PM';
  const sourcePill =
    identitySource === 'GOOD_TENANTS'
      ? 'Good Tenants Partner'
      : identitySource === 'ALLIANCE_DIRECT'
        ? `Web Agent • ${profile?.verificationStatus || 'UNVERIFIED'}`
        : 'Upward PM';

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <div className="alliance-shell">
      <aside className={`alliance-shell__sidebar ${mobileOpen ? 'alliance-shell__sidebar--open' : ''}`}>
        <div className="alliance-shell__sidebar-top">
          <div className="alliance-shell__brand-row">
            <Link href="/discover" className="alliance-shell__brand" onClick={() => setMobileOpen(false)}>
              <UpwardLogo size={30} color="var(--forest)" />
              <span className="alliance-shell__brand-title">Alliance</span>
              <span className="alliance-shell__badge">EXCLUSIVE</span>
            </Link>
            <button
              type="button"
              className="alliance-shell__mobile-close"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X size={20} />
            </button>
          </div>

          <div className="alliance-shell__identity">
            <span className="alliance-shell__identity-name">
              {profile?.companyName || profile?.displayName || 'Property Manager'}
            </span>
            <span className="alliance-shell__identity-source">{sourcePill}</span>
          </div>

          <Link
            href="/listings/new"
            className="btn btn--primary alliance-shell__new-btn"
            onClick={() => setMobileOpen(false)}
          >
            <Plus size={16} />
            <span>Create Listing</span>
          </Link>

          <nav className="alliance-shell__nav">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === '/listings'
                  ? pathname === '/listings' ||
                    (pathname.startsWith('/listings/') && !pathname.startsWith('/listings/bulk'))
                  : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`alliance-shell__nav-link ${active ? 'alliance-shell__nav-link--active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="alliance-shell__sidebar-footer">
          {returnUrl && (
            <a href={returnUrl} className="alliance-shell__host-link">
              <ArrowLeft size={16} />
              <span>{hostLabel}</span>
            </a>
          )}
          <button type="button" onClick={handleLogout} className="alliance-shell__logout-btn">
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="alliance-shell__main">
        <header className="alliance-shell__topbar">
          <button
            type="button"
            className="alliance-shell__mobile-toggle"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <span className="alliance-shell__topbar-title">Upward Alliance Network</span>
          {returnUrl && (
            <a href={returnUrl} className="alliance-shell__topbar-back">
              <ArrowLeft size={14} />
              <span>{hostLabel}</span>
            </a>
          )}
        </header>

        <main className="alliance-shell__content">{children}</main>
      </div>
    </div>
  );
}
