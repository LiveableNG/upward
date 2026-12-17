'use client';

import React, { useEffect, useState } from 'react';
import { Link2, Copy, Check, Eye, Users, Building2, Activity, Plus } from 'lucide-react';
import { useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceListings } from '@/features/alliance/hooks/useAlliance';

interface ShareCollectionItem {
  uuid: string;
  token: string;
  audience: 'PM' | 'TENANT';
  title?: string | null;
  recipientName?: string | null;
  allowOtherAgents: boolean;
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

export default function AllianceSharesPage() {
  const toast = useToast();
  const { data: listingsData } = useAllianceListings({ limit: 50 });
  const myListings = listingsData?.items || [];

  const [shares, setShares] = useState<ShareCollectionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedUuids, setSelectedUuids] = useState<string[]>([]);
  const [audience, setAudience] = useState<'PM' | 'TENANT'>('PM');
  const [title, setTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [allowOtherAgents, setAllowOtherAgents] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedUuid, setCopiedUuid] = useState<string | null>(null);

  const loadShares = async () => {
    setIsLoading(true);
    try {
      const res = await request<{ data: ShareCollectionItem[] }>('/pm/alliance/shares');
      setShares(res.data || []);
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadShares();
  }, []);

  const toggleListing = (uuid: string) => {
    setSelectedUuids((prev) =>
      prev.includes(uuid) ? prev.filter((id) => id !== uuid) : [...prev, uuid],
    );
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUuids.length === 0) {
      toast.error('Select at least one property to share');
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
          allowOtherAgents,
        }),
      });
      await navigator.clipboard.writeText(res.data.shareUrl).catch(() => undefined);
      toast.success('Share link created and copied to clipboard!');
      setSelectedUuids([]);
      setTitle('');
      setRecipientName('');
      await loadShares();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create share link');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (share: ShareCollectionItem) => {
    try {
      await navigator.clipboard.writeText(share.shareUrl);
      setCopiedUuid(share.uuid);
      toast.success('Share link copied');
      setTimeout(() => setCopiedUuid(null), 2000);
    } catch {
      toast.error('Failed to copy link');
    }
  };

  return (
    <div className="alliance-page">
      <div className="page-header" style={{ marginBottom: 24 }}>
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link2 size={22} />
          <span>Shared Property Links & Activity</span>
        </h1>
        <p className="page-subtitle">
          Share single or multiple properties with partner agents (requires quick web sign-in) or
          directly with tenants, and track every view, save, referral, and inquiry.
        </p>
      </div>

      {/* Create New Multi-Property Share Link */}
      <form onSubmit={handleCreateShare} className="alliance-card" style={{ padding: 20, marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plus size={16} />
          <span>Create Shareable Link</span>
        </strong>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Share Audience
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as 'PM' | 'TENANT')}
              className="form-input"
            >
              <option value="PM">Partner Agents / PMs (Sign-in required to view)</option>
              <option value="TENANT">Tenants Direct (No login required)</option>
            </select>
          </div>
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
              placeholder="e.g., Biodun Odeleye"
              className="form-input"
            />
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
            Select Properties to Include ({selectedUuids.length} selected)
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {myListings.map((l) => {
              const selected = selectedUuids.includes(l.uuid);
              return (
                <button
                  key={l.uuid}
                  type="button"
                  onClick={() => toggleListing(l.uuid)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                    border: selected ? '1px solid var(--forest)' : '1px solid var(--border)',
                    background: selected ? 'var(--forest-faint)' : 'var(--surface)',
                    color: selected ? 'var(--forest)' : 'var(--text)',
                  }}
                >
                  {l.title}
                </button>
              );
            })}
            {myListings.length === 0 && (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No listings yet — create or bulk upload units first.
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={allowOtherAgents}
              onChange={(e) => setAllowOtherAgents(e.target.checked)}
            />
            <span>Allow other verified agents to see & co-broke these properties</span>
          </label>

          <button type="submit" className="btn btn--primary" disabled={isCreating || selectedUuids.length === 0}>
            {isCreating ? 'Creating Link...' : 'Generate & Copy Share Link'}
          </button>
        </div>
      </form>

      {/* Share Links & Activity Feed */}
      {isLoading ? (
        <div className="animate-pulse" style={{ height: 180, borderRadius: 12, background: 'var(--border)' }} />
      ) : shares.length === 0 ? (
        <div className="alliance-card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
          No shared links yet. Create your first tracked share link above.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {shares.map((share) => (
            <div key={share.uuid} className="alliance-card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 15 }}>
                      {share.title || `${share.items.length} Shared Listing(s)`}
                    </strong>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: share.audience === 'PM' ? '#eff6ff' : '#ecfdf5',
                        color: share.audience === 'PM' ? '#1d4ed8' : '#047857',
                      }}
                    >
                      {share.audience === 'PM' ? 'For Agents / PMs' : 'For Tenants'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {share.items.length} propert{share.items.length === 1 ? 'y' : 'ies'}
                    {share.recipientName ? ` • Recipient: ${share.recipientName}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => handleCopy(share)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
                >
                  {copiedUuid === share.uuid ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedUuid === share.uuid ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 16,
                  flexWrap: 'wrap',
                  marginTop: 14,
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: 'var(--bg)',
                  fontSize: 12,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Eye size={14} /> Opened: <strong>{share.metrics.LINK_OPENED}</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Building2 size={14} /> Units Viewed: <strong>{share.metrics.LISTING_VIEWED}</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Users size={14} /> Saved: <strong>{share.metrics.SAVED}</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Activity size={14} /> Inquiries: <strong>{share.metrics.INQUIRY_SUBMITTED}</strong>
                </span>
              </div>

              {share.events?.length > 0 && (
                <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong style={{ color: 'var(--text)', display: 'block', marginBottom: 6 }}>
                    Recent Activity
                  </strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {share.events.slice(0, 5).map((ev) => (
                      <div key={ev.uuid} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>
                          <strong>{ev.eventType.replace('_', ' ')}</strong> —{' '}
                          {ev.viewerProfile?.companyName ||
                            ev.viewerProfile?.displayName ||
                            ev.viewerName ||
                            ev.viewerEmail ||
                            'Guest Viewer'}
                        </span>
                        <span>{new Date(ev.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
