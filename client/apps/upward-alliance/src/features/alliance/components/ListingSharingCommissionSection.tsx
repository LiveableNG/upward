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
  intent: 'RENT' | 'SHORTLET' | 'SALE';
  isSubAgent?: boolean;
  hideSubAgentFee?: boolean;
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
  hideSubAgentFee = false,
  principalName,
  disabled = false,
}: ListingSharingCommissionSectionProps) {
  const isPublicToNetwork = visibility === 'ALLIANCE';
  const baseLabel =
    intent === 'SALE'
      ? 'sale price'
      : intent === 'SHORTLET'
        ? 'each booking'
        : 'first rent';

  const subAgentFee =
    !hideSubAgentFee &&
    subAgentCommissionRate.trim() !== '' &&
    Number.isFinite(Number(subAgentCommissionRate))
      ? Math.max(0, Number(subAgentCommissionRate))
      : 0;
  const externalFee =
    isPublicToNetwork &&
    coBrokerCommissionRate.trim() !== '' &&
    Number.isFinite(Number(coBrokerCommissionRate))
      ? Math.max(0, Number(coBrokerCommissionRate))
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* External sharing toggle row */}
      <div className="alliance-switch-row" style={{ alignItems: 'center' }}>
        <div className="alliance-switch-row__title" style={{ fontWeight: 500, fontSize: 13.5 }}>
          <span>Share with external agents</span>
          <span
            className="alliance-info-tip"
            tabIndex={0}
            aria-label="About sharing with external agents"
          >
            <Info size={13} />
            <span className="alliance-info-tip__bubble">
              {hideSubAgentFee
                ? 'When ON, verified Alliance agents can discover and refer this listing.'
                : isSubAgent
                  ? `When ON, verified agents outside ${principalName || 'your agency'} can discover and refer this listing.`
                  : 'When ON, verified agents outside your team can discover and refer this listing.'}
            </span>
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isPublicToNetwork}
          aria-label="Share with external agents"
          disabled={disabled}
          className={`alliance-toggle ${isPublicToNetwork ? 'alliance-toggle--on' : ''}`}
          onClick={() => onVisibilityChange(isPublicToNetwork ? 'PRIVATE' : 'ALLIANCE')}
        >
          <span className="alliance-toggle__thumb" />
        </button>
      </div>

      {/* Compact side-by-side commission inputs */}
      {(!hideSubAgentFee || isPublicToNetwork) && (
        <div
          className={!hideSubAgentFee && isPublicToNetwork ? 'ds-grid-equal' : undefined}
          style={hideSubAgentFee || !isPublicToNetwork ? { maxWidth: 280 } : undefined}
        >
          {!hideSubAgentFee && (
            <div className="ds-field">
              <label className="ds-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>Team fee (₦)</span>
                <span className="alliance-info-tip" tabIndex={0} aria-label="About team fee">
                  <Info size={12} />
                  <span className="alliance-info-tip__bubble">
                    One-time fee paid to your sub-agent from {baseLabel} at settlement. Never shown to tenants.
                  </span>
                </span>
              </label>
              <input
                type="number"
                min={0}
                step="1000"
                required
                disabled={disabled}
                value={subAgentCommissionRate}
                onChange={(e) => onSubAgentRateChange(e.target.value)}
                placeholder="0"
                className="form-input"
              />
            </div>
          )}

          {isPublicToNetwork && (
            <div className="ds-field">
              <label className="ds-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span>External agent fee (₦)</span>
                <span className="alliance-info-tip" tabIndex={0} aria-label="About external agent fee">
                  <Info size={12} />
                  <span className="alliance-info-tip__bubble">
                    One-time fee paid to an outside Alliance agent from {baseLabel} at settlement.
                  </span>
                </span>
              </label>
              <input
                type="number"
                min={0}
                step="1000"
                disabled={disabled}
                value={coBrokerCommissionRate}
                onChange={(e) => onCoBrokerRateChange(e.target.value)}
                placeholder="0"
                className="form-input"
              />
            </div>
          )}
        </div>
      )}

      {/* Quiet 1-line summary */}
      {price > 0 && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Tenants pay {formatNaira(price)}.
          {subAgentFee > 0 || externalFee > 0
            ? ' Commission is deducted privately at settlement.'
            : ' No agent fee set.'}
        </div>
      )}
    </div>
  );
}
