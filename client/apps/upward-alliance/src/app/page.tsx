'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { UpwardLogo } from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

export default function HomePage() {
  const router = useRouter();
  const { isLoading, isAuthenticated } = useAllianceAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/discover');
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || isAuthenticated) {
    return (
      <div className="alliance-shell__loading">
        <div className="alliance-shell__spinner" />
        <p>Opening Upward Alliance...</p>
      </div>
    );
  }

  const upwardPmUrl = process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002';
  const gtUrl = process.env.NEXT_PUBLIC_GT_DASHBOARD_URL || 'https://dashboard.goodtenants.io';

  return (
    <div className="alliance-shell__unauth">
      <div className="alliance-shell__unauth-card">
        <div className="alliance-shell__brand alliance-shell__brand--centered">
          <UpwardLogo size={30} color="var(--forest)" />
          <span className="alliance-shell__badge">Alliance</span>
        </div>
        <h1>Upward Alliance Network</h1>
        <p>
          Access the shared multi-listing and referral marketplace directly from your Upward PM or
          Good Tenants dashboard.
        </p>
        <div className="alliance-shell__unauth-actions">
          <a href={upwardPmUrl} className="btn btn--primary">
            Sign in via Upward PM
          </a>
          <a href={gtUrl} className="btn btn--secondary">
            Sign in via Good Tenants
          </a>
        </div>
      </div>
    </div>
  );
}
