'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Building2, MapPin, ShieldCheck, Bookmark } from 'lucide-react';
import { UpwardLogo, useToast } from '@upward/ui';
import { calculateFlexibleRentPlans, formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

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
    city?: string | null;
    state?: string | null;
    bedrooms?: number | null;
    bathrooms?: number | null;
    allowFlexibleRent?: boolean;
    allowedPaymentPlans?: string[];
    coBrokerCommissionRate?: number | null;
    media?: Array<{ publicUrl: string }>;
  }>;
}

export default function SharedCollectionViewerPage() {
  const params = useParams();
  const toast = useToast();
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

  const trackAction = async (eventType: 'LISTING_VIEWED' | 'SAVED', listingUuid: string) => {
    try {
      await request(`/public/alliance/shares/${token}/events`, {
        method: 'POST',
        body: JSON.stringify({ eventType, listingUuid }),
      });
      if (eventType === 'SAVED') {
        toast.success('Saved! The listing manager has been notified.');
      }
    } catch {
      // ignore tracking errors
    }
  };

  if (isLoading) {
    return (
      <div className="alliance-shell__loading">
        <div className="alliance-shell__spinner" />
        <p>Loading shared properties...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <h1>Link Unavailable</h1>
          <p>{error || 'This shared property link is no longer active.'}</p>
        </div>
      </div>
    );
  }

  if (data.requiresAuth && data.preview) {
    return (
      <div className="alliance-shell__unauth">
        <div className="alliance-shell__unauth-card">
          <div className="alliance-shell__brand alliance-shell__brand--centered">
            <UpwardLogo size={30} color="var(--forest)" />
            <span className="alliance-shell__badge">Alliance</span>
          </div>
          <Lock size={28} color="var(--forest)" style={{ margin: '0 auto 12px' }} />
          <h1>{data.preview.title}</h1>
          <p>
            Shared by <strong>{data.preview.sharedBy}</strong> ({data.preview.listingCount} propert
            {data.preview.listingCount === 1 ? 'y' : 'ies'}). Sign in quickly on the web — no app
            download needed — to view full details.
          </p>
          <div className="alliance-shell__unauth-actions">
            <Link href={`/login?next=${encodeURIComponent(`/shared/${token}`)}`} className="btn btn--primary">
              Sign in with Email Code
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <UpwardLogo size={30} color="var(--forest)" />
          <span className="alliance-shell__badge">Alliance Shared Portfolio</span>
        </div>
        {data.viewerVerificationStatus === 'UNVERIFIED' && (
          <Link href="/verify" className="btn btn--primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <ShieldCheck size={15} />
            <span>Verify Account to Co-Broke & Publish</span>
          </Link>
        )}
      </div>

      <div className="alliance-card" style={{ padding: 20, marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, marginBottom: 6 }}>
          {data.title || 'Shared Properties'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          Shared by{' '}
          <strong>
            {data.sharedBy?.companyName || data.sharedBy?.displayName || 'Verified Property Manager'}
          </strong>
          {data.note ? ` — "${data.note}"` : ''}
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
        {(data.listings || []).map((listing) => {
          const breakdown = calculateFlexibleRentPlans(
            listing.price,
            listing.currency,
            listing.allowedPaymentPlans || ['ANNUAL'],
            Boolean(listing.allowFlexibleRent),
          );
          const cover = listing.media?.[0]?.publicUrl;

          return (
            <div key={listing.uuid} className="alliance-card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {cover ? (
                <img src={cover} alt={listing.title} style={{ width: '100%', height: 200, objectFit: 'cover' }} />
              ) : (
                <div style={{ height: 200, background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                  <Building2 size={32} />
                </div>
              )}

              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                <strong style={{ fontSize: 16 }}>{listing.title}</strong>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--forest)' }}>
                  {formatAllianceCurrency(listing.price, listing.currency)}/yr
                </div>

                {process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true' && breakdown.allowFlexibleRent && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {breakdown.options
                      .filter((o) => o.plan !== 'ANNUAL')
                      .map((opt) => (
                        <span
                          key={opt.plan}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: 999,
                            background: '#ecfdf5',
                            color: '#065f46',
                          }}
                        >
                          {opt.formattedInstallment}
                          {opt.periodSuffix}
                        </span>
                      ))}
                  </div>
                )}

                {listing.coBrokerCommissionRate ? (
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#1d4ed8' }}>
                    Co-Broker Split: {listing.coBrokerCommissionRate}%
                  </span>
                ) : null}

                <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={13} />
                  <span>{[listing.city, listing.state].filter(Boolean).join(', ') || 'Location on request'}</span>
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', gap: 8, paddingTop: 10 }}>
                  <Link
                    href={`/discover/${listing.uuid}`}
                    onClick={() => void trackAction('LISTING_VIEWED', listing.uuid)}
                    className="btn btn--primary"
                    style={{ flex: 1, textAlign: 'center', textDecoration: 'none', fontSize: 13 }}
                  >
                    Inspect Listing
                  </Link>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => void trackAction('SAVED', listing.uuid)}
                    title="Save listing"
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '8px 12px' }}
                  >
                    <Bookmark size={15} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
