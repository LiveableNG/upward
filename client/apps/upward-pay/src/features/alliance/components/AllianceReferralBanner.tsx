'use client';

import React from 'react';
import { ShieldCheck, UserCheck } from 'lucide-react';
import type { PublicPmProfile } from '../types/alliance.types';

interface AllianceReferralBannerProps {
  referringPm: PublicPmProfile;
  clientName?: string;
}

export const AllianceReferralBanner: React.FC<AllianceReferralBannerProps> = ({
  referringPm,
}) => {
  return (
    <div
      className="pay-alliance-referral-banner"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 14px',
        borderRadius: '14px',
        background: 'var(--shell-tint, #fbede5)',
        border: '1px solid rgba(217, 119, 87, 0.22)',
        marginBottom: '12px',
      }}
    >
      <div
        className="pay-alliance-referral-banner__icon"
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '50%',
          background: 'var(--skin-primary, var(--clay))',
          color: '#ffffff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <UserCheck size={16} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '13px',
            fontWeight: 700,
            color: 'var(--text)',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Shared by {referringPm.displayName}
          </span>
          <ShieldCheck size={14} style={{ color: '#16a34a', flexShrink: 0 }} />
        </div>
        <p
          style={{
            margin: '2px 0 0',
            fontSize: '12px',
            lineHeight: 1.4,
            color: 'var(--text-secondary)',
          }}
        >
          {referringPm.companyName ? `${referringPm.companyName} · ` : ''}Verified referral protected
        </p>
      </div>
    </div>
  );
};
