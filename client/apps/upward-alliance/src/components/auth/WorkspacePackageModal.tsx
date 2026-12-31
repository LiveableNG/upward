'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  X,
  Lock,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

export function WorkspacePackageModal() {
  const router = useRouter();
  const toast = useToast();
  const {
    profile,
    identitySource,
    isAuthenticated,
    isLoading,
    canPublishListings,
    workspaceMode,
    hasSelectedWorkspaceMode,
    isPackageModalOpen,
    closePackageModal,
    selectWorkspaceMode,
    refreshAuth,
  } = useAllianceAuth();

  const isGoodTenants =
    identitySource === 'GOOD_TENANTS' || profile?.source === 'GOOD_TENANTS';

  const [pendingMode, setPendingMode] = useState<'LITE' | 'FULL' | null>(null);
  const [step, setStep] = useState<'plans' | 'password'>('plans');
  const [businessName, setBusinessName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);

  // Wait until CompleteProfileGateModal is finished for brand-new ALLIANCE_DIRECT users
  const needsProfileCompletion =
    identitySource === 'ALLIANCE_DIRECT' &&
    (!profile?.displayName?.trim() || !profile?.phone?.trim());

  const isMandatoryFirstChoice =
    isAuthenticated && !isLoading && !hasSelectedWorkspaceMode && !needsProfileCompletion;
  const shouldShow =
    isAuthenticated &&
    !isLoading &&
    !needsProfileCompletion &&
    (isMandatoryFirstChoice || isPackageModalOpen);

  if (!shouldShow) {
    return null;
  }

  const handleClose = () => {
    setStep('plans');
    setFormError(null);
    closePackageModal();
  };

  const handleSelect = async (mode: 'LITE' | 'FULL') => {
    // Option B: verified Alliance-direct agents/sub-agents without an Upward PM password
    // set their password before activating Full workspace + Upward PM access.
    if (
      mode === 'FULL' &&
      canPublishListings &&
      identitySource === 'ALLIANCE_DIRECT' &&
      profile?.needsUpwardPmPassword
    ) {
      setBusinessName(profile?.companyName || '');
      setPassword('');
      setConfirmPassword('');
      setFormError(null);
      setStep('password');
      return;
    }

    setPendingMode(mode);
    try {
      await selectWorkspaceMode(mode);
      toast.success(
        mode === 'LITE'
          ? 'Lite workspace selected.'
          : canPublishListings
            ? 'Full workspace activated.'
            : 'Full workspace preview enabled. Verify your account to unlock publishing.',
      );
      if (mode === 'LITE') {
        router.push('/discover');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Could not save your workspace selection. Please try again.');
    } finally {
      setPendingMode(null);
    }
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsUpgrading(true);
    try {
      await request('/alliance/auth/upgrade-to-pm', {
        method: 'POST',
        body: JSON.stringify({
          password,
          businessName: businessName.trim() || undefined,
        }),
      });
      await refreshAuth();
      toast.success('Full workspace and Upward PM access activated.');
      setStep('plans');
      closePackageModal();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to activate Full workspace right now.');
    } finally {
      setIsUpgrading(false);
    }
  };

  const canDismiss = !isMandatoryFirstChoice && pendingMode === null && !isUpgrading;
  const isSubAgent = Boolean(profile?.parentProfileId);

  return (
    <div
      className="modal-overlay alliance-pkg-modal__overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alliance-pkg-modal-title"
      onClick={canDismiss ? handleClose : undefined}
    >
      <div
        className="alliance-pkg-modal"
        style={step === 'password' ? { maxWidth: 480 } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {canDismiss && (
          <button
            type="button"
            className="alliance-pkg-modal__close"
            onClick={handleClose}
            aria-label="Close package selector"
          >
            <X size={20} />
          </button>
        )}

        {step === 'password' ? (
          <form onSubmit={handleUpgradeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <button
                type="button"
                onClick={() => setStep('plans')}
                disabled={isUpgrading}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--text-muted)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  marginBottom: 10,
                }}
              >
                <ArrowLeft size={14} />
                <span>Back to packages</span>
              </button>
              <h2
                id="alliance-pkg-modal-title"
                style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}
              >
                Set your Upward PM password
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                This unlocks publishing and tenant management in Upward PM using{' '}
                <strong>{profile?.email}</strong>.
                {isSubAgent ? ' Your agency team access stays active.' : ''}
              </p>
            </div>

            {formError && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  background: '#fef2f2',
                  color: '#b91c1c',
                  fontSize: 12.5,
                }}
              >
                {formError}
              </div>
            )}

            <div className="ds-field">
              <label className="ds-label">
                Agency / Business Name{' '}
                <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Prime Estates Ltd"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                disabled={isUpgrading}
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: 40 }}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isUpgrading}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    padding: 2,
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="ds-field">
              <label className="ds-label">Confirm Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: 40 }}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isUpgrading}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    padding: 2,
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                  }}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="alliance-pkg-card__btn alliance-pkg-card__btn--primary"
              disabled={isUpgrading}
              style={{ marginTop: 4 }}
            >
              {isUpgrading ? (
                <>
                  <Loader2 size={15} className="alliance-settings__spin" />
                  <span>Activating...</span>
                </>
              ) : (
                <>
                  <span>Activate Full Workspace</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>
        ) : (
          <>
            <div className="alliance-pkg-modal__header">
              <span className="alliance-pkg-modal__badge">UPWARD ALLIANCE</span>
              <h2 id="alliance-pkg-modal-title">Choose Your Workspace</h2>
              <p>Switch anytime between referring listings and managing your own portfolio.</p>
            </div>

            <div className="alliance-pkg-modal__grid">
              {/* Lite Package */}
              <div
                className={`alliance-pkg-card ${
                  hasSelectedWorkspaceMode && workspaceMode === 'LITE'
                    ? 'alliance-pkg-card--active'
                    : ''
                }`}
              >
                <div className="alliance-pkg-card__top">
                  <h3>Lite Package</h3>
                  <span className="alliance-pkg-card__badge alliance-pkg-card__badge--neutral">
                    {hasSelectedWorkspaceMode && workspaceMode === 'LITE'
                      ? 'Current View'
                      : 'Free'}
                  </span>
                </div>
                <div className="alliance-pkg-card__price">
                  Free <span>Refer &amp; Earn</span>
                </div>
                <p className="alliance-pkg-card__desc">
                  Focused view for referring clients and tracking commissions.
                </p>
                <ul className="alliance-pkg-card__list">
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Browse Discover partner listings</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>1-click referral links and WhatsApp share</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Lead tracking and commission ledger</span>
                  </li>
                  <li className="alliance-pkg-card__item--locked">
                    <X size={14} className="alliance-pkg-card__cross" />
                    <span>Publish single and multi-unit listings</span>
                  </li>
                  <li className="alliance-pkg-card__item--locked">
                    <X size={14} className="alliance-pkg-card__cross" />
                    <span>Contract Studio and Total Package fees</span>
                  </li>
                  <li className="alliance-pkg-card__item--locked">
                    <X size={14} className="alliance-pkg-card__cross" />
                    <span>
                      {isGoodTenants
                        ? 'Team & sub-agent publishing controls'
                        : 'Tenant management in Upward PM'}
                    </span>
                  </li>
                </ul>
                <button
                  type="button"
                  className="alliance-pkg-card__btn"
                  disabled={
                    pendingMode !== null ||
                    (hasSelectedWorkspaceMode && workspaceMode === 'LITE' && !isMandatoryFirstChoice)
                  }
                  onClick={() => handleSelect('LITE')}
                >
                  {pendingMode === 'LITE' ? (
                    <>
                      <Loader2 size={15} className="alliance-settings__spin" />
                      <span>Switching...</span>
                    </>
                  ) : hasSelectedWorkspaceMode && workspaceMode === 'LITE' && !isMandatoryFirstChoice ? (
                    'Current Workspace'
                  ) : (
                    'Continue with Lite'
                  )}
                </button>
              </div>

              {/* Full Package */}
              <div
                className={`alliance-pkg-card alliance-pkg-card--featured ${
                  hasSelectedWorkspaceMode && workspaceMode === 'FULL'
                    ? 'alliance-pkg-card--active'
                    : ''
                }`}
              >
                <div className="alliance-pkg-card__top">
                  <h3>{isGoodTenants ? 'Full Workspace' : 'Full + Upward PM'}</h3>
                  {canPublishListings ? (
                    <span className="alliance-pkg-card__badge alliance-pkg-card__badge--forest">
                      <ShieldCheck size={11} />
                      <span>
                        {hasSelectedWorkspaceMode && workspaceMode === 'FULL'
                          ? 'Active'
                          : 'Unlocked'}
                      </span>
                    </span>
                  ) : (
                    <span className="alliance-pkg-card__badge alliance-pkg-card__badge--clay">
                      <Lock size={11} />
                      <span>Verification Required</span>
                    </span>
                  )}
                </div>
                <div className="alliance-pkg-card__price">
                  {canPublishListings ? 'Ready' : 'Verify first'} <span>Publish &amp; Manage</span>
                </div>
                <p className="alliance-pkg-card__desc">
                  {isGoodTenants
                    ? 'Publish your own units, attach contracts, and collaborate across the Alliance network.'
                    : 'Publish your own units, attach contracts, and manage tenants in Upward PM.'}
                </p>
                <ul className="alliance-pkg-card__list">
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Everything in Lite Package</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Publish single and multi-unit listings</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Shared photo library and Total Package fees</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Contract Studio with Word import</span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>
                      {isGoodTenants
                        ? 'Team & sub-agent commission management'
                        : 'Tenant onboarding and renewals in Upward PM'}
                    </span>
                  </li>
                  <li>
                    <Check size={14} className="alliance-pkg-card__check" />
                    <span>Direct settlement accounts</span>
                  </li>
                </ul>

                <div className="alliance-pkg-card__actions">
                  <button
                    type="button"
                    className="alliance-pkg-card__btn alliance-pkg-card__btn--primary"
                    disabled={
                      pendingMode !== null ||
                      (hasSelectedWorkspaceMode &&
                        workspaceMode === 'FULL' &&
                        !isMandatoryFirstChoice &&
                        !profile?.needsUpwardPmPassword)
                    }
                    onClick={() => handleSelect('FULL')}
                  >
                    {pendingMode === 'FULL' ? (
                      <>
                        <Loader2 size={15} className="alliance-settings__spin" />
                        <span>Activating...</span>
                      </>
                    ) : hasSelectedWorkspaceMode &&
                      workspaceMode === 'FULL' &&
                      !isMandatoryFirstChoice &&
                      !profile?.needsUpwardPmPassword ? (
                      'Current Workspace'
                    ) : canPublishListings ? (
                      profile?.needsUpwardPmPassword
                        ? 'Set Password & Activate Full'
                        : 'Continue with Full Workspace'
                    ) : (
                      'Explore Full Workspace'
                    )}
                  </button>

                  {!canPublishListings && (
                    <Link
                      href="/verify"
                      className="alliance-pkg-card__secondary-link"
                      onClick={async () => {
                        try {
                          await selectWorkspaceMode('FULL');
                        } catch {
                          // allow navigation even if preference save fails
                        }
                        closePackageModal();
                      }}
                    >
                      <span>Verify Account to Unlock Publishing</span>
                      <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
