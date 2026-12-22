'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, ArrowRight } from 'lucide-react';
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
        <h1>Sign in to Upward Alliance</h1>
        <p>
          Access the closed multi-listing and referral network directly with your email, or launch
          from your Upward PM or Good Tenants dashboard.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Link
            href="/login"
            className="btn btn--primary"
            style={{ width: '100%', textDecoration: 'none' }}
          >
            <Mail size={16} />
            <span>Sign in with Email Code</span>
            <ArrowRight size={15} />
          </Link>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              color: 'var(--text-muted)',
              margin: '4px 0',
            }}
          >
            <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span>Or launch from a partner dashboard</span>
            <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>

          <div className="alliance-shell__unauth-actions">
            <a href={upwardPmUrl} className="btn btn--secondary" style={{ flex: 1, textDecoration: 'none' }}>
              Upward PM
            </a>
            <a href={gtUrl} className="btn btn--secondary" style={{ flex: 1, textDecoration: 'none' }}>
              Good Tenants
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
