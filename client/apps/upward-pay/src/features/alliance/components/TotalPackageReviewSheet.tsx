'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, ShieldCheck, CreditCard, ExternalLink } from 'lucide-react';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import { useToast } from '@/components/common/Toast';
import { request } from '@/lib/api-client';
import { useAuth } from '@/features/auth/AuthContext';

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
    currency?: string;
  };
  offer: {
    uuid: string;
    status: 'SENT' | 'SIGNED' | 'PAID' | 'DECLINED' | 'EXPIRED';
    baseRent: number;
    commissionAmount: number;
    otherFeesTotal: number;
    totalPackageAmount: number;
    currency: string;
    contractTitle?: string | null;
    contractContent?: string | null;
    contractPreviewUrl?: string | null;
    isExternalDocument?: boolean;
    signedByName?: string | null;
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

export function TotalPackageReviewSheet({
  isOpen,
  onClose,
  referralUuid,
  onCompleted,
}: TotalPackageReviewSheetProps) {
  const toast = useToast();
  const { user } = useAuth();

  const [data, setData] = useState<TenantOfferData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);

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
      if (!signerName && defaultFullName) {
        setSignerName(defaultFullName);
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
      void loadOffer();
    }
  }, [isOpen, referralUuid]);

  const formatMoney = (amount: number, currency = 'NGN') => {
    const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${sym}${Math.round(amount).toLocaleString()}`;
  };

  const offer = data?.offer;
  const needsSignature = Boolean(offer?.contractContent && offer?.status === 'SENT');
  const canPay = Boolean(offer && (offer.status === 'SIGNED' || (!offer.contractContent && offer.status === 'SENT')));

  const handleSign = async () => {
    if (!referralUuid || !signerName.trim()) {
      toast.error('Please enter your full name to sign');
      return;
    }
    if (!agreedTerms) {
      toast.error('Please confirm you have read and agree to the tenancy terms');
      return;
    }
    setIsSigning(true);
    try {
      await request(`/user/alliance/journeys/${referralUuid}/offer/sign`, {
        method: 'POST',
        body: JSON.stringify({ signedByName: signerName.trim() }),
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
    if (!referralUuid) return;
    setIsPaying(true);
    try {
      await request(`/user/alliance/journeys/${referralUuid}/offer/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: 'WALLET' }),
      });
      toast.success('Total Package paid! Your home has been secured.');
      await loadOffer();
      onCompleted?.();
    } catch (err: any) {
      toast.error(err?.message || 'Payment failed');
    } finally {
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
      toast.success('Offer declined. The manager has been notified.');
      onCompleted?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to decline offer');
    } finally {
      setIsDeclining(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      title="Total Package Offer"
      subtitle={data?.listing?.title}
      maxWidth="md"
      footer={
        offer && offer.status !== 'PAID' && offer.status !== 'DECLINED' ? (
          <div className="pay-alliance-sheet__footer">
            <button
              type="button"
              onClick={() => void handleDecline()}
              disabled={isDeclining || isSigning || isPaying}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--secondary"
            >
              {isDeclining ? 'Declining...' : 'Decline'}
            </button>

            {needsSignature ? (
              <button
                type="button"
                onClick={() => void handleSign()}
                disabled={isSigning || !agreedTerms || !signerName.trim()}
                className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
              >
                {isSigning ? 'Signing...' : 'Sign Agreement'}
              </button>
            ) : canPay ? (
              <button
                type="button"
                onClick={() => void handlePay()}
                disabled={isPaying}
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
                <div>Total Package Paid &amp; Home Secured</div>
                {offer.paymentReference && (
                  <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 2 }}>
                    Ref: {offer.paymentReference}
                  </div>
                )}
              </div>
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
              Itemized Total Package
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
              <strong style={{ fontSize: 14, color: 'var(--text)' }}>Total Package</strong>
              <strong style={{ fontSize: 19, color: 'var(--skin-primary, var(--clay))' }}>
                {formatMoney(offer.totalPackageAmount, offer.currency)}
              </strong>
            </div>
          </div>

          {offer.notes && (
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0 }}>
              <strong>Note from Manager:</strong> {offer.notes}
            </p>
          )}

          {/* Tenancy Agreement E-Signature Box */}
          {offer.contractContent && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--text)',
                  }}
                >
                  <FileText size={15} style={{ color: 'var(--clay)' }} />
                  <span>{offer.contractTitle || 'Tenancy Agreement'}</span>
                </span>
                {offer.signedAt && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#16a34a',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <ShieldCheck size={13} />
                    <span>Signed</span>
                  </span>
                )}
              </div>

              {offer.contractPreviewUrl ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <iframe
                    src={offer.contractPreviewUrl}
                    title={offer.contractTitle || 'Tenancy Agreement'}
                    style={{
                      width: '100%',
                      height: 220,
                      borderRadius: 12,
                      border: '1px solid var(--shell-border, var(--border-solid))',
                      background: '#ffffff',
                    }}
                  />
                  <a
                    href={offer.contractPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: 'var(--skin-primary, var(--clay))',
                      textDecoration: 'none',
                      alignSelf: 'flex-start',
                    }}
                  >
                    <span>Open Full Agreement</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              ) : (
                <div
                  style={{
                    maxHeight: 160,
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
              )}

              {needsSignature && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Type your full legal name to sign"
                    style={{
                      width: '100%',
                      height: 44,
                      padding: '0 14px',
                      borderRadius: 12,
                      border: '1px solid var(--shell-border, var(--border-solid))',
                      background: 'var(--bg)',
                      fontSize: 14,
                      fontFamily: 'var(--font)',
                    }}
                  />
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      style={{ marginTop: 3 }}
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
  );
}
