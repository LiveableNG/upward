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
  includeCommissionInTotal: boolean;
  onIncludeCommissionInTotalChange: (next: boolean) => void;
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
  includeCommissionInTotal,
  onIncludeCommissionInTotalChange,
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
    <div className="alliance-switch-card">
      {/* 1. Internal Sub-Agents (Automatic & Compulsory One-Time Fixed Fee) */}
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
            <span>{isSubAgent ? 'Agency Sharing (Automatic)' : 'Your Sub-Agents (Automatic)'}</span>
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
            {isSubAgent ? `Shared with ${agencyLabel} & team` : 'Always shared with your team'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div>
            <label className="bulk-workspace__label">
              <span>{isSubAgent ? 'Commission Fee (₦) *' : 'Sub-Agent One-Time Fee (₦) *'}</span>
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
          <p className="alliance-switch-row__desc" style={{ margin: '14px 0 0' }}>
            {isSubAgent ? (
              <>
                This listing is automatically shared with <strong>{agencyLabel}</strong> and fellow
                sub-agents on your team. Set a <strong>one-time fixed fee</strong> earned on the
                client&apos;s {baseLabel} (not recurring). Enter <strong>0</strong> if no fee
                applies.
              </>
            ) : (
              <>
                Your approved sub-agents automatically see your published listings. Set a{' '}
                <strong>one-time fixed fee</strong> they earn on the client&apos;s {baseLabel} (not
                recurring). Enter <strong>0</strong> if no fee applies.
              </>
            )}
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
                listing in Discover, see the rent and one-time fee breakdown, and share it with
                their clients.
                <br />
                <strong>OFF:</strong>{' '}
                {isSubAgent
                  ? `Visible to ${agencyLabel}, fellow sub-agents on your team, and direct house hunters only.`
                  : 'Private to your sub-agents and direct house hunters only.'}
              </span>
            </span>
          </div>
          <span className="alliance-switch-row__desc">
            {isPublicToNetwork
              ? 'Public to verified partner agents across Upward Alliance and direct house hunters.'
              : isSubAgent
                ? `Optional — currently visible to ${agencyLabel}, fellow sub-agents, and direct house hunters only.`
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

      {/* Conditional External Co-Broker Fixed One-Time Fee */}
      {!isPublicToNetwork ? (
        <div className="alliance-commission-note">
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {isSubAgent
              ? `Only ${agencyLabel}, fellow sub-agents on your team, and direct house hunters will see this listing. Turn this switch on anytime to let outside Alliance agents market it too.`
              : 'Only your sub-agents and direct house hunters will see this listing. Turn this switch on anytime to let outside Alliance agents market it too.'}
          </span>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div>
            <label className="bulk-workspace__label">
              <span>External Agent One-Time Fee (₦)</span>
            </label>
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
          <p className="alliance-switch-row__desc" style={{ margin: '14px 0 0' }}>
            One-time fixed fee an outside partner agent earns on the client&apos;s {baseLabel}.
            Shown clearly in Discover so agents know what they earn.
          </p>
        </div>
      )}

      {/* 3. Include Agent Fee in Client's Total First Payment (only shown when a fee > 0 is set) */}
      {hasAnyPositiveFee && (
        <>
          <div style={{ borderTop: '1px solid var(--border)' }} />

          <div className="alliance-switch-row">
            <div className="alliance-switch-row__text">
              <div className="alliance-switch-row__title">
                <span>Add agent fee to client&apos;s total package</span>
                <span
                  className="alliance-info-tip"
                  tabIndex={0}
                  aria-label="How does adding the agent fee to the first payment work?"
                >
                  <Info size={14} />
                  <span className="alliance-info-tip__bubble">
                    <strong>ON:</strong> Direct visitors see your base {baseLabel}, while clients
                    referred by an agent see the total package ({baseLabel} + one-time agent fee).
                    <br />
                    <strong>OFF:</strong> All clients see the base {baseLabel}, and you cover the
                    one-time agent fee from what you receive.
                  </span>
                </span>
              </div>
              <span className="alliance-switch-row__desc">
                {includeCommissionInTotal
                  ? 'Agent-referred clients see the breakdown (base rent + one-time agent fee).'
                  : 'All clients see the base price only — you absorb the one-time agent fee.'}
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={includeCommissionInTotal}
              aria-label="Add agent fee to client's total first payment"
              disabled={disabled}
              className={`alliance-toggle ${includeCommissionInTotal ? 'alliance-toggle--on' : ''}`}
              onClick={() => onIncludeCommissionInTotalChange(!includeCommissionInTotal)}
            >
              <span className="alliance-toggle__thumb" />
            </button>
          </div>
        </>
      )}

      {/* 4. Live Naira Client & Agent Preview */}
      {price > 0 && (
        <div className="alliance-commission-preview">
          {!hasAnyPositiveFee ? (
            <div>
              <strong>Client view:</strong> No agent fee set (₦0) — all visitors and referred
              clients see <strong>{formatNaira(price)}</strong> with no extra fee breakdown.
            </div>
          ) : (
            <>
              <div>
                <strong>What clients see:</strong> Direct visitors see{' '}
                <strong>{formatNaira(price)}</strong>.
              </div>
              {subAgentFee > 0 && (
                <div>
                  • {isSubAgent ? `Via ${agencyLabel} team` : 'Via your sub-agent'} →{' '}
                  {includeCommissionInTotal ? (
                    <>
                      Total package{' '}
                      <strong>{formatNaira(price + subAgentFee)}</strong> ({formatNaira(price)} +{' '}
                      {formatNaira(subAgentFee)} one-time fee)
                    </>
                  ) : (
                    <>
                      Client pays <strong>{formatNaira(price)}</strong> (
                      {isSubAgent ? 'agency agent earns' : 'sub-agent earns'}{' '}
                      <strong>{formatNaira(subAgentFee)}</strong> one-time)
                    </>
                  )}
                  .
                </div>
              )}
              {isPublicToNetwork && externalFee > 0 && (
                <div>
                  • Via external Alliance agent →{' '}
                  {includeCommissionInTotal ? (
                    <>
                      Total package{' '}
                      <strong>{formatNaira(price + externalFee)}</strong> ({formatNaira(price)} +{' '}
                      {formatNaira(externalFee)} one-time fee)
                    </>
                  ) : (
                    <>
                      Client pays <strong>{formatNaira(price)}</strong> (partner agent earns{' '}
                      <strong>{formatNaira(externalFee)}</strong> one-time)
                    </>
                  )}
                  .
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
