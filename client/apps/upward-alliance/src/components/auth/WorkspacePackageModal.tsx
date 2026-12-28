'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, X, Lock, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react';
import { useToast } from '@upward/ui';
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
  } = useAllianceAuth();

  const [pendingMode, setPendingMode] = useState<'LITE' | 'FULL' | null>(null);

  // Wait until CompleteProfileGateModal is finished for brand-new ALLIANCE_DIRECT users
  const needsProfileCompletion =
    identitySource === 'ALLIANCE_DIRECT' &&
    (!profile?.displayName?.trim() || !profile?.phone?.trim());

  const isMandatoryFirstChoice = isAuthenticated && !isLoading && !hasSelectedWorkspaceMode && !needsProfileCompletion;
  const shouldShow = isAuthenticated && !isLoading && !needsProfileCompletion && (isMandatoryFirstChoice || isPackageModalOpen);

  if (!shouldShow) {
    return null;
  }

  const handleSelect = async (mode: 'LITE' | 'FULL') => {
    setPendingMode(mode);
    try {
      await selectWorkspaceMode(mode);
      toast.success(
        mode === 'LITE'
          ? 'Lite workspace selected. Ready to refer and earn.'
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

  const canDismiss = !isMandatoryFirstChoice && pendingMode === null;

  return (
    <div
      className="alliance-pkg-modal__overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alliance-pkg-modal-title"
      onClick={canDismiss ? closePackageModal : undefined}
    >
      <div className="alliance-pkg-modal" onClick={(e) => e.stopPropagation()}>
        {canDismiss && (
          <button
            type="button"
            className="alliance-pkg-modal__close"
            onClick={closePackageModal}
            aria-label="Close package selector"
          >
            <X size={20} />
          </button>
        )}

        <div className="alliance-pkg-modal__header">
          <span className="alliance-pkg-modal__badge">UPWARD ALLIANCE WORKSPACE</span>
          <h2 id="alliance-pkg-modal-title">Choose Your Workspace</h2>
          <p>
            Select the experience that matches how you work today. You can compare options and switch anytime.
          </p>
        </div>

        <div className="alliance-pkg-modal__grid">
          {/* Lite Package */}
          <div
            className={`alliance-pkg-card ${
              hasSelectedWorkspaceMode && workspaceMode === 'LITE' ? 'alliance-pkg-card--active' : ''
            }`}
          >
            <div className="alliance-pkg-card__top">
              <h3>Lite Package</h3>
              <span className="alliance-pkg-card__badge alliance-pkg-card__badge--neutral">
                {hasSelectedWorkspaceMode && workspaceMode === 'LITE' ? 'Current View' : 'Instant Access'}
              </span>
            </div>
            <div className="alliance-pkg-card__price">
              Free <span>Refer &amp; Earn</span>
            </div>
            <p className="alliance-pkg-card__desc">
              A focused, distraction-free workspace for referring clients and tracking commissions.
            </p>
            <ul className="alliance-pkg-card__list">
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Browse Discover partner listings</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>1-click referral link copy and WhatsApp share</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>My Referrals and simplified 4-stage lead tracking</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Automatic commission ledger and payout bank settings</span>
              </li>
              <li className="alliance-pkg-card__item--locked">
                <X size={14} className="alliance-pkg-card__cross" />
                <span>Publish single and multi-unit listings</span>
              </li>
              <li className="alliance-pkg-card__item--locked">
                <X size={14} className="alliance-pkg-card__cross" />
                <span>Dynamic A4 Contract Studio</span>
              </li>
              <li className="alliance-pkg-card__item--locked">
                <X size={14} className="alliance-pkg-card__cross" />
                <span>Team, sub-agents and settlement accounts</span>
              </li>
            </ul>
            <button
              type="button"
              className="alliance-pkg-card__btn"
              disabled={pendingMode !== null || (hasSelectedWorkspaceMode && workspaceMode === 'LITE' && !isMandatoryFirstChoice)}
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
              hasSelectedWorkspaceMode && workspaceMode === 'FULL' ? 'alliance-pkg-card--active' : ''
            }`}
          >
            <div className="alliance-pkg-card__top">
              <h3>Full Package</h3>
              {canPublishListings ? (
                <span className="alliance-pkg-card__badge alliance-pkg-card__badge--forest">
                  <ShieldCheck size={11} />
                  <span>{hasSelectedWorkspaceMode && workspaceMode === 'FULL' ? 'Active' : 'Full Access'}</span>
                </span>
              ) : (
                <span className="alliance-pkg-card__badge alliance-pkg-card__badge--clay">
                  <Lock size={11} />
                  <span>Verification Required</span>
                </span>
              )}
            </div>
            <div className="alliance-pkg-card__price">
              {canPublishListings ? 'Unlocked' : 'Verify to Publish'} <span>Publish &amp; Manage</span>
            </div>
            <p className="alliance-pkg-card__desc">
              Complete brokerage and listing workspace for verified agents, principals, and partner PMs.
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
                <span>2-column composer with shared photo library</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Upfront Total Package fees and Stage-1 contracts</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Dynamic A4 Contract Studio with Word import</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Shared link collections and tracking</span>
              </li>
              <li>
                <Check size={14} className="alliance-pkg-card__check" />
                <span>Team, sub-agents and direct settlement accounts</span>
              </li>
            </ul>

            <div className="alliance-pkg-card__actions">
              <button
                type="button"
                className="alliance-pkg-card__btn alliance-pkg-card__btn--primary"
                disabled={pendingMode !== null || (hasSelectedWorkspaceMode && workspaceMode === 'FULL' && !isMandatoryFirstChoice)}
                onClick={() => handleSelect('FULL')}
              >
                {pendingMode === 'FULL' ? (
                  <>
                    <Loader2 size={15} className="alliance-settings__spin" />
                    <span>Activating...</span>
                  </>
                ) : hasSelectedWorkspaceMode && workspaceMode === 'FULL' && !isMandatoryFirstChoice ? (
                  'Current Workspace'
                ) : canPublishListings ? (
                  'Continue with Full Workspace'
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
      </div>
    </div>
  );
}
