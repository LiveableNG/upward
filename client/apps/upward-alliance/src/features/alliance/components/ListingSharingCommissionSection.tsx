'use client';

import React from 'react';
import { Info, EyeOff, Users, ShieldCheck } from 'lucide-react';

interface ListingSharingCommissionSectionProps {
  visibility: 'ALLIANCE' | 'PRIVATE';
  onVisibilityChange: (next: 'ALLIANCE' | 'PRIVATE') => void;
  coBrokerCommissionRate: string;
  onCoBrokerRateChange: (next: string) => void;
  subAgentCommissionRate: string;
  onSubAgentRateChange: (next: string) => void;
  price: number;
  intent: 'RENT' | 'SALE';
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
  disabled = false,
}: ListingSharingCommissionSectionProps) {
  const isPublicToNetwork = visibility === 'ALLIANCE';

  const parsedSubAgentRate =
    subAgentCommissionRate.trim() !== '' && Number.isFinite(Number(subAgentCommissionRate))
      ? Number(subAgentCommissionRate)
      : 0;
  const parsedExternalRate =
    coBrokerCommissionRate.trim() !== '' && Number.isFinite(Number(coBrokerCommissionRate))
      ? Number(coBrokerCommissionRate)
      : 5;

  const subAgentPayout = price > 0 ? (price * parsedSubAgentRate) / 100 : 0;
  const externalPayout = price > 0 ? (price * parsedExternalRate) / 100 : 0;

  return (
    <div className="alliance-switch-card">
      {/* 1. Internal Sub-Agents (Automatic & Compulsory Commission) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div className="alliance-switch-row__title">
            <ShieldCheck size={15} color="var(--forest)" />
            <span>Your Sub-Agents (Automatic)</span>
          </div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 999,
              background: 'var(--forest-faint)',
              color: 'var(--forest)',
            }}
          >
            Always shared with your team
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
          <div>
            <label className="bulk-workspace__label">
              <span>Sub-Agent Commission (%) *</span>
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              required
              disabled={disabled}
              value={subAgentCommissionRate}
              onChange={(e) => onSubAgentRateChange(e.target.value)}
              placeholder="e.g. 5"
              className="form-input"
            />
          </div>
          <p className="alliance-switch-row__desc" style={{ margin: '14px 0 0' }}>
            Your approved sub-agents automatically see your published listings. Set the % of the{' '}
            {intent === 'SALE' ? 'sale price' : 'annual rent'} they earn when they close a deal.
          </p>
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--border)' }} />

      {/* 2. External Alliance Network (Optional Toggle Switch) */}
      <div className="alliance-switch-row">
        <div className="alliance-switch-row__text">
          <div className="alliance-switch-row__title">
            {isPublicToNetwork ? (
              <Users size={15} color="var(--forest)" />
            ) : (
              <EyeOff size={15} color="var(--text-muted)" />
            )}
            <span>Open to other agents in the Alliance network</span>
            <span
              className="alliance-info-tip"
              tabIndex={0}
              aria-label="What does opening to the Alliance network mean?"
            >
              <Info size={14} />
              <span className="alliance-info-tip__bubble">
                <strong>ON:</strong> Other verified agents &amp; PMs outside your team can see this
                listing in Discover, bring clients, and earn the external commission below.
                <br />
                <strong>OFF:</strong> Private to your sub-agents and direct house hunters only.
                External agents won&apos;t see it.
              </span>
            </span>
          </div>
          <span className="alliance-switch-row__desc">
            {isPublicToNetwork
              ? 'Public to verified partner agents across Upward Alliance and direct house hunters.'
              : 'Optional — currently private to your sub-agents and direct house hunters only.'}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isPublicToNetwork}
          aria-label="Open to other agents in the Alliance network"
          disabled={disabled}
          className={`alliance-toggle ${isPublicToNetwork ? 'alliance-toggle--on' : ''}`}
          onClick={() => onVisibilityChange(isPublicToNetwork ? 'PRIVATE' : 'ALLIANCE')}
        >
          <span className="alliance-toggle__thumb" />
        </button>
      </div>

      {/* Conditional External Co-Broker Commission */}
      {!isPublicToNetwork ? (
        <div className="alliance-commission-note">
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Only your sub-agents and direct house hunters will see this listing. Turn this switch on
            anytime if you want outside Alliance agents to help market it too.
          </span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
          <div>
            <label className="bulk-workspace__label">
              <span>External Agent Commission (%)</span>
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={disabled}
              value={coBrokerCommissionRate}
              onChange={(e) => onCoBrokerRateChange(e.target.value)}
              placeholder="e.g. 5"
              className="form-input"
            />
          </div>
          <p className="alliance-switch-row__desc" style={{ margin: '14px 0 0' }}>
            What an outside partner agent earns if they bring the paying client (defaults to 5% if
            left blank).
          </p>
        </div>
      )}

      {/* 3. Live Naira Payout Preview */}
      {price > 0 && (
        <div className="alliance-commission-preview">
          <div>
            <strong>Estimated payout at {formatNaira(price)}:</strong>
          </div>
          <div>
            • Your sub-agent closes the deal → Sub-agent earns{' '}
            <strong>
              {formatNaira(subAgentPayout)} ({parsedSubAgentRate}%)
            </strong>
            .
          </div>
          {isPublicToNetwork && (
            <div>
              • External Alliance agent closes the deal → Partner agent earns{' '}
              <strong>
                {formatNaira(externalPayout)} ({parsedExternalRate}%)
              </strong>
              .
            </div>
          )}
        </div>
      )}
    </div>
  );
}
