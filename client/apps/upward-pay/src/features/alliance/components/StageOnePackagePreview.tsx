'use client';

import React, { useState } from 'react';
import { FileText, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { isHtmlContract, sanitizeContractHtml } from '../utils/sanitizeContractHtml';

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
  packageFees = [],
  totalPackageAmount,
  contractPreview,
}: StageOnePackagePreviewProps) {
  const [showExcerpt, setShowExcerpt] = useState(false);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
            Total Package Breakdown
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Base Rent</span>
            <strong style={{ color: 'var(--text)' }}>{formatMoney(basePrice, currency)}</strong>
          </div>
          {fees.map((fee, idx) => (
            <div
              key={`${fee.label}-${idx}`}
              style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}
            >
              <span>{fee.label}</span>
              <strong style={{ color: 'var(--text)' }}>{formatMoney(fee.amount, currency)}</strong>
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: '7px',
              marginTop: '2px',
              borderTop: '1px solid var(--border-solid, #e7e5e4)',
              fontSize: '13.5px',
            }}
          >
            <strong style={{ color: 'var(--text)' }}>Total Package</strong>
            <strong style={{ color: 'var(--skin-primary, var(--clay))' }}>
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
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text)',
                minWidth: 0,
              }}
            >
              <FileText size={14} style={{ color: 'var(--clay)', flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {contractPreview.title}
              </span>
            </span>

            {contractPreview.previewUrl ? (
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
                }}
              >
                <span>Preview</span>
                <ExternalLink size={12} />
              </a>
            ) : contractPreview.excerpt ? (
              <button
                type="button"
                onClick={() => setShowExcerpt((prev) => !prev)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  color: 'var(--skin-primary, var(--clay))',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <span>{showExcerpt ? 'Hide' : 'Preview'}</span>
                {showExcerpt ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            ) : null}
          </div>

          {showExcerpt && contractPreview.excerpt && (
            isHtmlContract(contractPreview.excerpt) ? (
              <div
                style={{
                  fontSize: '11.5px',
                  lineHeight: 1.5,
                  color: 'var(--text-secondary)',
                  paddingTop: '6px',
                  borderTop: '1px solid var(--border-solid, #e7e5e4)',
                  maxHeight: '160px',
                  overflowY: 'auto',
                }}
                dangerouslySetInnerHTML={{
                  __html: sanitizeContractHtml(contractPreview.excerpt),
                }}
              />
            ) : (
              <div
                style={{
                  fontSize: '11.5px',
                  lineHeight: 1.5,
                  color: 'var(--text-secondary)',
                  paddingTop: '6px',
                  borderTop: '1px solid var(--border-solid, #e7e5e4)',
                  maxHeight: '140px',
                  overflowY: 'auto',
                }}
              >
                {contractPreview.excerpt}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
