'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck, ArrowLeftRight } from 'lucide-react';
import { useToast } from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

interface AllianceFeatureGateProps {
  title: string;
  description: string;
}

export function AllianceFeatureGate({ title, description }: AllianceFeatureGateProps) {
  const toast = useToast();
  const { openPackageModal, selectWorkspaceMode, profile } = useAllianceAuth();

  const isPending = profile?.verificationStatus === 'PENDING_VERIFICATION';

  const handleSwitchToLite = async () => {
    try {
      await selectWorkspaceMode('LITE');
      toast.success('Switched to Lite workspace');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to switch workspace right now');
    }
  };

  return (
    <div className="alliance-page">
      <div className="alliance-feature-gate">
        <div className="alliance-feature-gate__overlay" />
        <div className="alliance-feature-gate__content">
          <div className="alliance-feature-gate__icon-wrap">
            <Lock size={22} />
          </div>
          <span className="alliance-feature-gate__badge">
            {isPending ? 'VERIFICATION UNDER REVIEW' : 'FULL ACCESS REQUIRED'}
          </span>
          <h1 className="alliance-feature-gate__title">{title}</h1>
          <p className="alliance-feature-gate__text">{description}</p>

          <div className="alliance-feature-gate__actions">
            <Link href="/verify" className="alliance-feature-gate__btn">
              <ShieldCheck size={16} />
              <span>{isPending ? 'View Verification Status' : 'Verify Account to Unlock'}</span>
            </Link>
            <button
              type="button"
              className="alliance-feature-gate__btn alliance-feature-gate__btn--secondary"
              onClick={openPackageModal}
            >
              <ArrowLeftRight size={15} />
              <span>Compare Packages</span>
            </button>
          </div>

          <button
            type="button"
            className="alliance-feature-gate__lite-link"
            onClick={handleSwitchToLite}
          >
            Switch to Lite Mode (Refer &amp; Earn)
          </button>
        </div>
      </div>
    </div>
  );
}
