'use client';

import React from 'react';
import { FileText, Download } from 'lucide-react';

interface PackageFeeItem {
  label: string;
  category: string;
  amount: number;
}

interface ContractPreviewInfo {
  title: string;
  previewUrl?: string | null;
  excerpt?: string | null;
}

interface StageOnePackagePreviewProps {
  basePrice?: number | null;
  currency?: string;
  intent?: 'RENT' | 'SHORTLET' | 'SALE';
  packageFees?: PackageFeeItem[];
  totalPackageAmount?: number;
  contractPreview?: ContractPreviewInfo | null;
}

function formatMoney(amount?: number | null, currency = 'NGN'): string {
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
  return `${sym}${Math.round(Number(amount || 0)).toLocaleString()}`;
}

export function StageOnePackagePreview({
  basePrice,
  currency = 'NGN',
  intent = 'RENT',
  packageFees = [],
  totalPackageAmount,
  contractPreview,
}: StageOnePackagePreviewProps) {
  const isShortlet = intent === 'SHORTLET';
  const isSale = intent === 'SALE';
  const baseLabel = isShortlet ? 'Per Night' : isSale ? 'Asking Price' : 'Base Rent';
  const headingLabel = isShortlet
    ? 'Stay Fees'
    : isSale
      ? 'Estimated Purchase Breakdown'
      : 'Total Package Breakdown';
  const fees = packageFees.filter((f) => Number(f.amount) > 0);
  const hasFees = fees.length > 0;
  const computedTotal =
    totalPackageAmount ??
    Math.max(0, Number(basePrice || 0)) + fees.reduce((s, f) => s + Number(f.amount || 0), 0);

  if (!hasFees && !contractPreview) {
    return (
      <div
        style={{
          padding: '10px 12px',
          borderRadius: '10px',
          background: 'var(--bg)',
          border: '1px solid var(--border-solid, #e7e5e4)',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          lineHeight: 1.45,
        }}
      >
        No hidden agent fees. Standard move-in charges are itemized clearly before you sign or pay.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
      {hasFees && (
        <div
          style={{
            padding: '12px',
            borderRadius: '10px',
            background: 'var(--bg)',
            border: '1px solid var(--border-solid, #e7e5e4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
            fontSize: '12.5px',
            minWidth: 0,
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--text-muted)',
            }}
          >
            {headingLabel}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '10px',
              color: 'var(--text-secondary)',
              minWidth: 0,
            }}
          >
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {baseLabel}
            </span>
            <strong style={{ color: 'var(--text)', flexShrink: 0 }}>{formatMoney(basePrice, currency)}</strong>
          </div>
          {fees.map((fee, idx) => (
            <div
              key={`${fee.label}-${idx}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '10px',
                color: 'var(--text-secondary)',
                minWidth: 0,
              }}
            >
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{fee.label}</span>
              <strong style={{ color: 'var(--text)', flexShrink: 0 }}>{formatMoney(fee.amount, currency)}</strong>
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '10px',
              paddingTop: '7px',
              marginTop: '2px',
              borderTop: '1px solid var(--border-solid, #e7e5e4)',
              fontSize: '13.5px',
              minWidth: 0,
            }}
          >
            <strong style={{ color: 'var(--text)' }}>Total Package</strong>
            <strong style={{ color: 'var(--skin-primary, var(--clay))', flexShrink: 0 }}>
              {formatMoney(computedTotal, currency)}
            </strong>
          </div>
        </div>
      )}

      {contractPreview && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--bg)',
            border: '1px solid var(--border-solid, #e7e5e4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            minWidth: 0,
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0, flex: 1 }}>
            <FileText size={14} style={{ color: 'var(--clay)', flexShrink: 0, marginTop: '2px' }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--text)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {contractPreview.title}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.35 }}>
                {contractPreview.previewUrl
                  ? 'Ready to download and review'
                  : 'Personalized for your review and PDF download after inquiry'}
              </div>
            </div>
          </div>

          {contractPreview.previewUrl && (
            <a
              href={contractPreview.previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11.5px',
                fontWeight: 700,
                color: 'var(--skin-primary, var(--clay))',
                textDecoration: 'none',
                flexShrink: 0,
                whiteSpace: 'nowrap',
              }}
            >
              <Download size={12} />
              <span>PDF</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
