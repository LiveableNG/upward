'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Building2,
  UserPlus,
  Clock,
} from 'lucide-react';
import { useToast } from '@upward/ui';
import { formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface TeamOverview {
  role: 'PRINCIPAL' | 'SUB_AGENT' | 'UNVERIFIED';
  principalSlug: string | null;
  inviteUrl: string | null;
  subAgentStatus: 'PENDING' | 'APPROVED' | 'REVOKED' | null;
  parentProfile: {
    uuid: string;
    displayName?: string | null;
    companyName?: string | null;
    pmTitle?: string | null;
    principalSlug?: string | null;
  } | null;
  subAgents: Array<{
    uuid: string;
    displayName?: string | null;
    email?: string | null;
    phone?: string | null;
    subAgentStatus: 'PENDING' | 'APPROVED' | 'REVOKED';
    verificationStatus: string;
    createdAt: string;
  }>;
  principalListings: Array<{
    uuid: string;
    title: string;
    price: number;
    currency: string;
    city?: string | null;
    state?: string | null;
    coBrokerCommissionRate?: number | null;
    media?: Array<{ publicUrl: string }>;
  }>;
  subAgentSharedListings: Array<{
    uuid: string;
    title: string;
    price: number;
    currency: string;
    status: string;
    city?: string | null;
    state?: string | null;
    media?: Array<{ publicUrl: string }>;
  }>;
}

export default function AllianceTeamPage() {
  const toast = useToast();
  const [overview, setOverview] = useState<TeamOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [joinSlug, setJoinSlug] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [reviewingUuid, setReviewingUuid] = useState<string | null>(null);

  const loadOverview = async () => {
    setIsLoading(true);
    try {
      const res = await request<{ data: TeamOverview }>('/pm/alliance/team');
      setOverview(res.data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load team overview');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleCopyInvite = async () => {
    if (!overview?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(overview.inviteUrl);
      setCopiedInvite(true);
      toast.success('Principal invite link copied!');
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error('Failed to copy invite link');
    }
  };

  const handleReviewSubAgent = async (uuid: string, decision: 'APPROVED' | 'REVOKED') => {
    setReviewingUuid(uuid);
    try {
      await request(`/pm/alliance/team/sub-agents/${uuid}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      toast.success(
        decision === 'APPROVED'
          ? 'Sub-agent approved and auto-verified under your supervision!'
          : 'Sub-agent access revoked',
      );
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update sub-agent');
    } finally {
      setReviewingUuid(null);
    }
  };

  const handleJoinPrincipal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinSlug.trim()) return;
    setIsJoining(true);
    try {
      await request('/pm/alliance/team/join', {
        method: 'POST',
        body: JSON.stringify({ principalSlug: joinSlug.trim() }),
      });
      toast.success('Supervision request sent to Principal Agent!');
      setJoinSlug('');
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to join Principal');
    } finally {
      setIsJoining(false);
    }
  };

  if (isLoading) {
    return (
      <div className="alliance-page">
        <div className="animate-pulse" style={{ height: 220, borderRadius: 12, background: 'var(--border)' }} />
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="alliance-page">
      <div className="page-header" style={{ marginBottom: 24 }}>
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Users size={22} />
          <span>Team & Sub-Agent Network</span>
        </h1>
        <p className="page-subtitle">
          1-level Principal supervision: Verified Principals can onboard sub-agents, auto-share their
          listings, and earn override commissions on sub-agent conversions.
        </p>
      </div>

      {/* PRINCIPAL VIEW */}
      {overview.role === 'PRINCIPAL' && (
        <>
          <div className="alliance-card" style={{ padding: 20, marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <UserPlus size={18} color="var(--forest)" />
              <strong style={{ fontSize: 15 }}>Your Sub-Agent Invite Link</strong>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
              Share this link with agents you supervise. Once you approve them, they are automatically
              verified under your credibility and immediately see your published listings.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                value={overview.inviteUrl || ''}
                className="form-input"
                style={{ flex: 1, minWidth: 260 }}
              />
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleCopyInvite}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {copiedInvite ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedInvite ? 'Copied' : 'Copy Invite Link'}</span>
              </button>
            </div>
          </div>

          <div className="alliance-card" style={{ padding: 20, marginBottom: 24 }}>
            <strong style={{ display: 'block', fontSize: 15, marginBottom: 14 }}>
              Registered Sub-Agents ({overview.subAgents.length})
            </strong>
            {overview.subAgents.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                No sub-agents have requested to join under you yet. Share your invite link above to
                get started.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {overview.subAgents.map((sa) => (
                  <div
                    key={sa.uuid}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: 14,
                      borderRadius: 10,
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{sa.displayName || sa.email || 'Sub-Agent'}</strong>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background:
                              sa.subAgentStatus === 'APPROVED'
                                ? '#ecfdf5'
                                : sa.subAgentStatus === 'PENDING'
                                  ? '#fffbeb'
                                  : '#fef2f2',
                            color:
                              sa.subAgentStatus === 'APPROVED'
                                ? '#065f46'
                                : sa.subAgentStatus === 'PENDING'
                                  ? '#b45309'
                                  : '#b91c1c',
                          }}
                        >
                          {sa.subAgentStatus}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {[sa.email, sa.phone].filter(Boolean).join(' • ')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      {sa.subAgentStatus !== 'APPROVED' && (
                        <button
                          type="button"
                          className="btn btn--primary"
                          disabled={reviewingUuid === sa.uuid}
                          onClick={() => handleReviewSubAgent(sa.uuid, 'APPROVED')}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        >
                          <CheckCircle2 size={14} />
                          <span>Approve</span>
                        </button>
                      )}
                      {sa.subAgentStatus !== 'REVOKED' && (
                        <button
                          type="button"
                          className="btn btn--secondary"
                          disabled={reviewingUuid === sa.uuid}
                          onClick={() => handleReviewSubAgent(sa.uuid, 'REVOKED')}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#dc2626' }}
                        >
                          <XCircle size={14} />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {overview.subAgentSharedListings.length > 0 && (
            <div className="alliance-card" style={{ padding: 20 }}>
              <strong style={{ display: 'block', fontSize: 15, marginBottom: 14 }}>
                Sub-Agent Units Shared With You ({overview.subAgentSharedListings.length})
              </strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                {overview.subAgentSharedListings.map((l) => (
                  <Link
                    key={l.uuid}
                    href={`/discover/${l.uuid}`}
                    style={{
                      textDecoration: 'none',
                      color: 'inherit',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      padding: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <strong style={{ fontSize: 14 }}>{l.title}</strong>
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--forest)' }}>
                      {formatAllianceCurrency(l.price, l.currency)}/yr
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {[l.city, l.state].filter(Boolean).join(', ') || l.status}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* SUB-AGENT VIEW */}
      {overview.role === 'SUB_AGENT' && (
        <>
          <div className="alliance-card" style={{ padding: 20, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 14 }}>
            {overview.subAgentStatus === 'APPROVED' ? (
              <ShieldCheck size={26} color="#16a34a" />
            ) : (
              <Clock size={26} color="#d97706" />
            )}
            <div>
              <strong style={{ display: 'block', fontSize: 15 }}>
                Supervising Principal:{' '}
                {overview.parentProfile?.companyName || overview.parentProfile?.displayName}
              </strong>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Status: <strong>{overview.subAgentStatus}</strong>
                {overview.subAgentStatus === 'APPROVED'
                  ? ' — You are verified under your Principal’s supervision and automatically see their listings below.'
                  : ' — Waiting for your Principal to approve your request.'}
              </span>
            </div>
          </div>

          {overview.subAgentStatus === 'APPROVED' && (
            <div className="alliance-card" style={{ padding: 20 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, marginBottom: 14 }}>
                <Building2 size={18} />
                <span>Principal’s Published Listings ({overview.principalListings.length})</span>
              </strong>
              {overview.principalListings.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                  Your Principal has no published listings yet.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                  {overview.principalListings.map((l) => (
                    <Link
                      key={l.uuid}
                      href={`/discover/${l.uuid}`}
                      style={{
                        textDecoration: 'none',
                        color: 'inherit',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <strong style={{ fontSize: 14 }}>{l.title}</strong>
                      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--forest)' }}>
                        {formatAllianceCurrency(l.price, l.currency)}/yr
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {[l.city, l.state].filter(Boolean).join(', ')}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* UNVERIFIED AGENT: JOIN UNDER A VERIFIED PRINCIPAL */}
      {overview.role === 'UNVERIFIED' && (
        <div className="alliance-card" style={{ padding: 24, maxWidth: 560 }}>
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 8 }}>
            Register Under a Verified Principal Agent
          </strong>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
            If you don’t have NIESV certification or a listed firm yet, enter a Verified Principal’s
            invite code to join under their supervision — or{' '}
            <Link href="/verify" style={{ color: 'var(--forest)', fontWeight: 600 }}>
              verify your own account
            </Link>
            .
          </p>
          <form onSubmit={handleJoinPrincipal} style={{ display: 'flex', gap: 10 }}>
            <input
              type="text"
              required
              value={joinSlug}
              onChange={(e) => setJoinSlug(e.target.value)}
              placeholder="Principal invite code (e.g. biodun-odeleye-12)"
              className="form-input"
              style={{ flex: 1 }}
            />
            <button type="submit" className="btn btn--primary" disabled={isJoining}>
              {isJoining ? 'Requesting...' : 'Request Approval'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
