'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  Building2,
  Share2,
  Coins,
  UserCog,
  ArrowLeftRight,
  LogOut,
  Menu,
  X,
  Plus,
  Layers,
  Link2,
  ShieldCheck,
  Users,
  PanelLeft,
  MoreVertical,
  BadgeCheck,
  ArrowUpRight,
  FileText,
  Lock,
} from 'lucide-react';
import { UpwardLogo, NotificationsMenu, NotificationPopup } from '@upward/ui';
import { GoodTenantsLogo } from '@/components/branding/GoodTenantsLogo';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';
import { CompleteProfileGateModal } from '@/components/auth/CompleteProfileGateModal';
import { WorkspacePackageModal } from '@/components/auth/WorkspacePackageModal';
import { AllianceFeatureGate } from '@/components/auth/AllianceFeatureGate';
import {
  useAllianceNotificationActions,
  useAllianceNotificationPopups,
  useAllianceNotifications,
} from '@/features/alliance/hooks/useAllianceNotifications';

const MARKETPLACE_NAV = [
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/listings', label: 'My Listings', icon: Building2 },
  { href: '/listings/new', label: 'Create Listings', icon: Layers },
];

const BROKERAGE_NAV = [
  { href: '/shares', label: 'Shared Links', icon: Link2 },
  { href: '/referrals', label: 'Referrals & Leads', icon: Share2 },
  { href: '/templates', label: 'Contracts', icon: FileText },
  { href: '/team', label: 'Team & Sub-Agents', icon: Users },
  { href: '/commissions', label: 'Commissions', icon: Coins },
];

const GATED_FULL_ROUTES: Array<{ prefix: string; title: string; description: string }> = [
  {
    prefix: '/listings/new',
    title: 'Listing Publishing Is Locked',
    description:
      'Complete quick account verification or join an approved Principal to publish single and multi-unit listings under your own entity.',
  },
  {
    prefix: '/listings/bulk',
    title: 'Listing Publishing Is Locked',
    description:
      'Complete quick account verification or join an approved Principal to publish multiple units in one workspace.',
  },
  {
    prefix: '/listings',
    title: 'My Listings Requires Full Access',
    description:
      'Verify your account to create, edit, and manage your own listings. You can keep referring partner properties in Lite Mode anytime.',
  },
  {
    prefix: '/shares',
    title: 'Shared Collections Require Full Access',
    description:
      'Verify your account to curate branded property collections. Individual 1-click referral links are already available on Discover.',
  },
  {
    prefix: '/templates',
    title: 'Contract Studio Requires Full Access',
    description:
      'Verify your account to author reusable tenancy agreements, import Word documents, and auto-fill offers.',
  },
  {
    prefix: '/team',
    title: 'Team & Sub-Agents Require Full Access',
    description:
      'Verify your account to invite sub-agents, manage your team hierarchy, and configure settlement accounts.',
  },
];

const LITE_NAV = [
  { href: '/discover', label: 'Discover', icon: Compass },
  { href: '/referrals', label: 'My Referrals', icon: Share2 },
  { href: '/commissions', label: 'Commissions', icon: Coins },
  { href: '/settings', label: 'Payout & Profile', icon: UserCog },
];

export function AllianceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    actor,
    identitySource,
    canPublishListings,
    workspaceMode,
    openPackageModal,
    returnUrl,
    isLoading,
    isAuthenticated,
    logout,
  } = useAllianceAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openMenu, setOpenMenu] = useState<'workspace' | 'account' | null>(null);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const headerMenusRef = useRef<HTMLDivElement>(null);

  const effectiveMode: 'LITE' | 'FULL' = workspaceMode;

  const isGatedPath = (href: string) =>
    !canPublishListings &&
    ['/listings', '/listings/new', '/shares', '/templates', '/team'].some(
      (p) => href === p || href.startsWith(`${p}/`),
    );

  const activeGateConfig =
    effectiveMode === 'FULL' && !canPublishListings
      ? GATED_FULL_ROUTES.find(
          (route) => pathname === route.prefix || pathname.startsWith(`${route.prefix}/`),
        ) ?? null
      : null;

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [profile?.avatarUrl]);

  const { data: notifData } = useAllianceNotifications(isAuthenticated);
  const { data: notifPopups = [], refetch: refetchPopups } = useAllianceNotificationPopups(isAuthenticated);
  const { markRead: markNotifRead, markAllRead: markAllNotifsRead } = useAllianceNotificationActions();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Automatically collapse the sidebar when entering the Listing Composer for maximum workspace width
  useEffect(() => {
    if (pathname === '/listings/new' || pathname === '/listings/bulk') {
      setIsCollapsed(true);
    }
  }, [pathname]);

  const isPublicRoute =
    pathname === '/' ||
    pathname.startsWith('/sso') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/join') ||
    (pathname.startsWith('/shared') && !isAuthenticated);
  if (isPublicRoute) {
    return (
      <>
        {children}
        <CompleteProfileGateModal />
      </>
    );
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
            <span className="alliance-shell__brand-title">Upward Alliance</span>
          </div>
          <h1>Launch from your Property Manager Dashboard</h1>
          <p>
            Upward Alliance is accessed seamlessly from your Upward PM or Good Tenants dashboard,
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
    identitySource === 'GOOD_TENANTS' ? 'Switch to Good Tenants' : 'Switch to Upward PM';
  const sourceLabel =
    identitySource === 'GOOD_TENANTS'
      ? 'Good Tenants Partner'
      : identitySource === 'ALLIANCE_DIRECT'
        ? 'Web Agent'
        : 'Upward PM';

  const isCustomEmployee = Boolean(actor?.isEmployee && actor?.accessLevel === 'CUSTOM');
  const displayName =
    (actor?.isEmployee && actor?.employeeName) ||
    profile?.companyName ||
    profile?.displayName ||
    'Property Manager';
  const accountEmail = (actor?.isEmployee && actor?.employeeEmail) || profile?.email || null;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'UA';

  const handleLogout = async () => {
    setOpenMenu(null);
    await logout();
    router.push('/');
  };

  const avatarRingClass =
    profile?.subAgentStatus === 'PENDING'
      ? 'alliance-shell__avatar-ring--pending'
      : identitySource === 'GOOD_TENANTS'
        ? 'alliance-shell__avatar-ring--gt'
        : identitySource === 'UPWARD_PM' && profile?.subscriptionTier === 'TIER_3'
          ? 'alliance-shell__avatar-ring--enterprise'
          : identitySource === 'UPWARD_PM' && profile?.subscriptionTier === 'TIER_2'
            ? 'alliance-shell__avatar-ring--pro'
            : profile?.verificationStatus === 'VERIFIED'
              ? 'alliance-shell__avatar-ring--verified'
              : 'alliance-shell__avatar-ring--default';

  const isSubAgent = Boolean(profile?.parentProfileId);

  const tierLabel = (() => {
    const productLabel =
      identitySource === 'GOOD_TENANTS'
        ? 'Good Tenants Partner'
        : identitySource === 'UPWARD_PM'
          ? profile?.subscriptionTier === 'TIER_3'
            ? 'Upward PM • Enterprise'
            : profile?.subscriptionTier === 'TIER_2'
              ? 'Upward PM • Pro'
              : 'Upward PM'
          : 'Web Agent';

    if (actor?.isEmployee) {
      return actor.accessLevel === 'ALL' ? 'Team Admin · Upward PM' : 'Team Member · Upward PM';
    }
    if (isSubAgent) {
      return `Sub-Agent • ${identitySource === 'UPWARD_PM' ? 'Upward PM' : 'Alliance'}`;
    }
    return productLabel;
  })();

  const renderNavItem = ({ href, label, icon: Icon }: (typeof MARKETPLACE_NAV)[number]) => {
    const active =
      href === '/listings'
        ? pathname === '/listings' ||
          (pathname.startsWith('/listings/') &&
            !pathname.startsWith('/listings/new') &&
            !pathname.startsWith('/listings/bulk'))
        : pathname === href || pathname.startsWith(`${href}/`);
    const locked = effectiveMode === 'FULL' && isGatedPath(href);
    return (
      <Link
        key={href}
        href={href}
        className={`alliance-shell__nav-link ${active ? 'alliance-shell__nav-link--active' : ''} ${
          locked ? 'alliance-shell__nav-link--locked' : ''
        }`}
        style={{ position: 'relative' }}
        onClick={() => setMobileOpen(false)}
      >
        <Icon size={21} strokeWidth={active ? 2 : 1.7} />
        {!isCollapsed && (
          <>
            <span style={{ flex: 1 }}>{label}</span>
            {locked && <Lock size={13} color="var(--text-muted)" aria-label="Verification required" />}
          </>
        )}
        {isCollapsed && <span className="alliance-shell__tooltip">{label}</span>}
      </Link>
    );
  };

  return (
    <div className="alliance-shell">
      {mobileOpen && (
        <div className="alliance-shell__backdrop" onClick={() => setMobileOpen(false)} />
      )}

      {/* Minimal Google Play Console–inspired Sidebar */}
      <aside
        className={`alliance-shell__sidebar ${isCollapsed ? 'alliance-shell__sidebar--collapsed' : ''} ${
          mobileOpen ? 'alliance-shell__sidebar--open' : ''
        }`}
      >
        <div className="alliance-shell__sidebar-header">
          <Link
            href="/discover"
            className="alliance-shell__brand"
            onClick={() => setMobileOpen(false)}
          >
            {identitySource === 'GOOD_TENANTS' ? (
              <>
                <GoodTenantsLogo size={25} />
                {!isCollapsed && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        width: 1,
                        height: 15,
                        background: 'var(--border-strong, rgba(20,20,19,0.16))',
                        flexShrink: 0,
                      }}
                    />
                    <span className="alliance-shell__brand-title">Alliance</span>
                  </span>
                )}
              </>
            ) : (
              <>
                <UpwardLogo size={26} color="var(--forest)" />
                {!isCollapsed && (
                  <span className="alliance-shell__brand-title">Upward Alliance</span>
                )}
              </>
            )}
          </Link>

          <button
            type="button"
            className="alliance-shell__collapse-btn"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            <PanelLeft size={20} strokeWidth={1.75} />
            <span
              className={`alliance-shell__tooltip ${
                isCollapsed ? '' : 'alliance-shell__tooltip--bottom'
              }`}
            >
              {isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            </span>
          </button>

          <button
            type="button"
            className="alliance-shell__mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="alliance-shell__nav">
          {effectiveMode === 'LITE' ? (
            <>
              <div className="alliance-shell__nav-group">
                {LITE_NAV.map(renderNavItem)}
              </div>
              {!isCollapsed && (
                <div
                  style={{
                    margin: '16px 8px 4px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {!canPublishListings && <Lock size={13} color="var(--clay)" />}
                    <span>{canPublishListings ? 'Need publishing tools?' : 'Unlock Full Workspace'}</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {canPublishListings
                      ? 'Switch to Full mode to publish units, edit contracts, and manage teams.'
                      : 'Compare Lite vs Full or verify your account to publish listings and contracts.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openPackageModal();
                    }}
                    className="btn btn--primary"
                    style={{
                      height: '32px',
                      fontSize: '12px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>{canPublishListings ? 'Switch to Full' : 'Compare & Upgrade'}</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="alliance-shell__nav-group">
                {MARKETPLACE_NAV.map(renderNavItem)}
              </div>
              <div className="alliance-shell__nav-divider" />
              <div className="alliance-shell__nav-group">
                {BROKERAGE_NAV.filter((item) => !(isCustomEmployee && item.href === '/team')).map(
                  renderNavItem,
                )}
              </div>
            </>
          )}
        </nav>
      </aside>

      <div className="alliance-shell__main">
        {/* Persistent, Calm Top Header with Play Console–style Workspace & Account Popovers */}
        <header className="alliance-shell__header">
          <div className="alliance-shell__header-left">
            <button
              type="button"
              className="alliance-shell__mobile-toggle"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            {identitySource === 'GOOD_TENANTS' && (
              <a
                href={
                  returnUrl ||
                  process.env.NEXT_PUBLIC_GT_DASHBOARD_URL ||
                  'https://dashboard.goodtenants.io'
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  height: 32,
                  padding: '0 11px',
                  borderRadius: 999,
                  border: '1px solid rgba(4, 29, 118, 0.14)',
                  background: 'rgba(4, 29, 118, 0.04)',
                  color: '#041D76',
                  fontSize: 12,
                  fontWeight: 600,
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                }}
                title="Return to your Good Tenants dashboard"
              >
                <GoodTenantsLogo size={14} />
                <span>Good Tenants</span>
                <ArrowUpRight size={13} />
              </a>
            )}
          </div>

          <div className="alliance-shell__header-right" ref={headerMenusRef}>
            {effectiveMode === 'FULL' &&
            pathname !== '/listings' &&
            pathname !== '/listings/new' &&
            pathname !== '/listings/bulk' ? (
              <Link href="/listings/new" className="alliance-shell__quick-cta">
                <Plus size={15} />
                <span>New Listing</span>
              </Link>
            ) : effectiveMode !== 'FULL' && !canPublishListings ? (
              <Link
                href="/upgrade"
                className="btn btn--secondary"
                style={{
                  height: '34px',
                  padding: '0 12px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  color: 'var(--forest)',
                }}
              >
                <Building2 size={14} />
                <span>Publish Listings</span>
              </Link>
            ) : null}

            <NotificationsMenu
              notifications={notifData?.notifications ?? []}
              unreadCount={notifData?.unreadCount ?? 0}
              onMarkRead={(uuid) => markNotifRead.mutate(uuid)}
              onMarkAllRead={() => markAllNotifsRead.mutate()}
              onNavigate={(url) => router.push(url)}
              viewAllHref="/notifications"
            />

            {/* Workspace / Platform Switcher Pill ([Building2 ⋮]) */}
            <div className="alliance-shell__menu-wrap">
              <button
                type="button"
                className={`alliance-shell__workspace-pill ${openMenu === 'workspace' ? 'alliance-shell__workspace-pill--open' : ''}`}
                style={{ position: 'relative' }}
                onClick={() => setOpenMenu((prev) => (prev === 'workspace' ? null : 'workspace'))}
                aria-label="Workspace & platform options"
              >
                <Building2 size={16} />
                <MoreVertical size={15} />
                {openMenu !== 'workspace' && (
                  <span className="alliance-shell__tooltip alliance-shell__tooltip--bottom">
                    Workspace &amp; Platform
                  </span>
                )}
              </button>

              {openMenu === 'workspace' && (
                <div className="alliance-shell__popover">
                  <div className="alliance-shell__popover-head">
                    <span
                      className="alliance-shell__popover-title"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <span>{displayName}</span>
                      {(profile?.verificationStatus === 'VERIFIED' ||
                        ((identitySource === 'UPWARD_PM' || identitySource === 'GOOD_TENANTS') &&
                          profile?.isEnabled) ||
                        (profile?.parentProfileId && profile?.subAgentStatus === 'APPROVED')) && (
                        <ShieldCheck size={14} color="var(--forest)" aria-label="Verified" />
                      )}
                    </span>
                    <span className="alliance-shell__popover-sub">
                      {sourceLabel} · {effectiveMode === 'LITE' ? 'Lite (Refer & Earn)' : 'Full Package'}
                    </span>
                  </div>

                  <div className="alliance-shell__popover-group">
                    <button
                      type="button"
                      className="alliance-shell__popover-item"
                      onClick={() => {
                        setOpenMenu(null);
                        openPackageModal();
                      }}
                    >
                      <ArrowLeftRight size={16} />
                      <span>Switch Package ({effectiveMode === 'LITE' ? 'Lite' : 'Full'})</span>
                    </button>

                    <Link
                      href="/settings"
                      className="alliance-shell__popover-item"
                      onClick={() => setOpenMenu(null)}
                    >
                      <UserCog size={16} />
                      <span>Manage Alliance profile</span>
                    </Link>

                    {!profile?.parentProfileId &&
                      profile?.verificationStatus !== 'VERIFIED' &&
                      !((identitySource === 'UPWARD_PM' || identitySource === 'GOOD_TENANTS') &&
                        profile?.isEnabled) && (
                        <Link
                          href="/verify"
                          className="alliance-shell__popover-item"
                          onClick={() => setOpenMenu(null)}
                        >
                          <ShieldCheck size={16} />
                          <span>
                            {profile?.verificationStatus === 'PENDING_VERIFICATION'
                              ? 'Verification (Under Review)'
                              : 'Verify Account'}
                          </span>
                        </Link>
                      )}

                    {identitySource === 'ALLIANCE_DIRECT' ? (
                      <Link
                        href="/upgrade"
                        className="alliance-shell__popover-item"
                        onClick={() => setOpenMenu(null)}
                      >
                        <ArrowUpRight size={16} color="var(--forest)" />
                        <span>Upgrade to Upward PM</span>
                      </Link>
                    ) : (
                      (returnUrl || identitySource === 'GOOD_TENANTS') && (
                        <a
                          href={
                            returnUrl ||
                            process.env.NEXT_PUBLIC_GT_DASHBOARD_URL ||
                            'https://dashboard.goodtenants.io'
                          }
                          className="alliance-shell__popover-item"
                          onClick={() => setOpenMenu(null)}
                        >
                          {identitySource === 'GOOD_TENANTS' ? (
                            <GoodTenantsLogo size={15} />
                          ) : (
                            <ArrowLeftRight size={16} />
                          )}
                          <span>{hostLabel}</span>
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User / Company Avatar Button with Tier / Partner Ring */}
            <div className="alliance-shell__menu-wrap">
              <button
                type="button"
                className={`alliance-shell__avatar-ring ${avatarRingClass} ${openMenu === 'account' ? 'alliance-shell__avatar-ring--open' : ''}`}
                style={{ position: 'relative' }}
                onClick={() => setOpenMenu((prev) => (prev === 'account' ? null : 'account'))}
                aria-label="Account menu"
              >
                <span className="alliance-shell__avatar-inner">
                  {profile?.avatarUrl && !avatarImgFailed ? (
                    <img
                      src={profile.avatarUrl}
                      alt={displayName}
                      className="alliance-shell__avatar-img"
                      onError={() => setAvatarImgFailed(true)}
                    />
                  ) : identitySource === 'UPWARD_PM' ? (
                    <UpwardLogo size={21} color="var(--forest)" />
                  ) : identitySource === 'GOOD_TENANTS' ? (
                    <GoodTenantsLogo size={19} />
                  ) : (
                    <span style={{ color: 'var(--forest)', fontWeight: 700, fontSize: 12.5 }}>{initials}</span>
                  )}
                </span>
                {openMenu !== 'account' && (
                  <span className="alliance-shell__tooltip alliance-shell__tooltip--bottom-end">
                    {displayName} ({tierLabel})
                  </span>
                )}
              </button>

              {openMenu === 'account' && (
                <div className="alliance-shell__popover alliance-shell__popover--account">
                  <div className="alliance-shell__popover-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="alliance-shell__popover-title">{displayName}</span>
                      {profile?.verificationStatus === 'VERIFIED' && (
                        <BadgeCheck size={15} color="var(--forest)" />
                      )}
                    </div>
                    {accountEmail && (
                      <span className="alliance-shell__popover-sub">{accountEmail}</span>
                    )}
                    <span
                      className={`alliance-shell__popover-pill ${
                        identitySource === 'GOOD_TENANTS' ? 'alliance-shell__popover-pill--gt' : ''
                      }`}
                    >
                      {tierLabel}
                    </span>
                  </div>

                  <div className="alliance-shell__popover-group">
                    <Link
                      href="/settings"
                      className="alliance-shell__popover-item"
                      onClick={() => setOpenMenu(null)}
                    >
                      <UserCog size={16} />
                      <span>Alliance Profile</span>
                    </Link>
                    <button
                      type="button"
                      className="alliance-shell__popover-item alliance-shell__popover-item--danger"
                      onClick={handleLogout}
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

        <main className="alliance-shell__content">
          {activeGateConfig ? (
            <AllianceFeatureGate
              title={activeGateConfig.title}
              description={activeGateConfig.description}
            />
          ) : (
            children
          )}
        </main>
      </div>
      <CompleteProfileGateModal />
      <WorkspacePackageModal />
      <NotificationPopup
        popups={notifPopups}
        defaultUrl="/referrals"
        onMarkRead={(uuid) => markNotifRead.mutate(uuid, { onSettled: () => refetchPopups() })}
        onMarkAllRead={() => markAllNotifsRead.mutate(undefined, { onSettled: () => refetchPopups() })}
        onNavigate={(url) => router.push(url)}
      />
    </div>
  );
}
