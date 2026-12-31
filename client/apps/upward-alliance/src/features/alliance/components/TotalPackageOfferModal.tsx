'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  Copy,
  Check,
  Eye,
  EyeOff,
  Printer,
  Pencil,
  ExternalLink,
} from 'lucide-react';
import { Modal, FormSelect, useToast } from '@upward/ui';
import { formatAllianceCurrency } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface OfferContextData {
  referralUuid: string;
  dealToken?: string | null;
  stage: string;
  status: string;
  listingTitle: string;
  listingIntent?: 'RENT' | 'SHORTLET' | 'SALE';
  shortletConfig?: {
    minNights?: number;
    maxGuests?: number;
    checkInTime?: string;
    checkOutTime?: string;
    houseRules?: string | null;
  } | null;
  titleDocumentType?: string | null;
  bookedDateRanges?: Array<{ checkInDate: string; checkOutDate: string }>;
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
    checkInDate?: string | null;
    checkOutDate?: string | null;
    nightsCount?: number | null;
    guestsCount?: number | null;
    isDepositOnly?: boolean;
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
  { label: 'Caution Fee', category: 'CAUTION' },
  { label: 'Legal Fee', category: 'LEGAL' },
  { label: 'Other Fee', category: 'OTHER' },
];

const LEGACY_AUTO_NOTE_PREFIX = 'Prepared automatically from the listing Total Package';

function getHumanStatusLabel(status?: string | null): {
  label: string;
  tone: 'amber' | 'green' | 'neutral';
} {
  switch (status) {
    case 'PENDING_APPROVAL':
      return { label: 'Awaiting approval', tone: 'amber' };
    case 'SENT':
      return { label: 'Unlocked', tone: 'green' };
    case 'SIGNED':
      return { label: 'Signed', tone: 'green' };
    case 'PAID':
      return { label: 'Paid', tone: 'green' };
    default:
      return { label: status ? status.replace(/_/g, ' ').toLowerCase() : 'Draft', tone: 'neutral' };
  }
}

function isBinaryKeyOrUrl(content?: string | null): boolean {
  if (!content) return false;
  const trimmed = content.trim();
  return (
    !trimmed.includes('\n') &&
    !trimmed.startsWith('<') &&
    (trimmed.startsWith('pm-docs/') || /\.(pdf|docx?)$/i.test(trimmed))
  );
}

function wrapDocumentHtml(rawContent: string, title?: string | null): string {
  const looksLikeHtml = /<(html|body|div|p|h1|h2|h3|table|ol|ul|section|article|br)\b/i.test(
    rawContent,
  );
  const body = looksLikeHtml
    ? rawContent
    : rawContent
        .split(/\n{2,}/)
        .map(
          (para) =>
            `<p style="margin:0 0 12px;">${para
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/\n/g, '<br/>')}</p>`,
        )
        .join('');

  if (/<html[\s>]/i.test(rawContent)) {
    return rawContent;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${(title || 'Tenancy Agreement').replace(/</g, '&lt;')}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #ffffff; color: #171717; font-family: Archivo, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 13.5px; line-height: 1.65; }
  body { padding: 28px 32px; }
  h1 { font-size: 18px; margin: 0 0 14px; letter-spacing: -0.01em; }
  h2 { font-size: 14px; margin: 18px 0 8px; }
  h3 { font-size: 13px; margin: 14px 0 6px; }
  p { margin: 0 0 10px; }
  ol, ul { margin: 6px 0 12px; padding-left: 20px; }
  li { margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12.5px; }
  th, td { border: 1px solid #e5e5e0; padding: 7px 10px; }
  th { background: #f7f6f2; text-align: left; font-weight: 600; }
  @media print {
    body { padding: 14mm 16mm; }
  }
</style>
</head>
<body>${body}</body>
</html>`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return 'Not set';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildDealRoomUrl(dealToken: string): string {
  const payBaseUrl = (
    process.env.NEXT_PUBLIC_UPWARD_PAY_URL || 'https://upward.goodtenants.io'
  ).replace(/\/+$/, '');
  return `${payBaseUrl}/alliance/deal/${dealToken}`;
}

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
  const [isEditing, setIsEditing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedDealLink, setCopiedDealLink] = useState(false);

  const [customFees, setCustomFees] = useState<CustomFeeRow[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [moveInDate, setMoveInDate] = useState<string>('');
  const [tenancyDurationMonths, setTenancyDurationMonths] = useState<string>('12');
  const [checkInDate, setCheckInDate] = useState<string>('');
  const [checkOutDate, setCheckOutDate] = useState<string>('');
  const [guestsCount, setGuestsCount] = useState<string>('1');
  const [isDepositOnly, setIsDepositOnly] = useState(false);
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');

  const listingIntent = context?.listingIntent || 'RENT';
  const isShortlet = listingIntent === 'SHORTLET';
  const isSale = listingIntent === 'SALE';

  const loadContext = async () => {
    if (!referralUuid) return;
    setIsLoading(true);
    try {
      const res = await request<{ data: OfferContextData }>(
        `/pm/alliance/referrals/${referralUuid}/offer-context`,
      );
      const data = res.data;
      setContext(data);

      const latest = data?.latestOffer;
      const defaultTplId = latest?.documentTemplateId
        ? String(latest.documentTemplateId)
        : data?.listingDocumentTemplateId
          ? String(data.listingDocumentTemplateId)
          : data?.availableTemplates?.length
            ? String(data.availableTemplates[0].id)
            : '';
      setSelectedTemplateId(defaultTplId);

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
        : (data?.listingPackageFees || []).map((f, idx) => ({
            id: `listing-fee-${idx}`,
            label: f.label,
            category: f.category,
            amount: String(f.amount),
          }));

      const rawNotes = latest?.notes || '';
      const cleanNotes = rawNotes.startsWith(LEGACY_AUTO_NOTE_PREFIX) ? '' : rawNotes;
      const todayIso = new Date().toISOString().slice(0, 10);
      const existingMoveIn = latest?.moveInDate
        ? new Date(latest.moveInDate).toISOString().slice(0, 10)
        : todayIso;
      const existingDuration = String(latest?.tenancyDurationMonths || 12);
      const existingCheckIn = latest?.checkInDate
        ? new Date(latest.checkInDate).toISOString().slice(0, 10)
        : todayIso;
      const tomorrowIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const existingCheckOut = latest?.checkOutDate
        ? new Date(latest.checkOutDate).toISOString().slice(0, 10)
        : tomorrowIso;
      const existingGuests = String(latest?.guestsCount || 1);
      const existingDepositOnly = Boolean(latest?.isDepositOnly);
      const existingDepositAmt =
        existingDepositOnly && latest?.baseRent ? String(latest.baseRent) : '';

      setCustomFees(existingCustom);
      setNotes(cleanNotes);
      setMoveInDate(existingMoveIn);
      setTenancyDurationMonths(existingDuration);
      setCheckInDate(existingCheckIn);
      setCheckOutDate(existingCheckOut);
      setGuestsCount(existingGuests);
      setIsDepositOnly(existingDepositOnly);
      setDepositAmount(existingDepositAmt);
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
          checkInDate: existingCheckIn,
          checkOutDate: existingCheckOut,
          guestsCount: existingGuests,
          isDepositOnly: existingDepositOnly,
          depositAmount: existingDepositAmt,
          notes: cleanNotes.trim(),
        }),
      );

      const hasPreconfiguredOfferOrListing = Boolean(
        latest ||
          (data?.listingPackageFees && data.listingPackageFees.length > 0) ||
          data?.listingDocumentTemplateId,
      );
      setIsEditing(Boolean(data?.canCreateOffer && !hasPreconfiguredOfferOrListing));
      setShowPreview(false);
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
      setShowPreview(false);
      setCopiedDealLink(false);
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

  const computedNights = useMemo(() => {
    if (!checkInDate || !checkOutDate) return 1;
    const diff = Math.round(
      (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
        (24 * 60 * 60 * 1000),
    );
    return diff >= 1 ? diff : 1;
  }, [checkInDate, checkOutDate]);

  const effectiveBaseAmount = isShortlet
    ? Math.round((context?.lockedBaseRent || 0) * computedNights)
    : isSale && isDepositOnly && Number(depositAmount) > 0
      ? Math.round(Number(depositAmount))
      : context?.lockedBaseRent || 0;

  const otherFeesTotal = customFees.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalPackage = effectiveBaseAmount + otherFeesTotal;

  const latestStatus = context?.latestOffer?.status;
  const isOfferPaid = latestStatus === 'PAID';
  const isPendingApproval = latestStatus === 'PENDING_APPROVAL';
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
    checkInDate,
    checkOutDate,
    guestsCount,
    isDepositOnly,
    depositAmount,
    notes: notes.trim(),
  });
  const hasChanges = Boolean(initialSnapshot) && currentSnapshot !== initialSnapshot;

  const selectedTemplate = useMemo(
    () => context?.availableTemplates.find((t) => String(t.id) === selectedTemplateId) || null,
    [context?.availableTemplates, selectedTemplateId],
  );

  const agreementName =
    selectedTemplate?.name ||
    (!hasChanges ? context?.latestOffer?.contractTitle : null) ||
    'No agreement attached';

  const activePreviewHtml = useMemo(() => {
    if (!hasChanges && context?.latestOffer?.contractContent && !isBinaryKeyOrUrl(context.latestOffer.contractContent)) {
      return context.latestOffer.contractContent;
    }
    if (selectedTemplate?.content && !isBinaryKeyOrUrl(selectedTemplate.content)) {
      return selectedTemplate.content;
    }
    return null;
  }, [hasChanges, context?.latestOffer?.contractContent, selectedTemplate?.content]);

  const activePreviewUrl = useMemo(() => {
    if (!hasChanges && context?.latestOffer?.contractPreviewUrl) {
      return context.latestOffer.contractPreviewUrl;
    }
    return selectedTemplate?.previewUrl || null;
  }, [hasChanges, context?.latestOffer?.contractPreviewUrl, selectedTemplate?.previewUrl]);

  const canPreviewAgreement = Boolean(activePreviewHtml || activePreviewUrl);

  const wrappedPreviewHtml = useMemo(() => {
    if (!activePreviewHtml) return '';
    return wrapDocumentHtml(activePreviewHtml, agreementName);
  }, [activePreviewHtml, agreementName]);

  const handleTogglePreview = () => {
    if (!activePreviewHtml && activePreviewUrl) {
      window.open(activePreviewUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setShowPreview((prev) => !prev);
  };

  const handlePrintPreview = () => {
    if (!wrappedPreviewHtml) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(wrappedPreviewHtml);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 250);
  };

  const handleCopyDealLink = async () => {
    if (!context?.dealToken) return;
    try {
      await navigator.clipboard.writeText(buildDealRoomUrl(context.dealToken));
      setCopiedDealLink(true);
      toast.success('Deal link copied');
      setTimeout(() => setCopiedDealLink(false), 2200);
    } catch {
      toast.error('Failed to copy Deal link');
    }
  };

  const handleSendOffer = async () => {
    if (!referralUuid || !context) return;
    if (!isShortlet && !isSale && !moveInDate) {
      toast.error('Please select a Move-In / Start Date');
      return;
    }
    if (isShortlet && (!checkInDate || !checkOutDate || checkOutDate <= checkInDate)) {
      toast.error('Check-out date must be after check-in date');
      return;
    }
    if (isSale && isDepositOnly && !(Number(depositAmount) > 0)) {
      toast.error('Enter a valid reservation deposit amount');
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
          ...(isShortlet
            ? {
                checkInDate,
                checkOutDate,
                guestsCount: Math.max(1, Number(guestsCount) || 1),
              }
            : isSale
              ? {
                  isDepositOnly,
                  depositAmount: isDepositOnly ? Number(depositAmount) : undefined,
                }
              : {
                  moveInDate: moveInDate || undefined,
                  tenancyDurationMonths: Number(tenancyDurationMonths) || 12,
                }),
          notes: notes.trim() || undefined,
        }),
      });
      toast.success(
        isPendingApproval
          ? isShortlet
            ? 'Booking updated and approved.'
            : 'Changes saved. Sign & Pay is now unlocked.'
          : hasSentOrSignedOffer
            ? 'Offer updated.'
            : isShortlet
              ? 'Booking offer sent to guest.'
              : 'Offer sent to prospect.',
      );
      onOfferSent?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save Total Package');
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
      toast.success('Approved. Sign & Pay is now unlocked for the prospect.');
      await loadContext();
      onOfferSent?.();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve offer');
    } finally {
      setIsApproving(false);
    }
  };

  const statusMeta = getHumanStatusLabel(latestStatus);
  const validFeeRows = customFees.filter((f) => f.label.trim() && Number(f.amount) > 0);
  const contactLine = context
    ? [context.tenantVetting.email, context.tenantVetting.phone].filter(Boolean).join(' · ') ||
      'Contact protected'
    : '';

  const renderFooter = () => {
    if (!context) {
      return (
        <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
        </div>
      );
    }

    if (!context.canCreateOffer || isOfferPaid) {
      return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Package</div>
            <strong style={{ fontSize: 16, color: 'var(--text)' }}>
              {formatAllianceCurrency(totalPackage, context.currency)}
            </strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {context.dealToken && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void handleCopyDealLink()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {copiedDealLink ? <Check size={14} color="var(--forest)" /> : <Copy size={14} />}
                <span>{copiedDealLink ? 'Copied' : 'Copy Deal Link'}</span>
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      );
    }

    let primaryLabel = 'Send Total Package';
    let primaryIcon = <Send size={14} />;
    let primaryAction = () => void handleSendOffer();
    let primaryBusy = isSubmitting;
    let secondaryLabel = 'Cancel';
    let footerHint: string | null = null;
    let isCopyPrimary = false;

    if (isPendingApproval) {
      if (!hasChanges) {
        primaryLabel = isApproving ? 'Approving...' : 'Approve & Unlock Sign & Pay';
        primaryIcon = <CheckCircle2 size={14} />;
        primaryAction = () => void handleApprovePending();
        primaryBusy = isApproving;
        secondaryLabel = 'Close';
        footerHint = 'Prospect can preview now. Approve after vetting to unlock Sign & Pay.';
      } else {
        primaryLabel = isSubmitting ? 'Saving...' : 'Save & Unlock Sign & Pay';
        primaryIcon = <CheckCircle2 size={14} />;
        primaryAction = () => void handleSendOffer();
        primaryBusy = isSubmitting;
        secondaryLabel = 'Cancel';
      }
    } else if (hasSentOrSignedOffer) {
      if (!hasChanges) {
        primaryLabel = copiedDealLink ? 'Deal Link Copied' : 'Copy Deal Link';
        primaryIcon = copiedDealLink ? <Check size={14} /> : <Copy size={14} />;
        primaryAction = () => void handleCopyDealLink();
        primaryBusy = false;
        secondaryLabel = 'Close';
        isCopyPrimary = true;
      } else {
        primaryLabel = isSubmitting ? 'Saving...' : 'Save Changes';
        primaryIcon = <CheckCircle2 size={14} />;
        primaryAction = () => void handleSendOffer();
        primaryBusy = isSubmitting;
        secondaryLabel = 'Cancel';
      }
    } else if (isSubmitting) {
      primaryLabel = 'Sending...';
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {footerHint && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right' }}>
            {footerHint}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Package</div>
            <strong style={{ fontSize: 17, color: 'var(--text)' }}>
              {formatAllianceCurrency(totalPackage, context.currency)}
            </strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              {secondaryLabel}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={
                isCopyPrimary
                  ? !context.dealToken
                  : primaryBusy || (!isPendingApproval && !moveInDate) || (hasChanges && !moveInDate)
              }
              onClick={primaryAction}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
              }}
            >
              {primaryIcon}
              <span>{primaryLabel}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Total Package & Agreement"
      subtitle={context?.listingTitle || 'Loading lead details...'}
      icon={FileText}
      maxWidth={640}
      footer={renderFooter()}
    >
      {isLoading || !context ? (
        <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
          Loading deal details...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* 1. Prospect Row (flat, hairline divider below) */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
              paddingBottom: 16,
              borderBottom: '1px solid var(--border)',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 14.5, color: 'var(--text)' }}>
                  {context.tenantVetting.displayName}
                </strong>
                {context.tenantVetting.isVerifiedUser && (
                  <ShieldCheck size={14} color="var(--forest)" />
                )}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {contactLine}
              </div>
              {!context.tenantVetting.contactsRevealed && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    marginTop: 5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Lock size={11} />
                  <span>Full contact reveals once the offer is unlocked.</span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              {context.tenantVetting.upwardScore !== null &&
                context.tenantVetting.upwardScore !== undefined && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '4px 9px',
                      borderRadius: 999,
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <Award size={12} color="var(--forest)" />
                    <span>Score {context.tenantVetting.upwardScore}</span>
                  </span>
                )}

              {context.latestOffer && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background:
                      statusMeta.tone === 'amber'
                        ? '#fef3c7'
                        : statusMeta.tone === 'green'
                          ? 'var(--forest-faint)'
                          : 'var(--bg)',
                    color:
                      statusMeta.tone === 'amber'
                        ? '#92400e'
                        : statusMeta.tone === 'green'
                          ? 'var(--forest)'
                          : 'var(--text-secondary)',
                  }}
                >
                  {statusMeta.label}
                </span>
              )}
            </div>
          </div>

          {/* 2. Signed Proof (only when tenant has signed) */}
          {context.latestOffer?.signedAt && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '14px 0',
                borderBottom: '1px solid var(--border)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--forest)',
                  }}
                >
                  <ShieldCheck size={14} />
                  <span>
                    Signed by {context.latestOffer.signedByName || context.tenantVetting.displayName}
                  </span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {new Date(context.latestOffer.signedAt).toLocaleString()}
                  {context.latestOffer.paymentReference
                    ? ` · Ref: ${context.latestOffer.paymentReference}`
                    : ''}
                </span>
              </div>

              {context.latestOffer.signedSignatureData && (
                <div style={{ textAlign: 'right' }}>
                  {context.latestOffer.signedSignatureData.startsWith('data:image/') ? (
                    <img
                      src={context.latestOffer.signedSignatureData}
                      alt="Tenant signature"
                      style={{ maxHeight: 36, maxWidth: 140, objectFit: 'contain', display: 'block' }}
                    />
                  ) : (
                    <span
                      style={{
                        fontFamily: 'Georgia, "Times New Roman", serif',
                        fontStyle: 'italic',
                        fontSize: 15,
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

          {/* 3. Non-owner / External Co-Broker Notice */}
          {!context.canCreateOffer ? (
            <div
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
                padding: '16px 0 4px',
                fontSize: 13,
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
              }}
            >
              <AlertCircle size={17} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ color: 'var(--text)', display: 'block', marginBottom: 3 }}>
                  Principal approval required
                </strong>
                {isPendingApproval
                  ? 'The prospect can already preview the Total Package and tenancy agreement. Once the Principal approves this lead, signing and payment will unlock automatically.'
                  : 'Only the Principal property manager can edit or unlock Total Package offers for this listing.'}
                {context.lockedCommissionAmount > 0 && (
                  <>
                    {' '}
                    Your{' '}
                    <strong style={{ color: 'var(--text)' }}>
                      {formatAllianceCurrency(context.lockedCommissionAmount, context.currency)}
                    </strong>{' '}
                    commission is locked and protected.
                  </>
                )}
              </div>
            </div>
          ) : !isEditing || isOfferPaid ? (
            /* 4A. Calm Read-First Summary View */
            <>
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--border)' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Total Package
                  </span>
                  {!isOfferPaid && (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--forest)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Pencil size={12} />
                      <span>Edit fees &amp; contract</span>
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>
                      {isShortlet
                        ? `Shortlet Stay (${computedNights} night${computedNights > 1 ? 's' : ''})`
                        : isSale
                          ? isDepositOnly
                            ? 'Reservation Deposit'
                            : 'Purchase Price'
                          : 'Base Annual Rent'}
                    </span>
                    <span style={{ color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                      {formatAllianceCurrency(effectiveBaseAmount, context.currency)}
                    </span>
                  </div>
                  {validFeeRows.map((row) => (
                    <div
                      key={row.id}
                      style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}
                    >
                      <span>{row.label}</span>
                      <span style={{ color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatAllianceCurrency(Number(row.amount) || 0, context.currency)}
                      </span>
                    </div>
                  ))}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      paddingTop: 10,
                      marginTop: 2,
                      borderTop: '1px solid var(--border)',
                      fontWeight: 700,
                      color: 'var(--text)',
                    }}
                  >
                    <span>Total Payable</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {formatAllianceCurrency(totalPackage, context.currency)}
                    </span>
                  </div>
                </div>

                {context.lockedCommissionAmount > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
                    Internal commission:{' '}
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {formatAllianceCurrency(context.lockedCommissionAmount, context.currency)}
                    </span>{' '}
                    · deducted from rent, hidden from tenant.
                  </div>
                )}
              </div>

              {/* Agreement & Terms Flat Row */}
              <div style={{ paddingTop: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        marginBottom: 4,
                      }}
                    >
                      Tenancy Agreement
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>
                      {agreementName}
                    </div>
                    {isOfferPaid && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        Move-in {formatShortDate(moveInDate)} · {tenancyDurationMonths} months
                      </div>
                    )}
                    {notes.trim() && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                        Note: {notes.trim()}
                      </div>
                    )}
                  </div>

                  {canPreviewAgreement && (
                    <button
                      type="button"
                      onClick={handleTogglePreview}
                      className="btn btn--secondary"
                      style={{
                        height: 32,
                        padding: '0 12px',
                        fontSize: 12,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        flexShrink: 0,
                      }}
                    >
                      {showPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                      <span>{showPreview ? 'Hide' : 'Preview'}</span>
                      {!activePreviewHtml && activePreviewUrl && <ExternalLink size={11} />}
                    </button>
                  )}
                </div>

                {!isOfferPaid && !isShortlet && !isSale && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 12,
                      paddingTop: 14,
                      marginTop: 14,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          marginBottom: 4,
                        }}
                      >
                        Move-In Date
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
                      <label
                        style={{
                          display: 'block',
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          marginBottom: 4,
                        }}
                      >
                        Tenancy Period
                      </label>
                      <FormSelect
                        portalOnDesktop
                        value={tenancyDurationMonths}
                        onChange={(val) => setTenancyDurationMonths(val)}
                        options={[
                          { value: '12', label: '12 Months (Annual)' },
                          { value: '6', label: '6 Months (Biannual)' },
                          { value: '24', label: '24 Months (2 Years)' },
                        ]}
                      />
                    </div>
                  </div>
                )}
                {isShortlet && (
                  <div
                    style={{
                      paddingTop: 12,
                      marginTop: 12,
                      borderTop: '1px solid var(--border)',
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Stay: {formatShortDate(checkInDate)} to {formatShortDate(checkOutDate)} ·{' '}
                    {computedNights} night{computedNights > 1 ? 's' : ''} · {guestsCount} guest
                    {Number(guestsCount) > 1 ? 's' : ''}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* 4B. Clean Edit View */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Edit Package &amp; Terms
                </span>
                {context.latestOffer && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--forest)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Done
                  </button>
                )}
              </div>

              {/* Base rent read-only row */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: 13,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
                    <Lock size={12} color="var(--text-muted)" />
                    <span>
                      {isShortlet
                        ? `Shortlet Stay (${computedNights} night${computedNights > 1 ? 's' : ''})`
                        : isSale
                          ? isDepositOnly
                            ? 'Reservation Deposit'
                            : 'Purchase Price'
                          : 'Base Annual Rent'}
                    </span>
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatAllianceCurrency(effectiveBaseAmount, context.currency)}
                  </strong>
                </div>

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
                      placeholder="Amount"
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
                        padding: '4px 10px',
                        borderRadius: 999,
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                        color: 'var(--text-secondary)',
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

                {context.lockedCommissionAmount > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    Internal commission:{' '}
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {formatAllianceCurrency(context.lockedCommissionAmount, context.currency)}
                    </span>{' '}
                    · deducted from rent, hidden from tenant.
                  </div>
                )}
              </div>

              {/* Agreement Template Picker */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Tenancy Agreement
                  </label>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                    {canPreviewAgreement && (
                      <button
                        type="button"
                        onClick={handleTogglePreview}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: 'var(--text-muted)',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {showPreview ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{showPreview ? 'Hide preview' : 'Preview'}</span>
                      </button>
                    )}
                    {context.canCreateTemplate && (
                      <a
                        href="/templates"
                        style={{
                          color: 'var(--forest)',
                          fontSize: 12,
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        Contract Studio
                      </a>
                    )}
                  </div>
                </div>
                <FormSelect
                  value={selectedTemplateId}
                  onChange={(val) => {
                    setSelectedTemplateId(val);
                    setShowPreview(false);
                  }}
                  placeholder="Select a tenancy agreement..."
                  options={[
                    { value: '', label: 'No agreement attached' },
                    ...context.availableTemplates.map((tpl) => ({
                      value: String(tpl.id),
                      label: tpl.name,
                    })),
                  ]}
                />
              </div>

              {/* Intent-specific Date / Deposit Controls */}
              {isShortlet ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 90px', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Check-in *
                    </label>
                    <input
                      type="date"
                      required
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="form-input"
                      style={{ fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Check-out *
                    </label>
                    <input
                      type="date"
                      required
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="form-input"
                      style={{ fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Guests
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={context.shortletConfig?.maxGuests || 50}
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(e.target.value)}
                      className="form-input"
                      style={{ fontSize: 13 }}
                    />
                  </div>
                </div>
              ) : isSale ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={`btn ${!isDepositOnly ? 'btn--primary' : 'btn--secondary'}`}
                      style={{ flex: 1, height: 34, fontSize: 12 }}
                      onClick={() => setIsDepositOnly(false)}
                    >
                      Full Purchase Price
                    </button>
                    <button
                      type="button"
                      className={`btn ${isDepositOnly ? 'btn--primary' : 'btn--secondary'}`}
                      style={{ flex: 1, height: 34, fontSize: 12 }}
                      onClick={() => setIsDepositOnly(true)}
                    >
                      Reservation Deposit
                    </button>
                  </div>
                  {isDepositOnly && (
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        Deposit Amount ({context.currency}) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        placeholder="e.g. 2000000"
                        className="form-input"
                        style={{ fontSize: 13 }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Move-In Date *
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
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Tenancy Period
                    </label>
                    <FormSelect
                      portalOnDesktop
                      value={tenancyDurationMonths}
                      onChange={(val) => setTenancyDurationMonths(val)}
                      options={[
                        { value: '12', label: '12 Months (Annual)' },
                        { value: '6', label: '6 Months (Biannual)' },
                        { value: '24', label: '24 Months (2 Years)' },
                      ]}
                    />
                  </div>
                </div>
              )}

              {/* Optional note */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Note to Tenant <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional move-in or handover note"
                  className="form-input"
                  style={{ fontSize: 13 }}
                />
              </div>
            </div>
          )}

          {/* 5. In-Modal Sandboxed Agreement Preview */}
          {showPreview && activePreviewHtml && (
            <div
              style={{
                marginTop: 14,
                border: '1px solid var(--border)',
                borderRadius: 10,
                overflow: 'hidden',
                background: '#ffffff',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  background: 'var(--bg)',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Agreement Preview
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    onClick={handlePrintPreview}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--forest)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Printer size={12} />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreview(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--text-muted)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Hide
                  </button>
                </div>
              </div>
              <iframe
                title="Tenancy Agreement Preview"
                srcDoc={wrappedPreviewHtml}
                sandbox="allow-same-origin"
                style={{
                  width: '100%',
                  height: 360,
                  border: 'none',
                  display: 'block',
                  background: '#ffffff',
                }}
              />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
