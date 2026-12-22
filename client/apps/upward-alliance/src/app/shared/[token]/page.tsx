'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, ShieldCheck, ArrowLeft, Inbox, Link2 } from 'lucide-react';
import { UpwardLogo } from '@upward/ui';
import { request } from '@/lib/api-client';
import { DiscoveryCard } from '@/features/alliance/components/DiscoveryCard';
import { AllianceDiscoveredListingSummary } from '@/features/alliance/types/alliance.types';

interface SharedCollectionResponse {
  requiresAuth: boolean;
  audience: 'PM' | 'TENANT';
  token: string;
  title?: string | null;
  note?: string | null;
  preview?: {
    title: string;
    listingCount: number;
    sharedBy: string;
    note?: string | null;
  };
  sharedBy?: {
    displayName?: string | null;
    companyName?: string | null;
    verificationStatus?: string;
  };
  viewerVerificationStatus?: string | null;
  listings?: Array<{
    uuid: string;
    title: string;
    description?: string | null;
    price: number;
    currency: string;
    intent?: 'RENT' | 'SALE';
    targetType?: 'UNIT' | 'PROPERTY';
    propertyType?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    bedrooms?: number | null;
    bathrooms?: number | null;
    coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED' | null;
    coBrokerCommissionRate?: number | null;
    subAgentCommissionRate?: number | null;
    includeCommissionInTotal?: boolean;
    viewerRoleForListing?: 'SUB_AGENT' | 'EXTERNAL_AGENT' | 'OWNER';
    primaryMedia?: { uuid: string; publicUrl: string; mimeType?: string; sortOrder: number } | null;
    mediaCount?: number;
    media?: Array<{ uuid: string; publicUrl: string; mimeType?: string; sortOrder: number }>;
    pm?: {
      displayName?: string | null;
      companyName?: string | null;
      pmTitle?: string | null;
      avatarUrl?: string | null;
      qualifications?: Array<{ id?: number; label: string; code?: string }>;
    } | null;
  }>;
}

export default function SharedCollectionViewerPage() {
  const params = useParams();
  const token = params?.token as string;

  const [data, setData] = useState<SharedCollectionResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await request<{ data: SharedCollectionResponse }>(
          `/public/alliance/shares/${token}`,
        );
        if (active) setData(res.data);
      } catch (err: any) {
        if (active) setError(err?.message || 'Shared link not found or expired');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const trackView = (listingUuid: string) => {
    void request(`/public/alliance/shares/${token}/events`, {
      method: 'POST',
      body: JSON.stringify({ eventType: 'LISTING_VIEWED', listingUuid }),
    }).catch(() => undefined);
  };

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: 'calc(100vh - 140px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div className="alliance-shell__spinner" />
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          Loading shared portfolio...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        style={{
          minHeight: 'calc(100vh - 140px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <div className="alliance-shell__unauth-card">
          <h1>Link Unavailable</h1>
          <p>{error || 'This shared property link is no longer active.'}</p>
          <div className="alliance-shell__unauth-actions">
            <Link href="/shares" className="btn btn--primary">
              Go to Shared Links
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (data.requiresAuth && data.preview) {
    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <div
            className="alliance-shell__brand alliance-shell__brand--centered"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <UpwardLogo size={28} color="var(--forest)" />
            <span className="alliance-shell__badge">Alliance</span>
            <Lock size={18} color="var(--forest)" />
          </div>
          <h1>{data.preview.title}</h1>
          <p>
            Shared by <strong>{data.preview.sharedBy}</strong> ({data.preview.listingCount} listing
            {data.preview.listingCount === 1 ? '' : 's'}). Sign in quickly with your email code to
            inspect details and earn commission.
          </p>
          <div className="alliance-shell__unauth-actions">
            <Link
              href={`/login?next=${encodeURIComponent(`/shared/${token}`)}`}
              className="btn btn--primary"
            >
              Sign in with Email Code
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const mappedListings: AllianceDiscoveredListingSummary[] = (data.listings || []).map((l) => ({
    uuid: l.uuid,
    title: l.title,
    description: l.description || undefined,
    price: l.price,
    currency: l.currency || 'NGN',
    intent: l.intent || 'RENT',
    targetType: l.targetType || 'UNIT',
    propertyType: l.propertyType || undefined,
    address: l.address || undefined,
    city: l.city || undefined,
    state: l.state || undefined,
    bedrooms: l.bedrooms ?? undefined,
    bathrooms: l.bathrooms ?? undefined,
    coBrokerCommissionType: l.coBrokerCommissionType || 'FIXED',
    coBrokerCommissionRate: l.coBrokerCommissionRate ?? undefined,
    subAgentCommissionRate: l.subAgentCommissionRate ?? undefined,
    includeCommissionInTotal: l.includeCommissionInTotal ?? true,
    viewerRoleForListing:
      l.viewerRoleForListing === 'SUB_AGENT' ? 'SUB_AGENT' : 'EXTERNAL_AGENT',
    primaryMedia: l.primaryMedia
      ? {
          uuid: l.primaryMedia.uuid,
          publicUrl: l.primaryMedia.publicUrl,
          mimeType: l.primaryMedia.mimeType || 'image/jpeg',
          sortOrder: l.primaryMedia.sortOrder ?? 0,
        }
      : undefined,
    mediaCount: l.mediaCount ?? l.media?.length ?? 0,
    media: (l.media || []).map((m) => ({
      uuid: m.uuid,
      publicUrl: m.publicUrl,
      mimeType: m.mimeType || 'image/jpeg',
      sortOrder: m.sortOrder ?? 0,
    })),
    pm: l.pm
      ? {
          name: l.pm.displayName || 'Verified Manager',
          companyName: l.pm.displayName || l.pm.companyName || undefined,
          allianceProfile: {
            pmTitle: l.pm.pmTitle || undefined,
          },
          qualifications: (l.pm.qualifications || []).map((q, idx) => ({
            qualification: {
              id: q.id ?? idx,
              name: q.label,
              slug: q.code || q.label,
              isActive: true,
            },
          })),
        }
      : undefined,
  })) as unknown as AllianceDiscoveredListingSummary[];

  return (
    <div className="alliance-page">
      {/* Breadcrumb back into app */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <Link
          href="/shares"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--text-muted)',
            textDecoration: 'none',
          }}
        >
          <ArrowLeft size={15} />
          <span>Back to Shared Links</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 500,
              padding: '5px 10px',
              borderRadius: 999,
              background: 'var(--forest-faint)',
              color: 'var(--forest)',
            }}
          >
            <Inbox size={13} />
            <span>Saved in Shared with Me</span>
          </span>

          {data.viewerVerificationStatus === 'UNVERIFIED' && (
            <Link
              href="/verify"
              className="btn btn--primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                padding: '6px 12px',
                textDecoration: 'none',
              }}
            >
              <ShieldCheck size={14} />
              <span>Verify to Publish</span>
            </Link>
          )}
        </div>
      </div>

      {/* Collection Header */}
      <div className="alliance-card" style={{ padding: 20, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Link2 size={18} color="var(--forest)" />
          <h1 style={{ fontSize: 21, margin: 0 }}>
            {data.title || `${mappedListings.length} Shared Listing${mappedListings.length === 1 ? '' : 's'}`}
          </h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          Shared by{' '}
          <strong style={{ color: 'var(--text)' }}>
            {data.sharedBy?.companyName || data.sharedBy?.displayName || 'Verified Partner'}
          </strong>
          {' • '}
          {mappedListings.length} listing{mappedListings.length === 1 ? '' : 's'}
          {data.note ? ` — "${data.note}"` : ''}
        </p>
      </div>

      {/* Reuse our polished DiscoveryCard grid */}
      {mappedListings.length === 0 ? (
        <div className="alliance-card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          No active listings remain in this shared portfolio.
        </div>
      ) : (
        <div className="alliance-discovery-grid">
          {mappedListings.map((listing) => (
            <DiscoveryCard
              key={listing.uuid}
              listing={listing}
              shareToken={token}
              onInspect={trackView}
            />
          ))}
        </div>
      )}
    </div>
  );
}
