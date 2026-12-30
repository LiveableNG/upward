'use client';

import React, { useEffect, useState } from 'react';
import {
  FileText,
  Lock,
  Plus,
  Trash2,
  ShieldCheck,
  Award,
  CheckCircle2,
  Send,
  AlertCircle,
  ExternalLink,
  Eye,
} from 'lucide-react';
import { Modal, FormSelect, useToast } from '@upward/ui';
import { formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface OfferContextData {
  referralUuid: string;
  stage: string;
  status: string;
  listingTitle: string;
  currency: string;
  lockedBaseRent: number;
  lockedCommissionAmount: number;
  canCreateOffer: boolean;
  canCreateTemplate: boolean;
  principalSource?: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  isExternalAgentLead: boolean;
  tenantVetting: {
    displayName: string;
    email?: string | null;
    phone?: string | null;
    contactsRevealed: boolean;
    upwardScore?: number | null;
    scoreTier?: string | null;
    isVerifiedUser: boolean;
  };
  availableTemplates: Array<{
    id: number;
    uuid: string;
    name: string;
    type: string;
    content?: string | null;
    previewUrl?: string | null;
  }>;
  listingPackageFees?: Array<{
    label: string;
    category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';
    amount: number;
  }>;
  listingDocumentTemplateId?: number | null;
  latestOffer?: {
    uuid: string;
    status: string;
    totalPackageAmount: number;
    baseRent: number;
    commissionAmount: number;
    documentTemplateId?: number | null;
    moveInDate?: string | null;
    tenancyDurationMonths?: number | null;
    notes?: string | null;
    contractTitle?: string | null;
    contractContent?: string | null;
    contractPreviewUrl?: string | null;
    signedByName?: string | null;
    signedSignatureData?: string | null;
    signedAt?: string | null;
    paidAt?: string | null;
    paymentReference?: string | null;
    items: Array<{ id: number; label: string; category: string; amount: number; isLocked: boolean }>;
  } | null;
}

interface CustomFeeRow {
  id: string;
  label: string;
  category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';
  amount: string;
}

interface TotalPackageOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  referralUuid: string | null;
  onOfferSent?: () => void;
}

const FEE_PRESETS: Array<{ label: string; category: CustomFeeRow['category'] }> = [
  { label: 'Service Charge', category: 'SERVICE_CHARGE' },
  { label: 'Caution / Security Deposit', category: 'CAUTION' },
  { label: 'Legal / Agreement Fee', category: 'LEGAL' },
  { label: 'Other Fee', category: 'OTHER' },
];

export function TotalPackageOfferModal({
  isOpen,
  onClose,
  referralUuid,
  onOfferSent,
}: TotalPackageOfferModalProps) {
  const toast = useToast();
  const [context, setContext] = useState<OfferContextData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  const [customFees, setCustomFees] = useState<CustomFeeRow[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [moveInDate, setMoveInDate] = useState<string>('');
  const [tenancyDurationMonths, setTenancyDurationMonths] = useState<string>('12');
  const [notes, setNotes] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');

  // Quick-create template (non-Upward-PM Principals)
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplContent, setNewTplContent] = useState('');
  const [isSavingTpl, setIsSavingTpl] = useState(false);

  const loadContext = async () => {
    if (!referralUuid) return;
    setIsLoading(true);
    try {
      const res = await request<{ data: OfferContextData }>(
        `/pm/alliance/referrals/${referralUuid}/offer-context`,
      );
      setContext(res.data);
      const latest = res.data?.latestOffer;
      const defaultTplId = latest?.documentTemplateId
        ? String(latest.documentTemplateId)
        : res.data?.listingDocumentTemplateId
          ? String(res.data.listingDocumentTemplateId)
          : res.data?.availableTemplates?.length
            ? String(res.data.availableTemplates[0].id)
            : '';
      setSelectedTemplateId(defaultTplId);

      // Pre-populate custom fees from latestOffer, else fall back to upfront listing packageFees
      const existingCustom: CustomFeeRow[] = latest?.items?.length
        ? latest.items
            .filter((i) => !i.isLocked && i.category !== 'RENT' && i.category !== 'COMMISSION')
            .map((i) => ({
              id: String(i.id),
              label: i.label,
              category: (['SERVICE_CHARGE', 'CAUTION', 'LEGAL', 'OTHER'].includes(i.category)
                ? i.category
                : 'OTHER') as CustomFeeRow['category'],
              amount: String(i.amount),
            }))
        : (res.data?.listingPackageFees || []).map((f, idx) => ({
            id: `listing-fee-${idx}`,
            label: f.label,
            category: f.category,
            amount: String(f.amount),
          }));
      const existingNotes = latest?.notes || '';
      const todayIso = new Date().toISOString().slice(0, 10);
      const existingMoveIn = latest?.moveInDate
        ? new Date(latest.moveInDate).toISOString().slice(0, 10)
        : todayIso;
      const existingDuration = String(latest?.tenancyDurationMonths || 12);
      setCustomFees(existingCustom);
      setNotes(existingNotes);
      setMoveInDate(existingMoveIn);
      setTenancyDurationMonths(existingDuration);
      setInitialSnapshot(
        JSON.stringify({
          fees: existingCustom.map((f) => ({
            label: f.label.trim(),
            category: f.category,
            amount: Number(f.amount) || 0,
          })),
          tpl: defaultTplId,
          moveInDate: existingMoveIn,
          duration: existingDuration,
          notes: existingNotes.trim(),
        }),
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load Total Package details');
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && referralUuid) {
      setCustomFees([]);
      setNotes('');
      setShowNewTemplate(false);
      void loadContext();
    }
  }, [isOpen, referralUuid]);

  const addFeeRow = (preset: { label: string; category: CustomFeeRow['category'] }) => {
    setCustomFees((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        label: preset.label,
        category: preset.category,
        amount: '',
      },
    ]);
  };

  const updateFeeRow = (id: string, patch: Partial<CustomFeeRow>) => {
    setCustomFees((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeFeeRow = (id: string) => {
    setCustomFees((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveTemplate = async () => {
    if (!newTplName.trim() || !newTplContent.trim()) {
      toast.error('Enter both a template name and contract text');
      return;
    }
    setIsSavingTpl(true);
    try {
      const res = await request<{ data: { id: number; name: string } }>('/pm/alliance/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: newTplName.trim(),
          content: newTplContent.trim(),
          type: 'LEASE_AGREEMENT',
        }),
      });
      toast.success('Contract template saved');
      setSelectedTemplateId(String(res.data.id));
      setNewTplName('');
      setNewTplContent('');
      setShowNewTemplate(false);
      await loadContext();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create template');
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleOpenTemplatePreview = () => {
    const selectedTpl = context?.availableTemplates.find(
      (t) => String(t.id) === selectedTemplateId,
    );
    if (!selectedTpl) return;
    if (selectedTpl.previewUrl) {
      window.open(selectedTpl.previewUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (selectedTpl.content) {
      const blob = new Blob([selectedTpl.content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  };

  const otherFeesTotal = customFees.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalPackage = (context?.lockedBaseRent || 0) + otherFeesTotal;

  const latestStatus = context?.latestOffer?.status;
  const isOfferPaid = latestStatus === 'PAID';
  const hasSentOrSignedOffer = latestStatus === 'SENT' || latestStatus === 'SIGNED';
  const currentSnapshot = JSON.stringify({
    fees: customFees
      .filter((f) => f.label.trim() && Number(f.amount) > 0)
      .map((f) => ({
        label: f.label.trim(),
        category: f.category,
        amount: Number(f.amount) || 0,
      })),
    tpl: selectedTemplateId,
    moveInDate,
    duration: tenancyDurationMonths,
    notes: notes.trim(),
  });
  const hasChanges = !initialSnapshot || currentSnapshot !== initialSnapshot;
  const isSubmitDisabled =
    isSubmitting || !moveInDate || (hasSentOrSignedOffer && !hasChanges);

  const handleSendOffer = async () => {
    if (!referralUuid || !context) return;
    if (!moveInDate) {
      toast.error('Please select a Move-In / Tenancy Start Date');
      return;
    }
    setIsSubmitting(true);
    try {
      await request(`/pm/alliance/referrals/${referralUuid}/offer`, {
        method: 'POST',
        body: JSON.stringify({
          items: customFees
            .filter((f) => f.label.trim() && Number(f.amount) > 0)
            .map((f) => ({
              label: f.label.trim(),
              category: f.category,
              amount: Number(f.amount),
            })),
          documentTemplateId: selectedTemplateId ? Number(selectedTemplateId) : undefined,
          moveInDate: moveInDate || undefined,
          tenancyDurationMonths: Number(tenancyDurationMonths) || 12,
          notes: notes.trim() || undefined,
        }),
      });
      toast.success('Total Package offer sent to tenant!');
      onOfferSent?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send Total Package offer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprovePending = async () => {
    if (!referralUuid) return;
    setIsApproving(true);
    try {
      await request(`/pm/alliance/referrals/${referralUuid}/offers/approve`, {
        method: 'POST',
      });
      toast.success('Approved! Sign & Pay is now unlocked for the prospect.');
      await loadContext();
      onOfferSent?.();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve offer');
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Total Package & Contract"
      subtitle={context?.listingTitle || 'Loading lead details...'}
      icon={FileText}
      maxWidth={640}
      footer={
        context?.canCreateOffer && !isOfferPaid ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Package</div>
              <strong style={{ fontSize: 17, color: 'var(--forest)' }}>
                {formatAllianceCurrency(totalPackage, context.currency)}
              </strong>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn--secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--primary"
                disabled={isSubmitDisabled}
                onClick={() => void handleSendOffer()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  ...(isSubmitDisabled ? { opacity: 0.42, cursor: 'not-allowed' } : {}),
                }}
              >
                <Send size={14} />
                <span>
                  {isSubmitting
                    ? hasSentOrSignedOffer
                      ? 'Updating...'
                      : 'Sending...'
                    : hasSentOrSignedOffer
                      ? 'Edit Total Package'
                      : 'Send Total Package'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Close
            </button>
          </div>
        )
      }
    >
      {isLoading || !context ? (
        <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
          Loading tenant profile &amp; contract templates...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {context.latestOffer?.status === 'PENDING_APPROVAL' && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                background: 'var(--forest-faint)',
                border: '1px solid rgba(22, 101, 52, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--forest)' }}>
                  Auto-prepared offer awaiting approval
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.45 }}>
                  The prospect can preview their fees and contract right now. Approve after inspection/vetting to unlock Sign &amp; Pay.
                </div>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                disabled={isApproving}
                onClick={() => void handleApprovePending()}
                style={{
                  height: 36,
                  padding: '0 16px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  whiteSpace: 'nowrap',
                }}
              >
                <CheckCircle2 size={14} />
                <span>{isApproving ? 'Approving...' : 'Approve & Unlock Sign & Pay'}</span>
              </button>
            </div>
          )}

          {/* Tenant Vetting Card (Upward Score + Anti-Stealing Masked Contact) */}
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 14 }}>{context.tenantVetting.displayName}</strong>
                {context.tenantVetting.isVerifiedUser && (
                  <ShieldCheck size={14} color="var(--forest)" />
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {[context.tenantVetting.email, context.tenantVetting.phone]
                  .filter(Boolean)
                  .join(' • ') || 'Contact protected'}
              </div>
              {!context.tenantVetting.contactsRevealed && (
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--forest)',
                    marginTop: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Lock size={11} />
                  <span>Agent-protected lead — full contact reveals once offer is sent.</span>
                </div>
              )}
            </div>

            {context.tenantVetting.upwardScore !== null &&
            context.tenantVetting.upwardScore !== undefined ? (
              <div
                style={{
                  padding: '6px 12px',
                  borderRadius: 10,
                  background: 'var(--forest-faint)',
                  color: 'var(--forest)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>
                  Upward Score
                </div>
                <div style={{ fontSize: 17, fontWeight: 800 }}>
                  {context.tenantVetting.upwardScore}
                </div>
              </div>
            ) : (
              <span
                style={{
                  fontSize: 11,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Award size={12} />
                <span>No Upward Score yet</span>
              </span>
            )}
          </div>

          {/* Signed Agreement Proof Card (shown once tenant has e-signed or paid) */}
          {context.latestOffer?.signedAt && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: 'var(--forest)',
                  }}
                >
                  <ShieldCheck size={14} />
                  <span>Signed by {context.latestOffer.signedByName || context.tenantVetting.displayName}</span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {new Date(context.latestOffer.signedAt).toLocaleString()}
                  {context.latestOffer.paymentReference
                    ? ` · Ref: ${context.latestOffer.paymentReference}`
                    : ''}
                </span>
                {context.latestOffer.contractPreviewUrl && (
                  <a
                    href={context.latestOffer.contractPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--forest)',
                      textDecoration: 'none',
                      marginTop: 2,
                    }}
                  >
                    <span>View Agreement</span>
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>

              {context.latestOffer.signedSignatureData && (
                <div
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    background: '#ffffff',
                    border: '1px solid var(--border)',
                    minWidth: 120,
                    textAlign: 'center',
                  }}
                >
                  {context.latestOffer.signedSignatureData.startsWith('data:image/') ? (
                    <img
                      src={context.latestOffer.signedSignatureData}
                      alt="Tenant signature"
                      style={{ maxHeight: 42, maxWidth: 150, objectFit: 'contain', display: 'block', margin: '0 auto' }}
                    />
                  ) : (
                    <span
                      style={{
                        fontFamily: 'Georgia, "Times New Roman", serif',
                        fontStyle: 'italic',
                        fontSize: 16,
                        color: 'var(--text)',
                      }}
                    >
                      {context.latestOffer.signedSignatureData.replace(/^TYPED:/, '')}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {!context.canCreateOffer ? (
            <div
              style={{
                padding: 16,
                borderRadius: 10,
                background: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: 13,
                color: '#92400e',
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Principal Finalization Required</strong>
                <p style={{ margin: '4px 0 0', fontSize: 12.5 }}>
                  External co-broking agents cannot draft Total Package offers or tenancy contracts.
                  The Principal will review this lead and send the official Total Package — your{' '}
                  <strong>
                    {formatAllianceCurrency(context.lockedCommissionAmount, context.currency)}
                  </strong>{' '}
                  one-time commission is automatically locked and protected.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Itemized Total Package Builder */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Total Package Breakdown</strong>
                  {context.latestOffer && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: 'var(--forest-faint)',
                        color: 'var(--forest)',
                      }}
                    >
                      <CheckCircle2 size={12} />
                      <span>
                        {context.latestOffer.status.charAt(0) +
                          context.latestOffer.status.slice(1).toLowerCase()}{' '}
                        · {formatAllianceCurrency(context.latestOffer.totalPackageAmount, context.currency)}
                      </span>
                    </span>
                  )}
                </div>

                {/* Locked Base Rent */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    fontSize: 13,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Lock size={13} color="var(--text-muted)" />
                    <span>Base Annual Rent</span>
                  </span>
                  <strong>{formatAllianceCurrency(context.lockedBaseRent, context.currency)}</strong>
                </div>

                {/* Custom Property Fees */}
                {customFees.map((row) => (
                  <div
                    key={row.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 140px auto',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => updateFeeRow(row.id, { label: e.target.value })}
                      placeholder="Fee label"
                      className="form-input"
                      style={{ fontSize: 13 }}
                    />
                    <input
                      type="number"
                      min={0}
                      value={row.amount}
                      onChange={(e) => updateFeeRow(row.id, { amount: e.target.value })}
                      placeholder="Amount (₦)"
                      className="form-input"
                      style={{ fontSize: 13 }}
                    />
                    <button
                      type="button"
                      onClick={() => removeFeeRow(row.id)}
                      className="btn btn--secondary"
                      style={{ padding: '8px 10px', color: '#b91c1c' }}
                      aria-label="Remove fee"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                {/* Preset Fee Chips */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {FEE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => addFeeRow(preset)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '5px 10px',
                        borderRadius: 999,
                        border: '1px dashed var(--border)',
                        background: 'var(--surface)',
                        color: 'var(--forest)',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={12} />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>

                {/* Internal Agent Payout (deducted from rent, hidden from tenant) */}
                {context.lockedCommissionAmount > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'var(--forest-faint)',
                      border: '1px solid rgba(13, 107, 68, 0.2)',
                      fontSize: 12.5,
                      marginTop: 4,
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--forest)', fontWeight: 600 }}>
                        <Lock size={13} />
                        <span>Agent Commission (Deducted from Rent)</span>
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Internal payout hidden from tenant. Not added to Total Package.
                      </span>
                    </div>
                    <strong style={{ color: 'var(--forest)', whiteSpace: 'nowrap' }}>
                      {formatAllianceCurrency(context.lockedCommissionAmount, context.currency)}
                    </strong>
                  </div>
                )}
              </div>

              {/* Contract Template Picker (Shared FormSelect + Read-Only Preview + Edit in Upward PM) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Tenancy Agreement Template</strong>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    {selectedTemplateId && (
                      <button
                        type="button"
                        onClick={handleOpenTemplatePreview}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Eye size={13} />
                        <span>Preview</span>
                        <ExternalLink size={11} />
                      </button>
                    )}

                    {context.canCreateTemplate ? (
                      <a
                        href="/templates"
                        style={{
                          color: 'var(--forest)',
                          fontSize: 12,
                          fontWeight: 600,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span>Open Contract Studio</span>
                      </a>
                    ) : null}

                    {context.canCreateTemplate && context.principalSource === 'UPWARD_PM' ? (
                      <a
                        href={`${process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002'}/dashboard/documents`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          color: 'var(--forest)',
                          fontSize: 12,
                          fontWeight: 600,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span>Edit in Upward PM</span>
                        <ExternalLink size={12} />
                      </a>
                    ) : context.canCreateTemplate ? (
                      <button
                        type="button"
                        onClick={() => setShowNewTemplate((s) => !s)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--forest)',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {showNewTemplate ? 'Cancel' : '+ New Template'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {showNewTemplate && context.canCreateTemplate && context.principalSource !== 'UPWARD_PM' ? (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <input
                      type="text"
                      value={newTplName}
                      onChange={(e) => setNewTplName(e.target.value)}
                      placeholder="Template Name (e.g. Standard Residential Tenancy Agreement)"
                      className="form-input"
                    />
                    <textarea
                      rows={4}
                      value={newTplContent}
                      onChange={(e) => setNewTplContent(e.target.value)}
                      placeholder="Paste or write your tenancy agreement terms..."
                      className="form-input"
                    />
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={isSavingTpl}
                      onClick={() => void handleSaveTemplate()}
                      style={{ alignSelf: 'flex-end', fontSize: 12 }}
                    >
                      {isSavingTpl ? 'Saving...' : 'Save Template'}
                    </button>
                  </div>
                ) : (
                  <FormSelect
                    value={selectedTemplateId}
                    onChange={(val) => setSelectedTemplateId(val)}
                    placeholder="Select a tenancy agreement template..."
                    options={[
                      { value: '', label: 'No contract attached (Offer breakdown only)' },
                      ...context.availableTemplates.map((tpl) => ({
                        value: String(tpl.id),
                        label: tpl.name,
                      })),
                    ]}
                  />
                )}

                {!context.canCreateTemplate && context.availableTemplates.length === 0 && (
                  <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: 0 }}>
                    Your Principal has not added any contract templates yet. You can still send the
                    itemized Total Package offer.
                  </p>
                )}
              </div>

              {/* Tenancy Start / Move-In Date & Duration */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Move-In / Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={moveInDate}
                    onChange={(e) => setMoveInDate(e.target.value)}
                    className="form-input"
                    style={{ fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Tenancy Duration
                  </label>
                  <FormSelect
                    value={tenancyDurationMonths}
                    onChange={(val) => setTenancyDurationMonths(val)}
                    options={[
                      { value: '12', label: '12 Months (1 Year)' },
                      { value: '6', label: '6 Months' },
                      { value: '24', label: '24 Months (2 Years)' },
                    ]}
                  />
                </div>
              </div>

              {/* Optional Notes */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Note to Tenant (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Keys handed over within 24 hours of payment confirmation"
                  className="form-input"
                />
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
