'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  ShieldCheck,
  CreditCard,
  ExternalLink,
  PenTool,
  Type as TypeIcon,
  Upload,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Download,
} from 'lucide-react';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import { FlexibleRentComingSoon } from './FlexibleRentComingSoon';
import { useToast } from '@/components/common/Toast';
import { isHtmlContract, sanitizeContractHtml } from '../utils/sanitizeContractHtml';
import { request } from '@/lib/api-client';
import { useAuth } from '@/features/auth/AuthContext';
import { openPaystackInline } from '@/features/goals/utils/paystackInline';
import { useQueryClient } from '@tanstack/react-query';

interface OfferItem {
  id: number;
  label: string;
  category: string;
  amount: number;
  isLocked: boolean;
}

interface TenantOfferData {
  referralUuid: string;
  listing: {
    uuid: string;
    title: string;
    intent?: 'RENT' | 'SHORTLET' | 'SALE';
    shortletConfig?: {
      minNights?: number;
      maxGuests?: number;
      checkInTime?: string;
      checkOutTime?: string;
      houseRules?: string | null;
    } | null;
    titleDocumentType?: string | null;
    currency?: string;
  };
  offer: {
    uuid: string;
    status: 'PENDING_APPROVAL' | 'SENT' | 'SIGNED' | 'PAID' | 'DECLINED' | 'EXPIRED';
    baseRent: number;
    commissionAmount: number;
    otherFeesTotal: number;
    totalPackageAmount: number;
    currency: string;
    contractTitle?: string | null;
    contractContent?: string | null;
    contractPreviewUrl?: string | null;
    isExternalDocument?: boolean;
    moveInDate?: string | null;
    tenancyDurationMonths?: number | null;
    checkInDate?: string | null;
    checkOutDate?: string | null;
    nightsCount?: number | null;
    guestsCount?: number | null;
    isDepositOnly?: boolean;
    signedByName?: string | null;
    signedSignatureData?: string | null;
    signedAt?: string | null;
    paidAt?: string | null;
    paymentReference?: string | null;
    notes?: string | null;
    items: OfferItem[];
  } | null;
}

interface TotalPackageReviewSheetProps {
  isOpen: boolean;
  onClose: () => void;
  referralUuid: string | null;
  onCompleted?: () => void;
}

type SignMode = 'draw' | 'type' | 'upload';

export function TotalPackageReviewSheet({
  isOpen,
  onClose,
  referralUuid,
  onCompleted,
}: TotalPackageReviewSheetProps) {
  const toast = useToast();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [data, setData] = useState<TenantOfferData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // E-Signature state (Draw | Type | Upload)
  const [signMode, setSignMode] = useState<SignMode>('draw');
  const [signerName, setSignerName] = useState('');
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [uploadedSigDataUrl, setUploadedSigDataUrl] = useState<string | null>(null);
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [isSigning, setIsSigning] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [isPaystackOpen, setIsPaystackOpen] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [showContract, setShowContract] = useState(false);
  const [agreedHouseRules, setAgreedHouseRules] = useState(false);

  const isShortlet = data?.listing?.intent === 'SHORTLET';
  const isSale = data?.listing?.intent === 'SALE';
  const hasHouseRulesGate = Boolean(
    isShortlet &&
      !data?.offer?.contractContent &&
      data?.listing?.shortletConfig?.houseRules,
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const defaultFullName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim()
    : '';

  const loadOffer = async () => {
    if (!referralUuid) return;
    setIsLoading(true);
    try {
      const res = await request<{ data: TenantOfferData }>(
        `/user/alliance/journeys/${referralUuid}/offer`,
      );
      setData(res.data);
      if (defaultFullName) {
        setSignerName((prev) => prev || defaultFullName);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load Total Package offer');
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && referralUuid) {
      setAgreedTerms(false);
      setHasDrawnStroke(false);
      setUploadedSigDataUrl(null);
      setSignMode('draw');
      void loadOffer();
    }
  }, [isOpen, referralUuid]);

  // Initialize high-DPI canvas context when Draw mode is active
  useEffect(() => {
    if (signMode !== 'draw' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.offsetWidth || 320;
    const height = 110;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#0a0a0f';
  }, [signMode, isOpen, data?.offer?.uuid]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasDrawnStroke) setHasDrawnStroke(true);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStroke(false);
  };

  const handleUploadSignature = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a PNG or JPG image of your signature');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedSigDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const formatMoney = (amount: number, currency = 'NGN') => {
    const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${sym}${Math.round(amount).toLocaleString()}`;
  };

  const offer = data?.offer;
  const isPendingApproval = offer?.status === 'PENDING_APPROVAL';
  const needsSignature = Boolean(offer?.contractContent && offer?.status === 'SENT');
  const canPay = Boolean(
    offer && (offer.status === 'SIGNED' || (!offer.contractContent && offer.status === 'SENT')),
  );

  const hasValidSignature =
    signMode === 'draw'
      ? hasDrawnStroke
      : signMode === 'type'
        ? signerName.trim().length >= 2
        : Boolean(uploadedSigDataUrl);

  const canSubmitSign = Boolean(needsSignature && agreedTerms && hasValidSignature && !isSigning);

  const handleSign = async () => {
    if (!referralUuid || !canSubmitSign) return;

    let signatureData: string | undefined;
    if (signMode === 'draw' && canvasRef.current) {
      signatureData = canvasRef.current.toDataURL('image/png');
    } else if (signMode === 'upload' && uploadedSigDataUrl) {
      signatureData = uploadedSigDataUrl;
    } else if (signMode === 'type') {
      signatureData = `TYPED:${signerName.trim()}`;
    }

    const effectiveName = signerName.trim() || defaultFullName || 'Tenant';

    setIsSigning(true);
    try {
      await request(`/user/alliance/journeys/${referralUuid}/offer/sign`, {
        method: 'POST',
        body: JSON.stringify({
          signedByName: effectiveName,
          signatureData,
        }),
      });
      toast.success('Agreement signed! You can now complete your Total Package payment.');
      await loadOffer();
      onCompleted?.();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to sign agreement');
    } finally {
      setIsSigning(false);
    }
  };

  const handlePay = async () => {
    if (!referralUuid || !offer) return;
    setIsPaying(true);
    try {
      // 1. Initialize real Paystack transaction (Bank Transfer only)
      const initRes = await request<{
        data: { accessCode?: string; authorizationUrl?: string; reference: string; amount: number };
      }>(`/user/alliance/journeys/${referralUuid}/offer/pay/initialize`, {
        method: 'POST',
      });
      const init = initRes.data;
      if (!init?.accessCode) {
        throw new Error('Unable to initialize Paystack checkout. Please try again.');
      }

      // 2. Temporarily close the BottomSheetModal so body scroll-lock doesn't offset Paystack's iframe on mobile
      setIsPaystackOpen(true);
      await new Promise((r) => setTimeout(r, 80));
      const verifiedRef = await openPaystackInline(init.accessCode, init.amount);
      setIsPaystackOpen(false);

      // 3. Verify with backend Paystack gateway & execute full Upward PM + My Home onboarding
      await request(`/user/alliance/journeys/${referralUuid}/offer/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentReference: verifiedRef || init.reference,
          paymentMethod: 'TRANSFER',
        }),
      });

      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['user-alliance-journeys'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] });
      queryClient.invalidateQueries({ queryKey: ['my-home'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Total Package paid! Your new home is now live in My Home.');
      await loadOffer();
      onCompleted?.();
    } catch (err: any) {
      if (err?.message === 'Payment cancelled') {
        toast.info('Payment cancelled. Your pending Total Package remains in your Activity Center.');
      } else {
        toast.error(err?.message || 'Payment verification failed');
      }
    } finally {
      setIsPaystackOpen(false);
      setIsPaying(false);
    }
  };

  const handleDecline = async () => {
    if (!referralUuid) return;
    setIsDeclining(true);
    try {
      await request(`/user/alliance/journeys/${referralUuid}/offer/decline`, {
        method: 'PATCH',
      });
      queryClient.invalidateQueries({ queryKey: ['user-alliance-journeys'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] });
      toast.success('Offer declined. The manager has been notified.');
      setShowDeclineConfirm(false);
      onCompleted?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to decline offer');
    } finally {
      setIsDeclining(false);
    }
  };

  const handleDownloadContractPdf = () => {
    if (!offer) return;
    if (offer.contractPreviewUrl) {
      window.open(offer.contractPreviewUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const content = String(offer.contractContent || '');
    if (!content) return;
    const win = window.open('', '_blank', 'width=840,height=940');
    if (!win) {
      toast.error('Pop-up blocked. Please allow pop-ups to download the agreement PDF.');
      return;
    }
    const safeTitle = String(offer.contractTitle || 'Tenancy Agreement').replace(/</g, '&lt;');
    const bodyHtml = isHtmlContract(content)
      ? sanitizeContractHtml(content)
      : `<pre style="white-space:pre-wrap;font-family:Inter,sans-serif;font-size:13.5px;margin:0;">${content
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
    win.document.write(`<!doctype html>
<html><head><title>${safeTitle}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; line-height: 1.7; padding: 48px; color: #0a0a0f; max-width: 794px; margin: 0 auto; font-size: 13.5px; }
  h1 { font-size: 20px; margin: 0 0 16px; }
  h2 { font-size: 15px; margin: 20px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th, td { border: 1px solid #d4d4d8; padding: 8px 10px; }
</style></head><body>${bodyHtml}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  return (
    <>
    <BottomSheetModal
      isOpen={isOpen && !isPaystackOpen && !showDeclineConfirm}
      onClose={onClose}
      title={
        isShortlet
          ? 'Shortlet Booking Offer'
          : isSale
            ? data?.offer?.isDepositOnly
              ? 'Reservation Deposit Offer'
              : 'Purchase Offer'
            : 'Total Package Offer'
      }
      subtitle={data?.listing?.title}
      maxWidth="md"
      footer={
        offer && offer.status !== 'PAID' && offer.status !== 'DECLINED' ? (
          <div className="pay-alliance-sheet__footer">
            <button
              type="button"
              onClick={() => setShowDeclineConfirm(true)}
              disabled={isDeclining || isSigning || isPaying}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--secondary"
            >
              Decline
            </button>

            {needsSignature ? (
              <button
                type="button"
                onClick={() => void handleSign()}
                disabled={!canSubmitSign}
                className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
              >
                {isSigning ? 'Signing...' : 'Sign Agreement'}
              </button>
            ) : canPay ? (
              <button
                type="button"
                onClick={() => void handlePay()}
                disabled={isPaying || (hasHouseRulesGate && !agreedHouseRules)}
                className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <CreditCard size={16} />
                <span>
                  {isPaying
                    ? 'Processing...'
                    : `Pay ${formatMoney(offer.totalPackageAmount, offer.currency)}`}
                </span>
              </button>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 0' }}>
          <div className="skeleton-shimmer" style={{ height: 48, borderRadius: 10 }} />
          <div className="skeleton-shimmer" style={{ height: 110, borderRadius: 10 }} />
        </div>
      ) : !offer ? (
        <p style={{ fontSize: 13.5, color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
          No Total Package offer has been sent for this property yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 8 }}>
          {offer.status === 'PAID' && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'rgba(22, 163, 74, 0.1)',
                color: '#166534',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
              <div>
                <div>
                  {isShortlet
                    ? 'Booking Confirmed'
                    : isSale
                      ? offer.isDepositOnly
                        ? 'Reservation Deposit Paid'
                        : 'Purchase Confirmed'
                      : 'Total Package Paid & Home Secured'}
                </div>
                {offer.paymentReference && (
                  <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 2 }}>
                    Ref: {offer.paymentReference}
                  </div>
                )}
              </div>
            </div>
          )}

          {isShortlet && offer.checkInDate && offer.checkOutDate && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--shell-page-bg, var(--surface))',
                border: '1px solid var(--shell-border, var(--border-solid))',
                fontSize: 12.5,
                color: 'var(--text-secondary)',
              }}
            >
              <strong style={{ color: 'var(--text)' }}>
                {new Date(offer.checkInDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                {' '}to{' '}
                {new Date(offer.checkOutDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
              </strong>
              {' '}· {offer.nightsCount || 1} night{(offer.nightsCount || 1) > 1 ? 's' : ''}
              {' '}· {offer.guestsCount || 1} guest{(offer.guestsCount || 1) > 1 ? 's' : ''}
            </div>
          )}

          {hasHouseRulesGate && offer.status === 'SENT' && (
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                border: '1px solid var(--shell-border, var(--border-solid))',
                background: 'var(--shell-page-bg, var(--surface))',
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                House Rules
              </div>
              <div style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>
                {data?.listing?.shortletConfig?.houseRules}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: 'var(--text)', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={agreedHouseRules}
                  onChange={(e) => setAgreedHouseRules(e.target.checked)}
                />
                <span>I agree to the house rules</span>
              </label>
            </div>
          )}

          {/* Itemized Breakdown */}
          <div
            style={{
              borderRadius: 14,
              border: '1px solid var(--shell-border, var(--border-solid))',
              background: 'var(--shell-page-bg, var(--surface))',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: 'var(--shell-ink-muted, var(--text-muted))',
              }}
            >
              {isShortlet
                ? 'Booking Cost Breakdown'
                : isSale
                  ? offer.isDepositOnly
                    ? 'Reservation Deposit Breakdown'
                    : 'Purchase Breakdown'
                  : 'Itemized Total Package'}
            </span>

            {offer.items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{item.label}</span>
                <strong style={{ color: 'var(--text)' }}>
                  {formatMoney(item.amount, offer.currency)}
                </strong>
              </div>
            ))}

            <div
              style={{
                borderTop: '1px solid var(--shell-border, var(--border-solid))',
                paddingTop: 10,
                marginTop: 2,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <strong style={{ fontSize: 14, color: 'var(--text)' }}>
                {isShortlet ? 'Total Stay' : isSale ? 'Total Due' : 'Total Package'}
              </strong>
              <strong style={{ fontSize: 19, color: 'var(--skin-primary, var(--clay))' }}>
                {formatMoney(offer.totalPackageAmount, offer.currency)}
              </strong>
            </div>

            {isShortlet ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  color: 'var(--shell-ink-muted, var(--text-muted))',
                  paddingTop: 4,
                }}
              >
                <span>Check-in / Check-out</span>
                <strong style={{ color: 'var(--text-secondary)' }}>
                  {data?.listing?.shortletConfig?.checkInTime || '2:00 PM'} ·{' '}
                  {data?.listing?.shortletConfig?.checkOutTime || '12:00 PM'}
                </strong>
              </div>
            ) : isSale ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  color: 'var(--shell-ink-muted, var(--text-muted))',
                  paddingTop: 4,
                }}
              >
                <span>Transaction Type</span>
                <strong style={{ color: 'var(--text-secondary)' }}>
                  {offer.isDepositOnly ? 'Reservation Deposit' : 'Outright Purchase'}
                </strong>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  color: 'var(--shell-ink-muted, var(--text-muted))',
                  paddingTop: 4,
                }}
              >
                <span>Tenancy Period</span>
                <strong style={{ color: 'var(--text-secondary)' }}>
                  {offer.moveInDate
                    ? (() => {
                        const start = new Date(offer.moveInDate);
                        const end = new Date(start);
                        end.setMonth(end.getMonth() + (offer.tenancyDurationMonths || 12));
                        end.setDate(end.getDate() - 1);
                        return `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
                      })()
                    : `Starts on payment (${offer.tenancyDurationMonths || 12} mos)`}
                </strong>
              </div>
            )}
          </div>

          {offer.notes && (
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0 }}>
              <strong>Note from {isShortlet ? 'Host' : 'Manager'}:</strong> {offer.notes}
            </p>
          )}

          {!isShortlet && !isSale && offer.status !== 'PAID' && !isPendingApproval && (
            <FlexibleRentComingSoon
              annualRent={offer.baseRent}
              currency={offer.currency}
              compact
            />
          )}

          {isPendingApproval && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                border: '1px solid var(--shell-border, var(--border-solid))',
                background: 'var(--bg)',
                fontSize: 12.5,
                lineHeight: 1.5,
                color: 'var(--text-secondary)',
              }}
            >
              <strong style={{ color: 'var(--text)', display: 'block', marginBottom: 2 }}>
                {isShortlet
                  ? 'Waiting for host confirmation'
                  : 'Waiting for Property Manager approval'}
              </strong>
              {isShortlet
                ? 'Your dates are saved. Payment will unlock here as soon as the host confirms availability.'
                : 'You can review your breakdown and download the personalized agreement below. Signing and payment will unlock here once the manager approves your application after vetting/inspection.'}
            </div>
          )}

          {/* Tenancy Agreement (Collapsible Dropdown + PDF Download) & 3-Mode E-Signature Pad */}
          {offer.contractContent && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid var(--shell-border, var(--border-solid))',
                  background: 'var(--bg)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowContract((prev) => !prev)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: 0,
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <FileText size={15} style={{ color: 'var(--clay)', flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--text)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {offer.contractTitle || 'Tenancy Agreement'}
                  </span>
                  {offer.signedAt && (
                    <ShieldCheck size={13} style={{ color: '#16a34a', flexShrink: 0 }} />
                  )}
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 2,
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      flexShrink: 0,
                    }}
                  >
                    <span>{showContract ? 'Hide' : 'View'}</span>
                    {showContract ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadContractPdf}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--shell-border, var(--border-solid))',
                    background: '#ffffff',
                    color: 'var(--skin-primary, var(--clay))',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  <Download size={12} />
                  <span>PDF</span>
                </button>
              </div>

              {showContract && (
                offer.contractPreviewUrl ? (
                  <a
                    href={offer.contractPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 12,
                      border: '1px solid var(--shell-border, var(--border-solid))',
                      background: '#ffffff',
                      textDecoration: 'none',
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      Open the full agreement document in a new tab
                    </span>
                    <ExternalLink size={14} style={{ color: 'var(--skin-primary, var(--clay))', flexShrink: 0 }} />
                  </a>
                ) : isHtmlContract(offer.contractContent) ? (
                  <div
                    style={{
                      maxHeight: 260,
                      overflowY: 'auto',
                      padding: 16,
                      borderRadius: 12,
                      border: '1px solid var(--shell-border, var(--border-solid))',
                      background: '#ffffff',
                      fontSize: 12.5,
                      lineHeight: 1.65,
                      color: 'var(--text, #0a0a0f)',
                    }}
                    dangerouslySetInnerHTML={{
                      __html: sanitizeContractHtml(offer.contractContent),
                    }}
                  />
                ) : (
                  <div
                    style={{
                      maxHeight: 200,
                      overflowY: 'auto',
                      padding: 12,
                      borderRadius: 12,
                      border: '1px solid var(--shell-border, var(--border-solid))',
                      background: 'var(--bg)',
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {offer.contractContent}
                  </div>
                )
              )}

              {needsSignature && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    padding: 12,
                    borderRadius: 14,
                    border: '1px solid var(--shell-border, var(--border-solid))',
                    background: 'var(--shell-page-bg, var(--surface))',
                  }}
                >
                  {/* 3-Mode E-Sign Switcher: Draw | Type | Upload */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {(
                      [
                        { id: 'draw', label: 'Draw', icon: PenTool },
                        { id: 'type', label: 'Type', icon: TypeIcon },
                        { id: 'upload', label: 'Upload', icon: Upload },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = signMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSignMode(tab.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            height: 34,
                            borderRadius: 9,
                            border: active
                              ? '1.5px solid var(--skin-primary, var(--clay))'
                              : '1px solid var(--shell-border, var(--border-solid))',
                            background: active ? 'var(--shell-tint, #fbede5)' : 'var(--bg)',
                            color: active
                              ? 'var(--skin-primary, var(--clay))'
                              : 'var(--text-secondary)',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Icon size={13} />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {signMode === 'draw' && (
                    <div style={{ position: 'relative' }}>
                      <canvas
                        ref={canvasRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerLeave={handlePointerUp}
                        style={{
                          width: '100%',
                          height: 110,
                          borderRadius: 10,
                          border: '1.5px dashed var(--shell-border, var(--border-solid))',
                          background: '#ffffff',
                          touchAction: 'none',
                          display: 'block',
                          cursor: 'crosshair',
                        }}
                      />
                      {!hasDrawnStroke && (
                        <span
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            pointerEvents: 'none',
                            fontSize: 12,
                            color: 'var(--text-muted)',
                          }}
                        >
                          Draw your signature here
                        </span>
                      )}
                      {hasDrawnStroke && (
                        <button
                          type="button"
                          onClick={handleClearCanvas}
                          style={{
                            position: 'absolute',
                            top: 6,
                            right: 6,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 8px',
                            borderRadius: 8,
                            border: '1px solid var(--shell-border, var(--border-solid))',
                            background: 'rgba(255,255,255,0.9)',
                            fontSize: 11,
                            fontWeight: 600,
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                          }}
                        >
                          <RotateCcw size={11} />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  )}

                  {signMode === 'type' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <input
                        type="text"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Type your full legal name"
                        style={{
                          width: '100%',
                          height: 42,
                          padding: '0 12px',
                          borderRadius: 10,
                          border: '1px solid var(--shell-border, var(--border-solid))',
                          background: '#ffffff',
                          fontSize: 14,
                          fontFamily: 'var(--font)',
                        }}
                      />
                      {signerName.trim() && (
                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: 10,
                            background: '#ffffff',
                            border: '1px solid var(--shell-border, var(--border-solid))',
                            fontFamily: 'Georgia, "Times New Roman", serif',
                            fontStyle: 'italic',
                            fontSize: 22,
                            color: 'var(--text)',
                            textAlign: 'center',
                          }}
                        >
                          {signerName}
                        </div>
                      )}
                    </div>
                  )}

                  {signMode === 'upload' && (
                    <div>
                      {uploadedSigDataUrl ? (
                        <div
                          style={{
                            position: 'relative',
                            padding: 10,
                            borderRadius: 10,
                            background: '#ffffff',
                            border: '1px solid var(--shell-border, var(--border-solid))',
                            textAlign: 'center',
                          }}
                        >
                          <img
                            src={uploadedSigDataUrl}
                            alt="Uploaded signature"
                            style={{ maxHeight: 86, maxWidth: '100%', objectFit: 'contain' }}
                          />
                          <button
                            type="button"
                            onClick={() => setUploadedSigDataUrl(null)}
                            style={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              padding: '4px 8px',
                              borderRadius: 8,
                              border: '1px solid var(--shell-border, var(--border-solid))',
                              background: '#ffffff',
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            height: 96,
                            borderRadius: 10,
                            border: '1.5px dashed var(--shell-border, var(--border-solid))',
                            background: '#ffffff',
                            color: 'var(--text-muted)',
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          <Upload size={18} style={{ color: 'var(--clay)' }} />
                          <span>Tap to upload signature image (PNG / JPG)</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleUploadSignature}
                            style={{ display: 'none' }}
                          />
                        </label>
                      )}
                    </div>
                  )}

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      style={{ marginTop: 2 }}
                    />
                    <span>
                      I have read and agree to the tenancy agreement and itemized Total Package
                      above.
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </BottomSheetModal>

    <BottomSheetModal
      isOpen={isOpen && showDeclineConfirm}
      onClose={() => !isDeclining && setShowDeclineConfirm(false)}
      title="Decline Total Package Offer?"
      subtitle={data?.listing?.title}
      maxWidth="sm"
      footer={
        <div className="pay-alliance-sheet__footer">
          <button
            type="button"
            onClick={() => setShowDeclineConfirm(false)}
            disabled={isDeclining}
            className="pay-alliance-sheet__btn pay-alliance-sheet__btn--secondary"
          >
            Keep Offer
          </button>
          <button
            type="button"
            onClick={() => void handleDecline()}
            disabled={isDeclining}
            className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
          >
            {isDeclining ? 'Declining...' : 'Yes, Decline Offer'}
          </button>
        </div>
      }
    >
      <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)', margin: '4px 0 8px' }}>
        {offer?.status === 'SIGNED'
          ? 'You have already signed this tenancy agreement. Declining will void this signed offer and notify the property manager so they can send a revised package. Your inquiry will stay active.'
          : 'Declining this offer lets the property manager know you do not accept these terms so they can adjust the fees and send a revised Total Package. Your inquiry will remain active.'}
      </p>
    </BottomSheetModal>
    </>
  );
}
