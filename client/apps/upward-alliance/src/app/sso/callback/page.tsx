'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { UpwardLogo } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth, AllianceIdentitySource } from '@/features/auth/AllianceAuthContext';

function SsoCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: authLoading, refreshAuth, setReturnUrl } = useAllianceAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get('token');
    const provider = searchParams.get('provider') as AllianceIdentitySource | null;
    const returnUrl = searchParams.get('returnUrl') || undefined;
    const nextPath = searchParams.get('next');
    const safeNext = nextPath && nextPath.startsWith('/') ? nextPath : '/discover';

    // If navigated directly to /sso/callback without params (e.g., new tab or Back button),
    // redirect straight into Alliance when an active session already exists.
    if (!token || (provider !== 'UPWARD_PM' && provider !== 'GOOD_TENANTS')) {
      if (authLoading) return;
      if (isAuthenticated) {
        router.replace(safeNext);
        return;
      }
      setError('Missing or invalid SSO launch parameters. Please relaunch from your dashboard.');
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await request<{
          data: {
            returnUrl: string | null;
          };
        }>('/alliance/auth/sso-exchange', {
          method: 'POST',
          body: JSON.stringify({ token, provider, returnUrl }),
        });

        if (cancelled) return;
        queryClient.clear();
        if (res.data?.returnUrl) {
          setReturnUrl(res.data.returnUrl);
        }
        await refreshAuth();

        router.replace(safeNext);
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to verify SSO session. Please try launching again.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, router, isAuthenticated, authLoading, refreshAuth, setReturnUrl]);

  if (error) {
    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <div className="alliance-shell__brand alliance-shell__brand--centered">
            <UpwardLogo size={30} color="var(--forest)" />
            <span className="alliance-shell__badge">Alliance</span>
          </div>
          <h1>SSO Sign-In Failed</h1>
          <p>{error}</p>
          <div className="alliance-shell__unauth-actions">
            <a
              href={process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002'}
              className="btn btn--primary"
            >
              Return to Upward PM
            </a>
            <a
              href={process.env.NEXT_PUBLIC_GT_DASHBOARD_URL || 'https://dashboard.goodtenants.io'}
              className="btn btn--secondary"
            >
              Return to Good Tenants
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="alliance-shell__loading">
      <div className="alliance-shell__spinner" />
      <p>Signing you into Upward Alliance...</p>
    </div>
  );
}

export default function SsoCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="alliance-shell__loading">
          <div className="alliance-shell__spinner" />
          <p>Signing you into Upward Alliance...</p>
        </div>
      }
    >
      <SsoCallbackInner />
    </Suspense>
  );
}
