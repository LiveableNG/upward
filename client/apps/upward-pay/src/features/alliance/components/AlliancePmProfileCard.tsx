'use client';

import React from 'react';
import { ShieldCheck, Star, Building2 } from 'lucide-react';
import type { PublicPmProfile, PublicRatingSummary } from '../types/alliance.types';

interface AlliancePmProfileCardProps {
  pm: PublicPmProfile;
  ratingSummary?: PublicRatingSummary;
  roleLabel?: string;
  compact?: boolean;
}

export const AlliancePmProfileCard: React.FC<AlliancePmProfileCardProps> = ({
  pm,
  ratingSummary,
  roleLabel = 'Managed by',
  compact = false,
}) => {
  const qualifications = pm.qualifications || [];
  const hasQualifications = qualifications.length > 0;
  const ratingScore = ratingSummary?.averageScore;
  const totalRatings = ratingSummary?.totalRatings || 0;

  const metaParts: string[] = [];
  if (pm.pmTitle) metaParts.push(pm.pmTitle);
  for (const q of qualifications.slice(0, 2)) {
    if (q.title) metaParts.push(q.title);
  }
  const subtitle = metaParts.join(' · ');

  return (
    <div
      className={`pay-alliance-pm-row ${compact ? 'pay-alliance-pm-row--compact' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? '4px' : '8px',
        padding: compact ? '2px 0' : '4px 0',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          minWidth: 0,
        }}
      >
        <div
          style={{
            width: compact ? '36px' : '42px',
            height: compact ? '36px' : '42px',
            borderRadius: '50%',
            background: 'rgba(217, 119, 87, 0.1)',
            color: 'var(--clay, #d97757)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Building2 size={compact ? 16 : 18} />
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                minWidth: 0,
                fontSize: compact ? '13.5px' : '15px',
                fontWeight: 700,
                color: 'var(--text, #141413)',
                lineHeight: 1.3,
              }}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {roleLabel} {pm.displayName}
              </span>
              {hasQualifications && (
                <span title="Verified Partner" style={{ display: 'inline-flex', flexShrink: 0 }}>
                  <ShieldCheck size={14} style={{ color: '#16a34a' }} />
                </span>
              )}
            </div>

            {totalRatings > 0 && ratingScore ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  color: 'var(--text, #141413)',
                  flexShrink: 0,
                }}
              >
                <Star size={12} style={{ fill: 'currentColor' }} />
                <span>{ratingScore.toFixed(1)}</span>
                <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                  ({totalRatings})
                </span>
              </span>
            ) : null}
          </div>

          {subtitle && (
            <p
              style={{
                margin: '2px 0 0',
                fontSize: '12.5px',
                color: 'var(--text-muted, #6b7280)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {!compact && pm.bio && (
        <p
          style={{
            margin: 0,
            paddingLeft: '54px',
            fontSize: '13px',
            lineHeight: 1.5,
            color: 'var(--text-secondary, #4a4642)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {pm.bio}
        </p>
      )}
    </div>
  );
};
