'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Building2, MapPin, CalendarClock, Smartphone, ArrowRight } from 'lucide-react';
import { calculateFlexibleRentPlans, formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface SharedCollectionData {
  token: string;
  title?: string | null;
  note?: string | null;
  sharedBy?: {
    displayName?: string | null;
    companyName?: string | null;
  };
  listings?: Array<{
    uuid: string;
    title: string;
    description?: string | null;
    price: number;
    currency: string;
    intent?: 'RENT' | 'SALE';
    coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED' | null;
    coBrokerCommissionRate?: number | null;
    subAgentCommissionRate?: number | null;
    applicableCommissionFee?: number | null;
    referralShareToken?: string | null;
    includeCommissionInTotal?: boolean;
    city?: string | null;
    state?: string | null;
    bedrooms?: number | null;
    bathrooms?: number | null;
    allowFlexibleRent?: boolean;
    allowedPaymentPlans?: string[];
    media?: Array<{ publicUrl: string }>;
  }>;
}

export function SharedTenantCollectionClient() {
  const params = useParams();
  const token = params?.token as string;

  const [data, setData] = useState<SharedCollectionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || token === 'placeholder') {
      setIsLoading(false);
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await request<{ data: SharedCollectionData }>(`/public/alliance/shares/${token}`);
        if (active) setData(res.data);
      } catch (err: any) {
        if (active) setError(err?.message || 'This shared property link is no longer available.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  const trackView = (listingUuid: string) => {
    if (!token) return;
    void request(`/public/alliance/shares/${token}/events`, {
      method: 'POST',
      body: JSON.stringify({
        eventType: 'LISTING_VIEWED',
        listingUuid,
      }),
    }).catch(() => undefined);
  };

  if (isLoading) {
    return (
      <div style={{ maxWidth: 960, margin: '60px auto', padding: '0 20px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Loading shared properties...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ maxWidth: 540, margin: '80px auto', padding: 24, textAlign: 'center' }}>
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Shared Link Unavailable</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>
          {error || 'We could not find this property collection.'}
        </p>
        <Link href="/alliance" className="btn btn-primary">
          Browse All Listings
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '28px 20px 64px' }}>
      <div style={{ marginBottom: 24 }}>
        <span
          style={{
            display: 'inline-block',
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            padding: '4px 10px',
            borderRadius: 999,
            background: '#ecfdf5',
            color: '#065f46',
            marginBottom: 10,
          }}
        >
          Shared via Upward Alliance
        </span>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>{data.title || 'Recommended Properties For You'}</h1>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: 0 }}>
          Curated by{' '}
          <strong>{data.sharedBy?.companyName || data.sharedBy?.displayName || 'Your Property Manager'}</strong>
          {data.note ? ` — "${data.note}"` : ''}
        </p>
      </div>

      {/* Rent Support App Download Notice (On hold pending Imperial Banking terms) */}
      {process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true' && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: '#fff7ed',
            border: '1px solid #fed7aa',
            marginBottom: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: 13,
            color: '#9a3412',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Smartphone size={18} />
            <span>
              <strong>Flexible Quarterly & Biannual Rent:</strong> Download the Upward Pay app and
              complete your profile to apply for Rent Support loans on eligible units.
            </span>
          </div>
          <Link href="/signup" style={{ fontWeight: 700, color: '#9a3412', textDecoration: 'underline' }}>
            Get Started on Upward Pay
          </Link>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
        {(data.listings || []).map((listing) => {
          const breakdown = calculateFlexibleRentPlans(
            listing.price,
            listing.currency,
            listing.allowedPaymentPlans || ['ANNUAL'],
            Boolean(listing.allowFlexibleRent),
          );
          const cover = listing.media?.[0]?.publicUrl;

          return (
            <div
              key={listing.uuid}
              style={{
                borderRadius: 14,
                border: '1px solid var(--border, #e2e8f0)',
                background: 'var(--surface, #ffffff)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {cover ? (
                <img src={cover} alt={listing.title} style={{ width: '100%', height: 200, objectFit: 'cover' }} />
              ) : (
                <div
                  style={{
                    height: 200,
                    background: '#f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#64748b',
                  }}
                >
                  <Building2 size={32} />
                </div>
              )}

              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                <strong style={{ fontSize: 16 }}>{listing.title}</strong>
                {(() => {
                  const agentFee =
                    listing.applicableCommissionFee !== undefined &&
                    listing.applicableCommissionFee !== null
                      ? Math.round(Number(listing.applicableCommissionFee))
                      : (() => {
                          const rawFee =
                            listing.coBrokerCommissionRate ?? listing.subAgentCommissionRate ?? 0;
                          if (rawFee <= 0) return 0;
                          return listing.coBrokerCommissionType === 'PERCENTAGE'
                            ? Math.round((listing.price * rawFee) / 100)
                            : Math.round(rawFee);
                        })();
                  const showTotal =
                    agentFee > 0 && listing.includeCommissionInTotal !== false && listing.price > 0;
                  if (showTotal) {
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>
                          {formatAllianceCurrency(listing.price + agentFee, listing.currency)}
                          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>
                            {' '}
                            total package
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {formatAllianceCurrency(listing.price, listing.currency)}{' '}
                          {listing.intent === 'SALE' ? 'price' : 'rent'} +{' '}
                          {formatAllianceCurrency(agentFee, listing.currency)} one-time agent fee
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div style={{ fontSize: 18, fontWeight: 700 }}>
                      {formatAllianceCurrency(listing.price, listing.currency)}
                      {listing.intent !== 'SALE' && (
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>
                          {' '}
                          / yr
                        </span>
                      )}
                    </div>
                  );
                })()}

                {process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true' && breakdown.allowFlexibleRent && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {breakdown.options
                        .filter((o) => o.plan !== 'ANNUAL')
                        .map((opt) => (
                          <span
                            key={opt.plan}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '3px 9px',
                              borderRadius: 999,
                              background: '#ecfdf5',
                              color: '#065f46',
                            }}
                          >
                            <CalendarClock size={12} />
                            {opt.formattedInstallment}
                            {opt.periodSuffix}
                          </span>
                        ))}
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {breakdown.tenantDisclosure}
                    </span>
                  </div>
                )}

                <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={13} />
                  <span>{[listing.city, listing.state].filter(Boolean).join(', ') || 'Location on request'}</span>
                </div>

                <Link
                  href={
                    listing.referralShareToken
                      ? `/alliance/${listing.uuid}?ref=${encodeURIComponent(listing.referralShareToken)}`
                      : `/alliance/${listing.uuid}`
                  }
                  onClick={() => trackView(listing.uuid)}
                  style={{
                    marginTop: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'var(--clay, #b45309)',
                    color: '#ffffff',
                    textDecoration: 'none',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <span>View Details & Express Interest</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
