'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  Clock,
  Building2,
  ExternalLink,
  UserPlus,
  MapPin,
  ArrowUpDown,
} from 'lucide-react';
import {
  ConfirmationModal,
  ControlBar,
  DataTable,
  FilterDropdown,
  FilterGroup,
  SearchInput,
  type Column,
  useToast,
} from '@upward/ui';
import { formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface SubAgentRow {
  uuid: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  subAgentStatus: 'PENDING' | 'APPROVED' | 'REVOKED';
  verificationStatus: string;
  createdAt: string;
}

interface TeamListingRow {
  uuid: string;
  title: string;
  price: number;
  currency: string;
  status?: string;
  city?: string | null;
  state?: string | null;
  coBrokerCommissionRate?: number | null;
}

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
  subAgents: SubAgentRow[];
  principalListings: TeamListingRow[];
  subAgentSharedListings: TeamListingRow[];
}

function StatusPill({ status }: { status: 'PENDING' | 'APPROVED' | 'REVOKED' | string }) {
  const styles: Record<string, { bg: string; color: string; label: string }> = {
    APPROVED: { bg: 'rgba(22, 101, 52, 0.1)', color: 'var(--forest)', label: 'Active' },
    PENDING: { bg: 'rgba(217, 119, 6, 0.12)', color: '#b45309', label: 'Pending Approval' },
    REVOKED: { bg: 'rgba(239, 68, 68, 0.1)', color: '#b91c1c', label: 'Revoked' },
    PUBLISHED: { bg: 'rgba(22, 101, 52, 0.1)', color: 'var(--forest)', label: 'Published' },
    DRAFT: { bg: 'var(--ivory-dim)', color: 'var(--text-secondary)', label: 'Draft' },
  };
  const cfg = styles[status] || { bg: 'var(--ivory-dim)', color: 'var(--text-secondary)', label: status };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 11.5,
        fontWeight: 600,
        padding: '4px 10px',
        borderRadius: 999,
        background: cfg.bg,
        color: cfg.color,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: cfg.color,
        }}
      />
      {cfg.label}
    </span>
  );
}

export default function AllianceTeamPage() {
  const toast = useToast();
  const [overview, setOverview] = useState<TeamOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [joinSlug, setJoinSlug] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [reviewingUuid, setReviewingUuid] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    agent: SubAgentRow;
    decision: 'APPROVED' | 'REVOKED';
  } | null>(null);
  const [listingSearch, setListingSearch] = useState('');
  const [listingLocationFilter, setListingLocationFilter] = useState('ALL');
  const [listingSort, setListingSort] = useState<'default' | 'price_asc' | 'price_desc'>('default');

  const principalListings = overview?.principalListings || [];

  const availableLocations = useMemo(() => {
    const locs = new Set<string>();
    principalListings.forEach((l) => {
      const label = [l.city, l.state].filter(Boolean).join(', ');
      if (label) locs.add(label);
    });
    return Array.from(locs).sort();
  }, [principalListings]);

  const filteredPrincipalListings = useMemo(() => {
    const q = listingSearch.trim().toLowerCase();
    const list = principalListings.filter((row) => {
      const loc = [row.city, row.state].filter(Boolean).join(', ');
      if (listingLocationFilter !== 'ALL' && loc !== listingLocationFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        loc.toLowerCase().includes(q) ||
        String(row.price).includes(q)
      );
    });

    if (listingSort === 'price_asc') {
      return [...list].sort((a, b) => (a.price || 0) - (b.price || 0));
    }
    if (listingSort === 'price_desc') {
      return [...list].sort((a, b) => (b.price || 0) - (a.price || 0));
    }
    return list;
  }, [principalListings, listingSearch, listingLocationFilter, listingSort]);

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
      toast.success('Invite link copied to clipboard');
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error('Failed to copy invite link');
    }
  };

  const handleConfirmReview = async () => {
    if (!pendingAction) return;
    const { agent, decision } = pendingAction;
    setReviewingUuid(agent.uuid);
    try {
      await request(`/pm/alliance/team/sub-agents/${agent.uuid}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      toast.success(
        decision === 'APPROVED' ? 'Agent approved and added to your team' : 'Agent access revoked',
      );
      setPendingAction(null);
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update agent status');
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
      toast.success('Request sent! You will be notified once approved.');
      setJoinSlug('');
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to submit join request');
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

  const agencyName =
    overview.parentProfile?.companyName || overview.parentProfile?.displayName || 'Your Agency';

  const subAgentColumns: Column<SubAgentRow>[] = [
    {
      header: 'Agent',
      sortable: true,
      sortKey: (row) => row.displayName || row.email || '',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--dark)' }}>
            {row.displayName || 'Unnamed Agent'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.email || '—'}</div>
        </div>
      ),
    },
    {
      header: 'Phone',
      render: (row) => <span>{row.phone || '—'}</span>,
    },
    {
      header: 'Status',
      sortable: true,
      sortKey: 'subAgentStatus',
      render: (row) => <StatusPill status={row.subAgentStatus} />,
    },
    {
      header: 'Joined',
      sortable: true,
      sortKey: 'createdAt',
      render: (row) => (
        <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
          {new Date(row.createdAt).toLocaleDateString('en-NG', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div style={{ display: 'inline-flex', gap: 8, justifyContent: 'flex-end' }}>
          {row.subAgentStatus !== 'APPROVED' && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={reviewingUuid === row.uuid}
              onClick={(e) => {
                e.stopPropagation();
                setPendingAction({ agent: row, decision: 'APPROVED' });
              }}
            >
              <CheckCircle2 size={14} />
              <span>Approve</span>
            </button>
          )}
          {row.subAgentStatus !== 'REVOKED' && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={reviewingUuid === row.uuid}
              style={{ color: 'var(--error)' }}
              onClick={(e) => {
                e.stopPropagation();
                setPendingAction({ agent: row, decision: 'REVOKED' });
              }}
            >
              <XCircle size={14} />
              <span>Revoke</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  const listingColumns: Column<TeamListingRow>[] = [
    {
      header: 'Property',
      sortable: true,
      sortKey: 'title',
      render: (row) => <span style={{ fontWeight: 600, color: 'var(--dark)' }}>{row.title}</span>,
    },
    {
      header: 'Location',
      render: (row) => (
        <span>{[row.city, row.state].filter(Boolean).join(', ') || 'Location on request'}</span>
      ),
    },
    {
      header: 'Annual Price',
      sortable: true,
      sortKey: 'price',
      render: (row) => (
        <span style={{ fontWeight: 600, color: 'var(--forest)' }}>
          {formatAllianceCurrency(row.price, row.currency)}/yr
        </span>
      ),
    },
    {
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Link
          href={`/discover/${row.uuid}`}
          className="btn btn--secondary btn--sm"
          style={{ textDecoration: 'none' }}
        >
          <span>View</span>
          <ExternalLink size={13} />
        </Link>
      ),
    },
  ];

  return (
    <div className="alliance-page">
      {/* PRINCIPAL VIEW */}
      {overview.role === 'PRINCIPAL' && (
        <>
          <div
            className="page-header"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: 16,
              marginBottom: 24,
            }}
          >
            <div>
              <h1 className="page-title">Team & Sub-Agents</h1>
              <p className="page-subtitle">
                Manage agents under your agency and share your listings automatically.
              </p>
            </div>

            {overview.inviteUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                    background: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 10,
                    padding: '8px 12px',
                    maxWidth: 280,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={overview.inviteUrl}
                >
                  /join/{overview.principalSlug}
                </span>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={handleCopyInvite}
                  style={{ padding: '9px 14px', fontSize: 13 }}
                >
                  {copiedInvite ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedInvite ? 'Copied' : 'Copy Invite Link'}</span>
                </button>
              </div>
            )}
          </div>

          <DataTable
            columns={subAgentColumns}
            data={overview.subAgents}
            keyExtractor={(row) => row.uuid}
            pageSize={10}
            emptyMessage={
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <UserPlus size={26} style={{ margin: '0 auto 10px', opacity: 0.6 }} />
                <div style={{ fontWeight: 600, color: 'var(--dark)', marginBottom: 4 }}>
                  No team members yet
                </div>
                <div style={{ fontSize: 13 }}>
                  Copy your invite link above to onboard agents under your agency.
                </div>
              </div>
            }
          />

          {overview.subAgentSharedListings.length > 0 && (
            <div style={{ marginTop: 32 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--dark)', margin: '0 0 8px 0' }}>
                Units Shared by Your Team ({overview.subAgentSharedListings.length})
              </h2>
              <DataTable
                columns={listingColumns}
                data={overview.subAgentSharedListings}
                keyExtractor={(row) => row.uuid}
                pageSize={10}
              />
            </div>
          )}
        </>
      )}

      {/* SUB-AGENT VIEW (No empty card — status lives cleanly in the header) */}
      {overview.role === 'SUB_AGENT' && (
        <>
          <div
            className="page-header"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              paddingBottom: 20,
              borderBottom: '1px solid var(--border)',
              marginBottom: 24,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h1 className="page-title" style={{ margin: 0 }}>
                  {agencyName}
                </h1>
                {overview.subAgentStatus && <StatusPill status={overview.subAgentStatus} />}
              </div>
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                Your affiliated agency and shared listings.
              </p>
            </div>
          </div>

          {overview.subAgentStatus === 'PENDING' && (
            <div
              style={{
                padding: '64px 20px',
                textAlign: 'center',
                maxWidth: 440,
                margin: '0 auto',
              }}
            >
              <Clock size={30} color="#d97706" style={{ margin: '0 auto 12px', opacity: 0.85 }} />
              <h2 style={{ fontSize: 17, fontWeight: 600, color: 'var(--dark)', margin: '0 0 6px 0' }}>
                Awaiting approval from {agencyName}
              </h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                Once your request is approved, listings shared by {agencyName} will appear right
                here.
              </p>
            </div>
          )}

          {overview.subAgentStatus === 'REVOKED' && (
            <div
              style={{
                padding: '64px 20px',
                textAlign: 'center',
                maxWidth: 440,
                margin: '0 auto',
              }}
            >
              <XCircle size={30} color="var(--error)" style={{ margin: '0 auto 12px', opacity: 0.85 }} />
              <h2 style={{ fontSize: 17, fontWeight: 600, color: 'var(--dark)', margin: '0 0 6px 0' }}>
                Agency access revoked
              </h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                Your access under {agencyName} is no longer active. You can verify your own account
                under{' '}
                <Link href="/verify" style={{ color: 'var(--forest)', fontWeight: 600 }}>
                  Verification
                </Link>
                .
              </p>
            </div>
          )}

          {overview.subAgentStatus === 'APPROVED' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ flex: '1 1 280px', maxWidth: 420 }}>
                  <SearchInput
                    value={listingSearch}
                    onChange={setListingSearch}
                    placeholder="Search shared listings by title or location..."
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {availableLocations.length > 1 && (
                    <FilterDropdown
                      icon={MapPin}
                      label="Location"
                      value={listingLocationFilter}
                      onChange={setListingLocationFilter}
                      options={[
                        { value: 'ALL', label: 'All Locations' },
                        ...availableLocations.map((loc) => ({ value: loc, label: loc })),
                      ]}
                    />
                  )}
                  <FilterDropdown
                    icon={ArrowUpDown}
                    label="Sort"
                    value={listingSort}
                    onChange={(val) =>
                      setListingSort(val as 'default' | 'price_asc' | 'price_desc')
                    }
                    options={[
                      { value: 'default', label: 'Default Order' },
                      { value: 'price_asc', label: 'Price: Low to High' },
                      { value: 'price_desc', label: 'Price: High to Low' },
                    ]}
                  />
                </div>
              </div>

              <DataTable
                columns={listingColumns}
                data={filteredPrincipalListings}
                keyExtractor={(row) => row.uuid}
                pageSize={10}
                emptyMessage={
                  <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Building2 size={26} style={{ margin: '0 auto 10px', opacity: 0.6 }} />
                    <div style={{ fontWeight: 600, color: 'var(--dark)', marginBottom: 4 }}>
                      {listingSearch || listingLocationFilter !== 'ALL'
                        ? 'No matching listings found'
                        : 'No shared listings yet'}
                    </div>
                    <div style={{ fontSize: 13 }}>
                      {listingSearch || listingLocationFilter !== 'ALL'
                        ? 'Try adjusting your search or location filter.'
                        : `Listings published by ${agencyName} will appear here automatically.`}
                    </div>
                  </div>
                }
              />
            </div>
          )}
        </>
      )}

      {/* INDEPENDENT / UNVERIFIED AGENT VIEW */}
      {overview.role === 'UNVERIFIED' && (
        <>
          <div className="page-header" style={{ marginBottom: 24 }}>
            <h1 className="page-title">Team</h1>
            <p className="page-subtitle">
              Join an agency using an invite code, or{' '}
              <Link href="/verify" style={{ color: 'var(--forest)', fontWeight: 600 }}>
                verify your own account
              </Link>
              .
            </p>
          </div>

          <form
            onSubmit={handleJoinPrincipal}
            style={{ display: 'flex', gap: 10, maxWidth: 480, flexWrap: 'wrap' }}
          >
            <input
              type="text"
              required
              value={joinSlug}
              onChange={(e) => setJoinSlug(e.target.value)}
              placeholder="Enter invite code (e.g. john-doe-12)"
              className="form-input"
              style={{ flex: 1, minWidth: 220 }}
            />
            <button type="submit" className="btn btn--primary" disabled={isJoining}>
              {isJoining ? 'Requesting...' : 'Request to Join'}
            </button>
          </form>
        </>
      )}

      <ConfirmationModal
        isOpen={Boolean(pendingAction)}
        onClose={() => !reviewingUuid && setPendingAction(null)}
        onConfirm={() => void handleConfirmReview()}
        isLoading={Boolean(reviewingUuid)}
        type={pendingAction?.decision === 'REVOKED' ? 'danger' : 'primary'}
        title={
          pendingAction?.decision === 'REVOKED'
            ? `Revoke ${pendingAction.agent.displayName || 'Agent'}?`
            : `Approve ${pendingAction?.agent.displayName || 'Agent'}?`
        }
        message={
          pendingAction?.decision === 'REVOKED' ? (
            <>
              Revoking <strong>{pendingAction.agent.displayName || pendingAction.agent.email}</strong>{' '}
              will immediately remove their access to your agency’s shared listings and revoke their
              supervision verification.
            </>
          ) : (
            <>
              Approving{' '}
              <strong>{pendingAction?.agent.displayName || pendingAction?.agent.email}</strong>{' '}
              verifies them under your agency’s supervision and automatically grants them access to
              all of your published listings.
            </>
          )
        }
        confirmText={pendingAction?.decision === 'REVOKED' ? 'Revoke Access' : 'Approve Agent'}
        cancelText="Cancel"
      />
    </div>
  );
}
