import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ShieldCheck, UserCheck } from 'lucide-react';
import { MarketingHeader } from '@/components/layout/marketing-header';
import {
  fetchPublicListingDetail,
  fetchReferralContext,
  getAllianceListingMediaList,
} from '@/lib/alliance';
import { WebAllianceGallery } from '@/components/alliance/WebAllianceGallery';
import { WebListingDetailInteractive } from '@/components/alliance/WebListingDetailInteractive';
import '@/styles/web-alliance.css';

interface ListingDetailPageProps {
  params: Promise<{ uuid: string }>;
  searchParams: Promise<{ ref?: string }>;
}

export default async function WebAllianceListingDetailPage({
  params,
  searchParams,
}: ListingDetailPageProps) {
  const { uuid } = await params;
  const { ref: refToken } = await searchParams;

  const listing = await fetchPublicListingDetail(uuid, refToken);
  if (!listing) {
    notFound();
  }

  const referralContext =
    refToken && !refToken.startsWith('agt_') ? await fetchReferralContext(refToken) : null;
  const referringPm = referralContext?.referringPm || listing.referringPm || null;

  const isDistinctReferringPm = Boolean(
    referringPm &&
      ((referringPm.uuid && listing.pm.uuid && referringPm.uuid !== listing.pm.uuid) ||
        (!referringPm.uuid &&
          referringPm.displayName?.trim().toLowerCase() !==
            listing.pm.displayName?.trim().toLowerCase())),
  );

  return (
    <div style={{ background: '#faf9f5', minHeight: '100vh', color: '#141413' }}>
      <MarketingHeader />

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '104px 20px 104px 20px' }}>
        {/* Back Link */}
        <div style={{ marginBottom: 16 }}>
          <Link
            href="/alliance"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              color: '#685c49',
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={16} />
            <span>Back to Apartments</span>
          </Link>
        </div>

        {/* Referral Trust Banner (only when distinct from listing owner) */}
        {isDistinctReferringPm && referringPm && (
          <div
            style={{
              marginBottom: 20,
              padding: '13px 16px',
              borderRadius: 14,
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: '#059669',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <UserCheck size={17} />
              </div>
              <div style={{ fontSize: 13, color: '#065f46' }}>
                {referralContext?.clientName ? `Hi ${referralContext.clientName}, you` : 'You'} were
                referred by <strong>{referringPm.displayName}</strong>
              </div>
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11.5,
                fontWeight: 700,
                color: '#065f46',
              }}
            >
              <ShieldCheck size={14} color="#059669" />
              <span>Verified referral</span>
            </span>
          </div>
        )}

        {/* 5-Photo Desktop Mosaic / Mobile Swipeable Gallery + Photo Tour */}
        <WebAllianceGallery media={getAllianceListingMediaList(listing)} title={listing.title} />

        {/* Editorial Detail, Shortlet Calendar/Amenities/Booking Card & Email-Gated Inquiry Sheet */}
        <WebListingDetailInteractive
          listing={listing}
          refToken={refToken}
          referringPm={referringPm}
          initialClientName={referralContext?.clientName || ''}
          initialClientEmail={referralContext?.clientEmail || ''}
        />
      </main>
    </div>
  );
}
