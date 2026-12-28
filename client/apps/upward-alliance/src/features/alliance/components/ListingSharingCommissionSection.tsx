'use client';

import React from 'react';
import { Info } from 'lucide-react';

interface ListingSharingCommissionSectionProps {
  visibility: 'ALLIANCE' | 'PRIVATE';
  onVisibilityChange: (next: 'ALLIANCE' | 'PRIVATE') => void;
  coBrokerCommissionRate: string;
  onCoBrokerRateChange: (next: string) => void;
  subAgentCommissionRate: string;
  onSubAgentRateChange: (next: string) => void;
  includeCommissionInTotal?: boolean;
  onIncludeCommissionInTotalChange?: (next: boolean) => void;
  price: number;
  intent: 'RENT' | 'SALE';
  isSubAgent?: boolean;
  principalName?: string | null;
  disabled?: boolean;
}

function formatNaira(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₦0';
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function ListingSharingCommissionSection({
  visibility,
  onVisibilityChange,
  coBrokerCommissionRate,
  onCoBrokerRateChange,
  subAgentCommissionRate,
  onSubAgentRateChange,
  price,
  intent,
  isSubAgent = false,
  principalName,
  disabled = false,
}: ListingSharingCommissionSectionProps) {
  const isPublicToNetwork = visibility === 'ALLIANCE';
  const agencyLabel = principalName || 'your agency';

  const subAgentFee =
    subAgentCommissionRate.trim() !== '' && Number.isFinite(Number(subAgentCommissionRate))
      ? Math.max(0, Number(subAgentCommissionRate))
      : 0;
  const externalFee =
    isPublicToNetwork &&
    coBrokerCommissionRate.trim() !== '' &&
    Number.isFinite(Number(coBrokerCommissionRate))
      ? Math.max(0, Number(coBrokerCommissionRate))
      : 0;

  const hasAnyPositiveFee = subAgentFee > 0 || externalFee > 0;
  const baseLabel = intent === 'SALE' ? 'sale price' : 'first rent';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 1. Internal Team Commission */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 650, color: 'var(--dark)' }}>
            {isSubAgent ? 'Agency team commission' : 'Sub-agent commission'}
          </span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {isSubAgent ? `Shared with ${agencyLabel}` : 'Always shared with your team'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
            alignItems: 'start',
          }}
        >
          <div className="ds-field">
            <label className="ds-label">
              {isSubAgent ? 'One-Time Commission (₦) *' : 'Sub-Agent One-Time Fee (₦) *'}
            </label>
            <input
              type="number"
              min={0}
              step="1000"
              required
              disabled={disabled}
              value={subAgentCommissionRate}
              onChange={(e) => onSubAgentRateChange(e.target.value)}
              placeholder="e.g. 20000 (or 0)"
              className="form-input"
            />
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5, margin: '22px 0 0' }}>
            Paid once from the {baseLabel} at settlement. Never added as a separate fee to tenants.
          </p>
        </div>
      </div>

      {/* 2. External Alliance Network Switch */}
      <div
        style={{
          borderTop: '1px solid var(--border)',
          paddingTop: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div className="alliance-switch-row" style={{ alignItems: 'center' }}>
          <div className="alliance-switch-row__text">
            <div className="alliance-switch-row__title">
              <span>Share with external Alliance agents</span>
              <span
                className="alliance-info-tip"
                tabIndex={0}
                aria-label="What does sharing with external agents mean?"
              >
                <Info size={14} />
                <span className="alliance-info-tip__bubble">
                  <strong>ON:</strong> Verified agents outside your team can discover and refer this listing.
                  <br />
                  <strong>OFF:</strong> Visible only to your team and direct house hunters.
                </span>
              </span>
            </div>
            <span className="alliance-switch-row__desc">
              {isPublicToNetwork
                ? 'Visible in Discover to verified partner agents.'
                : 'Private to your team and direct house hunters.'}
            </span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isPublicToNetwork}
            aria-label="Share with external Alliance agents"
            disabled={disabled}
            className={`alliance-toggle ${isPublicToNetwork ? 'alliance-toggle--on' : ''}`}
            onClick={() => onVisibilityChange(isPublicToNetwork ? 'PRIVATE' : 'ALLIANCE')}
          >
            <span className="alliance-toggle__thumb" />
          </button>
        </div>

        {isPublicToNetwork && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 14,
              alignItems: 'start',
            }}
          >
            <div className="ds-field">
              <label className="ds-label">External Agent One-Time Fee (₦)</label>
              <input
                type="number"
                min={0}
                step="1000"
                disabled={disabled}
                value={coBrokerCommissionRate}
                onChange={(e) => onCoBrokerRateChange(e.target.value)}
                placeholder="e.g. 20000 (or 0)"
                className="form-input"
              />
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5, margin: '22px 0 0' }}>
              Deducted privately from the {baseLabel} when an outside agent closes the deal.
            </p>
          </div>
        )}
      </div>

      {/* 3. Subtle Plain-Text Summary */}
      {price > 0 && (
        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 12,
            fontSize: 12.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.55,
          }}
        >
          {!hasAnyPositiveFee ? (
            <span>
              Tenants see <strong>{formatNaira(price)}</strong> with no agent commission deducted.
            </span>
          ) : (
            <span>
              Tenants always see <strong>{formatNaira(price)}</strong>.{' '}
              {subAgentFee > 0 ? `Team earns ${formatNaira(subAgentFee)}. ` : ''}
              {isPublicToNetwork && externalFee > 0
                ? `External agent earns ${formatNaira(externalFee)}.`
                : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
