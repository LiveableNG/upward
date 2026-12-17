'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, Building2, UserPlus } from 'lucide-react';
import { UpwardLogo, useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

interface PrincipalInviteInfo {
  uuid: string;
  displayName: string;
  companyName?: string | null;
  pmTitle?: string | null;
  bio?: string | null;
  principalSlug: string;
  activeListingsCount: number;
}

export default function JoinPrincipalInvitePage() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const slug = params?.slug as string;
  const { isAuthenticated, isLoading: authLoading } = useAllianceAuth();

  const [principal, setPrincipal] = useState<PrincipalInviteInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const res = await request<{ data: PrincipalInviteInfo }>(
          `/public/alliance/principals/${encodeURIComponent(slug)}`,
        );
        if (active) setPrincipal(res.data);
      } catch (err: any) {
        if (active) setError(err?.message || 'Principal invite link not found');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleJoin = async () => {
    setIsRequesting(true);
    try {
      await request('/pm/alliance/team/join', {
        method: 'POST',
        body: JSON.stringify({ principalSlug: slug }),
      });
      toast.success('Request sent! You will be verified once approved by your Principal.');
      router.push('/team');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to submit request');
    } finally {
      setIsRequesting(false);
    }
  };

  if (isLoading || authLoading) {
    return (
      <div className="alliance-shell__loading">
        <div className="alliance-shell__spinner" />
        <p>Loading Principal invite...</p>
      </div>
    );
  }

  if (error || !principal) {
    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <h1>Invite Not Found</h1>
          <p>{error || 'This Principal invite link is invalid or no longer active.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="alliance-shell__unauth">
      <div className="alliance-shell__unauth-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            marginBottom: 18,
          }}
        >
          <UpwardLogo size={30} color="var(--forest)" />
          <span className="alliance-shell__badge">Alliance</span>
          <ShieldCheck size={22} color="var(--forest)" strokeWidth={2} />
        </div>

        <h1>Join {principal.companyName || principal.displayName}</h1>
        <p>
          Register as a sub-agent under <strong>{principal.displayName}</strong>. Once approved,
          you are automatically verified under their supervision and gain instant access to their{' '}
          <strong>{principal.activeListingsCount}</strong> active listing
          {principal.activeListingsCount === 1 ? '' : 's'}.
        </p>

        {principal.bio && (
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: 'var(--bg)',
              fontSize: 13,
              color: 'var(--text-muted)',
              marginBottom: 20,
            }}
          >
            {principal.bio}
          </div>
        )}

        <div className="alliance-shell__unauth-actions">
          {isAuthenticated ? (
            <button
              type="button"
              className="btn btn--primary"
              disabled={isRequesting}
              onClick={handleJoin}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <UserPlus size={16} />
              <span>{isRequesting ? 'Submitting...' : 'Request to Join as Sub-Agent'}</span>
            </button>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/join/${slug}`)}`}
              className="btn btn--primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <Building2 size={16} />
              <span>Sign In with Email Code to Join</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
