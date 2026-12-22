'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Link2,
  Copy,
  Check,
  Eye,
  Users,
  Building2,
  Activity,
  Plus,
  ExternalLink,
  Ban,
  Search,
  Inbox,
  Send,
  Filter,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  DataTable,
  Column,
  Modal,
  ConfirmationModal,
  SearchInput,
  FilterDropdown,
  useToast,
} from '@upward/ui';
import { formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface ShareCollectionItem {
  uuid: string;
  token: string;
  audience: 'PM' | 'TENANT';
  title?: string | null;
  note?: string | null;
  recipientName?: string | null;
  isActive?: boolean;
  shareUrl: string;
  createdAt: string;
  items: Array<{ listing: { uuid: string; title: string; price: number; currency: string } }>;
  metrics: {
    LINK_OPENED: number;
    LISTING_VIEWED: number;
    SAVED: number;
    REFERRED: number;
    INQUIRY_SUBMITTED: number;
  };
  events: Array<{
    uuid: string;
    eventType: string;
    viewerName?: string | null;
    viewerEmail?: string | null;
    createdAt: string;
    viewerProfile?: { displayName?: string | null; companyName?: string | null } | null;
  }>;
}

interface ReceivedShareItem {
  uuid: string;
  token: string;
  title: string;
  note?: string | null;
  listingCount: number;
  sharedBy: string;
  lastOpenedAt: string;
  createdAt: string;
  previewListings: Array<{
    uuid: string;
    title: string;
    price: number;
    currency: string;
    coverUrl?: string | null;
  }>;
}

interface ShareableListingItem {
  uuid: string;
  title: string;
  price: number;
  currency: string;
  city?: string | null;
  state?: string | null;
  propertyType?: string | null;
  intent?: string | null;
  visibility?: string | null;
  coverUrl?: string | null;
  group: 'MINE' | 'AGENCY' | 'TEAM';
  ownerName?: string | null;
}

export default function AllianceSharesPage() {
  const router = useRouter();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'created' | 'received'>('created');
  const [shares, setShares] = useState<ShareCollectionItem[]>([]);
  const [receivedShares, setReceivedShares] = useState<ReceivedShareItem[]>([]);
  const [eligibleListings, setEligibleListings] = useState<ShareableListingItem[]>([]);

  const [isLoadingCreated, setIsLoadingCreated] = useState(true);
  const [isLoadingReceived, setIsLoadingReceived] = useState(true);
  const [isLoadingEligible, setIsLoadingEligible] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<'ALL' | 'PM' | 'TENANT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'REVOKED' | 'ALL'>('ACTIVE');

  // Create Modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [listingSearch, setListingSearch] = useState('');
  const [selectedUuids, setSelectedUuids] = useState<string[]>([]);
  const [audience, setAudience] = useState<'PM' | 'TENANT'>('PM');
  const [title, setTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [note, setNote] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Activity Modal & Revoke Confirmation
  const [selectedShare, setSelectedShare] = useState<ShareCollectionItem | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ShareCollectionItem | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [copiedUuid, setCopiedUuid] = useState<string | null>(null);

  const loadCreatedShares = async () => {
    setIsLoadingCreated(true);
    try {
      const res = await request<{ data: ShareCollectionItem[] }>('/pm/alliance/shares');
      setShares(res.data || []);
    } catch {
      // ignore
    } finally {
      setIsLoadingCreated(false);
    }
  };

  const loadReceivedShares = async () => {
    setIsLoadingReceived(true);
    try {
      const res = await request<{ data: ReceivedShareItem[] }>('/pm/alliance/shares/received');
      setReceivedShares(res.data || []);
    } catch {
      // ignore
    } finally {
      setIsLoadingReceived(false);
    }
  };

  const loadEligibleListings = async () => {
    setIsLoadingEligible(true);
    try {
      const res = await request<{ data: ShareableListingItem[] }>(
        '/pm/alliance/shares/eligible-listings',
      );
      setEligibleListings(res.data || []);
    } catch {
      // ignore
    } finally {
      setIsLoadingEligible(false);
    }
  };

  useEffect(() => {
    void loadCreatedShares();
    void loadReceivedShares();
  }, []);

  const openCreateModal = () => {
    setIsCreateOpen(true);
    void loadEligibleListings();
  };

  const toggleListing = (uuid: string) => {
    setSelectedUuids((prev) =>
      prev.includes(uuid) ? prev.filter((id) => id !== uuid) : [...prev, uuid],
    );
  };

  const audienceEligibleListings = useMemo(() => {
    if (audience === 'PM') {
      return eligibleListings.filter((l) => l.visibility === 'ALLIANCE');
    }
    return eligibleListings;
  }, [eligibleListings, audience]);

  // If user switches to Partner Agents / PMs, automatically drop any previously selected PRIVATE listings
  useEffect(() => {
    if (audience === 'PM') {
      const allowedSet = new Set(audienceEligibleListings.map((l) => l.uuid));
      setSelectedUuids((prev) => prev.filter((id) => allowedSet.has(id)));
    }
  }, [audience, audienceEligibleListings]);

  const filteredEligibleListings = useMemo(() => {
    const q = listingSearch.trim().toLowerCase();
    if (!q) return audienceEligibleListings;
    return audienceEligibleListings.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        (l.city || '').toLowerCase().includes(q) ||
        (l.state || '').toLowerCase().includes(q) ||
        (l.ownerName || '').toLowerCase().includes(q),
    );
  }, [audienceEligibleListings, listingSearch]);

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUuids.length === 0) {
      toast.error('Select at least one published listing to share');
      return;
    }

    setIsCreating(true);
    try {
      const res = await request<{ data: ShareCollectionItem }>('/pm/alliance/shares', {
        method: 'POST',
        body: JSON.stringify({
          listingUuids: selectedUuids,
          audience,
          title: title.trim() || undefined,
          recipientName: recipientName.trim() || undefined,
          note: note.trim() || undefined,
        }),
      });
      await navigator.clipboard.writeText(res.data.shareUrl).catch(() => undefined);
      toast.success('Share link created and copied to clipboard!');
      setSelectedUuids([]);
      setTitle('');
      setRecipientName('');
      setNote('');
      setListingSearch('');
      setIsCreateOpen(false);
      setActiveTab('created');
      await loadCreatedShares();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create share link');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (share: ShareCollectionItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await navigator.clipboard.writeText(share.shareUrl);
      setCopiedUuid(share.uuid);
      toast.success('Share link copied');
      setTimeout(() => setCopiedUuid(null), 2000);
    } catch {
      toast.error('Failed to copy link');
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setIsRevoking(true);
    try {
      await request(`/pm/alliance/shares/${revokeTarget.uuid}/revoke`, {
        method: 'PATCH',
      });
      toast.success('Share link deactivated');
      setRevokeTarget(null);
      if (selectedShare?.uuid === revokeTarget.uuid) {
        setSelectedShare(null);
      }
      await loadCreatedShares();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to deactivate link');
    } finally {
      setIsRevoking(false);
    }
  };

  const filteredCreatedShares = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shares.filter((s) => {
      const active = s.isActive !== false;
      if (statusFilter === 'ACTIVE' && !active) return false;
      if (statusFilter === 'REVOKED' && active) return false;
      if (audienceFilter !== 'ALL' && s.audience !== audienceFilter) return false;
      if (!q) return true;
      const label = (s.title || `${s.items.length} Shared Listing(s)`).toLowerCase();
      const recipient = (s.recipientName || '').toLowerCase();
      const listingTitles = s.items.map((i) => i.listing?.title || '').join(' ').toLowerCase();
      return label.includes(q) || recipient.includes(q) || listingTitles.includes(q);
    });
  }, [shares, searchQuery, audienceFilter, statusFilter]);

  const filteredReceivedShares = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receivedShares;
    return receivedShares.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.sharedBy.toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q),
    );
  }, [receivedShares, searchQuery]);

  const createdColumns: Column<ShareCollectionItem>[] = [
    {
      header: 'Collection',
      sortable: true,
      sortKey: (s) => s.title || `${s.items.length} Shared Listing(s)`,
      render: (share) => {
        const isRevoked = share.isActive === false;
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14, color: isRevoked ? 'var(--text-muted)' : 'var(--text)' }}>
                {share.title || `${share.items.length} Shared Listing(s)`}
              </strong>
              {isRevoked && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: '#fef2f2',
                    color: '#b91c1c',
                  }}
                >
                  Revoked
                </span>
              )}
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {share.items.length} listing{share.items.length === 1 ? '' : 's'}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Audience',
      render: (share) => (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            fontSize: 11,
            fontWeight: 700,
            padding: '3px 9px',
            borderRadius: 999,
            background: share.audience === 'PM' ? '#eff6ff' : '#ecfdf5',
            color: share.audience === 'PM' ? '#1d4ed8' : '#047857',
          }}
        >
          {share.audience === 'PM' ? 'For Agents / PMs' : 'For Clients'}
        </span>
      ),
    },
    {
      header: 'Recipient',
      render: (share) => (
        <span style={{ fontSize: 13, color: share.recipientName ? 'var(--text)' : 'var(--text-muted)' }}>
          {share.recipientName || 'Anyone with link'}
        </span>
      ),
    },
    {
      header: 'Activity',
      render: (share) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--text-muted)' }}>
          <span title="Link Opened" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Eye size={13} />
            <strong style={{ color: 'var(--text)' }}>{share.metrics.LINK_OPENED}</strong>
          </span>
          <span title="Listings Viewed" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Building2 size={13} />
            <strong style={{ color: 'var(--text)' }}>{share.metrics.LISTING_VIEWED}</strong>
          </span>
          <span title="Saved" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Users size={13} />
            <strong style={{ color: 'var(--text)' }}>{share.metrics.SAVED}</strong>
          </span>
          <span title="Inquiries" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Activity size={13} />
            <strong style={{ color: 'var(--text)' }}>{share.metrics.INQUIRY_SUBMITTED}</strong>
          </span>
        </div>
      ),
    },
    {
      header: 'Created',
      sortable: true,
      sortKey: (s) => new Date(s.createdAt).getTime(),
      render: (share) => (
        <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
          {new Date(share.createdAt).toLocaleDateString(undefined, {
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
      render: (share) => {
        const isRevoked = share.isActive === false;
        return (
          <div
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}
            onClick={(e) => e.stopPropagation()}
          >
            {!isRevoked && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={(e) => void handleCopy(share, e)}
                style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {copiedUuid === share.uuid ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedUuid === share.uuid ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            {!isRevoked && share.audience === 'PM' && (
              <Link
                href={`/shared/${share.token}`}
                className="btn btn--secondary"
                title="Open portfolio"
                style={{ padding: '6px 9px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
              >
                <ExternalLink size={13} />
              </Link>
            )}
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setSelectedShare(share)}
              title="View activity & listings"
              style={{ padding: '6px 9px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
            >
              <Activity size={13} />
            </button>
            {!isRevoked && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setRevokeTarget(share)}
                title="Deactivate link"
                style={{
                  padding: '6px 9px',
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  color: '#b91c1c',
                }}
              >
                <Ban size={13} />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const receivedColumns: Column<ReceivedShareItem>[] = [
    {
      header: 'Shared Collection',
      sortable: true,
      sortKey: (r) => r.title,
      render: (item) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <strong style={{ fontSize: 14 }}>{item.title}</strong>
          {item.note && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              &ldquo;{item.note}&rdquo;
            </span>
          )}
        </div>
      ),
    },
    {
      header: 'Shared By',
      render: (item) => <span style={{ fontSize: 13, fontWeight: 500 }}>{item.sharedBy}</span>,
    },
    {
      header: 'Listings',
      render: (item) => (
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {item.listingCount} listing{item.listingCount === 1 ? '' : 's'}
        </span>
      ),
    },
    {
      header: 'Last Opened',
      sortable: true,
      sortKey: (r) => new Date(r.lastOpenedAt).getTime(),
      render: (item) => (
        <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
          {new Date(item.lastOpenedAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      header: 'Action',
      align: 'right',
      render: (item) => (
        <Link
          href={`/shared/${item.token}`}
          onClick={(e) => e.stopPropagation()}
          className="btn btn--primary"
          style={{
            padding: '6px 12px',
            fontSize: 12,
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <span>Open</span>
          <ExternalLink size={12} />
        </Link>
      ),
    },
  ];

  const activeCreatedCount = shares.filter((s) => s.isActive !== false).length;

  return (
    <div className="alliance-page">
      <div
        className="page-header"
        style={{
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link2 size={22} />
            <span>Shared Links</span>
          </h1>
          <p className="page-subtitle">
            Curate and share published listings with partner agents or house hunters, and keep track
            of portfolios shared with you.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--primary"
          onClick={openCreateModal}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
        >
          <Plus size={16} />
          <span>Create Share Link</span>
        </button>
      </div>

      {/* Tabs: Created by Me | Shared with Me */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          borderBottom: '1px solid var(--border)',
          marginBottom: 18,
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('created')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '10px 14px',
            background: 'transparent',
            border: 'none',
            borderBottom:
              activeTab === 'created' ? '2px solid var(--forest)' : '2px solid transparent',
            color: activeTab === 'created' ? 'var(--forest)' : 'var(--text-muted)',
            fontWeight: activeTab === 'created' ? 600 : 500,
            fontSize: 14,
            cursor: 'pointer',
          }}
        >
          <Send size={15} />
          <span>Created by Me</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '1px 7px',
              borderRadius: 999,
              background: activeTab === 'created' ? 'var(--forest-faint)' : 'var(--bg)',
              color: activeTab === 'created' ? 'var(--forest)' : 'var(--text-muted)',
            }}
          >
            {activeCreatedCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('received')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '10px 14px',
            background: 'transparent',
            border: 'none',
            borderBottom:
              activeTab === 'received' ? '2px solid var(--forest)' : '2px solid transparent',
            color: activeTab === 'received' ? 'var(--forest)' : 'var(--text-muted)',
            fontWeight: activeTab === 'received' ? 600 : 500,
            fontSize: 14,
            cursor: 'pointer',
          }}
        >
          <Inbox size={15} />
          <span>Shared with Me</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '1px 7px',
              borderRadius: 999,
              background: activeTab === 'received' ? 'var(--forest-faint)' : 'var(--bg)',
              color: activeTab === 'received' ? 'var(--forest)' : 'var(--text-muted)',
            }}
          >
            {receivedShares.length}
          </span>
        </button>
      </div>

      {/* Single-row Search & Filter bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <div style={{ flex: '1 1 280px', maxWidth: 420 }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={
              activeTab === 'created'
                ? 'Search by title, recipient, or listing...'
                : 'Search shared collections or sender...'
            }
          />
        </div>

        {activeTab === 'created' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <FilterDropdown
              label="Audience"
              icon={Filter}
              value={audienceFilter}
              onChange={(val) => setAudienceFilter(val as 'ALL' | 'PM' | 'TENANT')}
              options={[
                { value: 'ALL', label: 'All Audiences' },
                { value: 'PM', label: 'For Agents / PMs' },
                { value: 'TENANT', label: 'For Clients' },
              ]}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as 'ACTIVE' | 'REVOKED' | 'ALL')}
              options={[
                { value: 'ACTIVE', label: 'Active Links' },
                { value: 'REVOKED', label: 'Revoked' },
                { value: 'ALL', label: 'All Statuses' },
              ]}
            />
          </div>
        )}
      </div>

      {/* Tables */}
      {activeTab === 'created' ? (
        <DataTable
          columns={createdColumns}
          data={filteredCreatedShares}
          isLoading={isLoadingCreated}
          keyExtractor={(s) => s.uuid}
          onRowClick={(s) => setSelectedShare(s)}
          pageSize={10}
          emptyMessage={
            <div style={{ padding: '24px 12px', textAlign: 'center' }}>
              <p style={{ marginBottom: 12, color: 'var(--text-muted)' }}>
                {shares.length === 0
                  ? 'No shared links yet. Create your first tracked link to share listings with partner agents or house hunters.'
                  : 'No shared links match your current filter.'}
              </p>
              {shares.length === 0 && (
                <button type="button" className="btn btn--primary" onClick={openCreateModal}>
                  Create Share Link
                </button>
              )}
            </div>
          }
        />
      ) : (
        <DataTable
          columns={receivedColumns}
          data={filteredReceivedShares}
          isLoading={isLoadingReceived}
          keyExtractor={(r) => r.uuid}
          onRowClick={(r) => router.push(`/shared/${r.token}`)}
          pageSize={10}
          emptyMessage={
            <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Portfolios shared with you by other agents or PMs will automatically appear here once
              you open them.
            </div>
          }
        />
      )}

      {/* Create Share Link Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Shareable Link"
        subtitle="Select published listings to package into a single tracked link."
        icon={Link2}
        maxWidth={640}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {selectedUuids.length} listing{selectedUuids.length === 1 ? '' : 's'} selected
            </span>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setIsCreateOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-share-form"
                className="btn btn--primary"
                disabled={isCreating || selectedUuids.length === 0}
              >
                {isCreating ? 'Creating...' : 'Generate & Copy Link'}
              </button>
            </div>
          </div>
        }
      >
        <form
          id="create-share-form"
          onSubmit={handleCreateShare}
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {/* Audience segmented picker */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Who are you sharing with?
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                onClick={() => setAudience('PM')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  textAlign: 'left',
                  cursor: 'pointer',
                  border: audience === 'PM' ? '1.5px solid var(--forest)' : '1px solid var(--border)',
                  background: audience === 'PM' ? 'var(--forest-faint)' : 'var(--surface)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                  Partner Agents / PMs
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Requires quick sign-in; saves to their Shared with Me inbox.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAudience('TENANT')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  textAlign: 'left',
                  cursor: 'pointer',
                  border:
                    audience === 'TENANT' ? '1.5px solid var(--forest)' : '1px solid var(--border)',
                  background: audience === 'TENANT' ? 'var(--forest-faint)' : 'var(--surface)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                  Clients / House Hunters
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  No login needed; automatically tracks your commission on agency listings.
                </div>
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Collection Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Lekki Phase 1 2-Bed Units"
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Recipient Name (optional)
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g., Chidi Okafor"
                className="form-input"
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Short Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Inspection available weekdays 10am–4pm"
              className="form-input"
            />
          </div>

          {/* Searchable Published Listings Picker */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                Select Published Listings ({selectedUuids.length} selected)
              </label>
              {eligibleListings.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedUuids(
                      selectedUuids.length === filteredEligibleListings.length
                        ? []
                        : filteredEligibleListings.map((l) => l.uuid),
                    )
                  }
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--forest)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {selectedUuids.length === filteredEligibleListings.length &&
                  filteredEligibleListings.length > 0
                    ? 'Clear all'
                    : 'Select all'}
                </button>
              )}
            </div>

            {audience === 'PM' && (
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>
                Only listings open to the Alliance network can be shared with partner agents. Switch
                to <strong>Clients / House Hunters</strong> to include private listings.
              </p>
            )}

            <div style={{ position: 'relative', marginBottom: 8 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                value={listingSearch}
                onChange={(e) => setListingSearch(e.target.value)}
                placeholder="Filter published listings by title or location..."
                className="form-input"
                style={{ paddingLeft: 32, fontSize: 13 }}
              />
            </div>

            <div
              style={{
                maxHeight: 250,
                overflowY: 'auto',
                border: '1px solid var(--border)',
                borderRadius: 10,
                background: 'var(--bg)',
                padding: 6,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {isLoadingEligible ? (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                  Loading published listings...
                </div>
              ) : filteredEligibleListings.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                  {audienceEligibleListings.length === 0
                    ? audience === 'PM'
                      ? 'No published listings are currently open to the Alliance network. Turn on "Open to other agents in the Alliance network" on a listing, or switch audience to Clients / House Hunters.'
                      : 'No published listings available yet. Publish a listing first to share it.'
                    : 'No listings match your search.'}
                </div>
              ) : (
                filteredEligibleListings.map((l) => {
                  const selected = selectedUuids.includes(l.uuid);
                  return (
                    <button
                      key={l.uuid}
                      type="button"
                      onClick={() => toggleListing(l.uuid)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        textAlign: 'left',
                        cursor: 'pointer',
                        border: selected
                          ? '1.5px solid var(--forest)'
                          : '1px solid var(--border)',
                        background: selected ? 'var(--forest-faint)' : 'var(--surface)',
                      }}
                    >
                      <span style={{ color: selected ? 'var(--forest)' : 'var(--text-muted)', flexShrink: 0 }}>
                        {selected ? <CheckSquare size={17} /> : <Square size={17} />}
                      </span>

                      {l.coverUrl ? (
                        <img
                          src={l.coverUrl}
                          alt={l.title}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 6,
                            objectFit: 'cover',
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 6,
                            background: 'var(--bg)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--text-muted)',
                            flexShrink: 0,
                          }}
                        >
                          <Building2 size={16} />
                        </div>
                      )}

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--text)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {l.title}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginTop: 2,
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong style={{ color: 'var(--forest)' }}>
                            {formatAllianceCurrency(l.price, l.currency)}
                          </strong>
                          {[l.city, l.state].filter(Boolean).join(', ') && (
                            <span>{[l.city, l.state].filter(Boolean).join(', ')}</span>
                          )}
                          {l.group !== 'MINE' && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: '#eff6ff',
                                color: '#1d4ed8',
                              }}
                            >
                              {l.group === 'AGENCY'
                                ? `Agency${l.ownerName ? ` · ${l.ownerName}` : ''}`
                                : `Team${l.ownerName ? ` · ${l.ownerName}` : ''}`}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* Share Activity & Details Modal */}
      <Modal
        isOpen={Boolean(selectedShare)}
        onClose={() => setSelectedShare(null)}
        title={
          selectedShare?.title ||
          `${selectedShare?.items.length || 0} Shared Listing(s)`
        }
        subtitle={
          selectedShare
            ? `${selectedShare.audience === 'PM' ? 'For Agents / PMs' : 'For Clients'}${
                selectedShare.recipientName ? ` • Recipient: ${selectedShare.recipientName}` : ''
              }`
            : undefined
        }
        icon={Activity}
        maxWidth={580}
        footer={
          selectedShare ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 10 }}>
              {selectedShare.isActive !== false ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setRevokeTarget(selectedShare)}
                  style={{ color: '#b91c1c', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Ban size={14} />
                  <span>Deactivate Link</span>
                </button>
              ) : (
                <span style={{ fontSize: 12, color: '#b91c1c', fontWeight: 600, alignSelf: 'center' }}>
                  This link has been deactivated
                </span>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                {selectedShare.isActive !== false && (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void handleCopy(selectedShare)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    {copiedUuid === selectedShare.uuid ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedUuid === selectedShare.uuid ? 'Copied' : 'Copy Link'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setSelectedShare(null)}
                >
                  Close
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {selectedShare && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Summary Metrics */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 10,
              }}
            >
              {[
                { label: 'Opened', value: selectedShare.metrics.LINK_OPENED },
                { label: 'Viewed', value: selectedShare.metrics.LISTING_VIEWED },
                { label: 'Saved', value: selectedShare.metrics.SAVED },
                { label: 'Inquiries', value: selectedShare.metrics.INQUIRY_SUBMITTED },
              ].map((m) => (
                <div
                  key={m.label}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{m.value}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.label}</div>
                </div>
              ))}
            </div>

            {/* Included Listings */}
            <div>
              <strong style={{ display: 'block', fontSize: 13, marginBottom: 8 }}>
                Included Listings ({selectedShare.items.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {selectedShare.items.map((it) => (
                  <div
                    key={it.listing.uuid}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ fontWeight: 500 }}>{it.listing.title}</span>
                    <strong style={{ color: 'var(--forest)', fontSize: 12 }}>
                      {formatAllianceCurrency(it.listing.price, it.listing.currency)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Activity Log */}
            <div>
              <strong style={{ display: 'block', fontSize: 13, marginBottom: 8 }}>
                Recent Activity
              </strong>
              {selectedShare.events?.length > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    maxHeight: 200,
                    overflowY: 'auto',
                  }}
                >
                  {selectedShare.events.map((ev) => (
                    <div
                      key={ev.uuid}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: 'var(--bg)',
                      }}
                    >
                      <span>
                        <strong style={{ color: 'var(--text)' }}>
                          {ev.eventType.replace(/_/g, ' ')}
                        </strong>{' '}
                        —{' '}
                        {ev.viewerProfile?.companyName ||
                          ev.viewerProfile?.displayName ||
                          ev.viewerName ||
                          ev.viewerEmail ||
                          'Guest Viewer'}
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                  No activity recorded yet. Share the link to start tracking views and saves.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Revoke Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevoke()}
        title="Deactivate Share Link?"
        message="Anyone who opens this link afterwards will see that it is no longer active. You can always create a new link anytime."
        confirmText="Deactivate Link"
        type="danger"
        isLoading={isRevoking}
      />
    </div>
  );
}
