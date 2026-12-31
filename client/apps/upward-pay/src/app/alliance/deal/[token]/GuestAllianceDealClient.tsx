'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  MapPin,
  PenTool,
  RotateCcw,
  ShieldCheck,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { UpwardLogo } from '@/components/PoweredByUpward';
import { useToast } from '@/components/common/Toast';
import { request } from '@/lib/api-client';
import { isHtmlContract, sanitizeContractHtml } from '@/features/alliance/utils/sanitizeContractHtml';
import { openPaystackInline } from '@/features/goals/utils/paystackInline';
import { PasswordStrengthMeter } from '@/features/auth/component/signup/PasswordStrengthMeter';
import { useAuth } from '@/features/auth/AuthContext';

type SignMode = 'draw' | 'type' | 'upload';

interface DealItem {
  id: number;
  label: string;
  category: string;
  amount: number;
}

interface GuestDealPayload {
  token: string;
  referralUuid: string;
  stage: string;
  status: string;
  clientName: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  accountState: 'CLAIMED' | 'UNCLAIMED' | 'EXISTING_ACCOUNT' | 'GUEST';
  listing: {
    uuid: string;
    title: string;
    intent: string;
    shortletConfig?: {
      minNights?: number;
      maxGuests?: number;
      checkInTime?: string;
      checkOutTime?: string;
      houseRules?: string | null;
    } | null;
    titleDocumentType?: string | null;
    status: string;
    price: number;
    currency: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    primaryImageUrl?: string | null;
  };
  pm: {
    displayName: string;
    pmTitle?: string | null;
    phone?: string | null;
  };
  offer: {
    uuid: string;
    status: 'PENDING_APPROVAL' | 'SENT' | 'SIGNED' | 'PAID' | 'DECLINED' | 'EXPIRED';
    baseRent: number;
    otherFeesTotal: number;
    totalPackageAmount: number;
    currency: string;
    contractTitle?: string | null;
    contractContent?: string | null;
    contractPreviewUrl?: string | null;
    signedByName?: string | null;
    signedAt?: string | null;
    paidAt?: string | null;
    paymentReference?: string | null;
    checkInDate?: string | null;
    checkOutDate?: string | null;
    nightsCount?: number | null;
    guestsCount?: number | null;
    isDepositOnly?: boolean;
    notes?: string | null;
    items: DealItem[];
  } | null;
}

function formatMoney(amount?: number | null, currency = 'NGN'): string {
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
  return `${sym}${Math.round(Number(amount || 0)).toLocaleString()}`;
}

function formatLocation(listing: GuestDealPayload['listing']): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of [listing.address, listing.city, listing.state, listing.country]) {
    const clean = String(part || '').trim();
    if (!clean) continue;
    for (const token of clean.split(',').map((t) => t.trim()).filter(Boolean)) {
      const key = token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(token);
      }
    }
  }
  return out.join(', ');
}

export function GuestAllianceDealClient() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const { user, isLoggedIn, logout } = useAuth();
  const token = String(params?.token || '');
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);

  const [deal, setDeal] = useState<GuestDealPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showContract, setShowContract] = useState(false);
  const [agreedHouseRules, setAgreedHouseRules] = useState(false);

  // Zero-offset signature pad state
  const [signMode, setSignMode] = useState<SignMode>('draw');
  const [signerName, setSignerName] = useState('');
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [uploadedSigDataUrl, setUploadedSigDataUrl] = useState<string | null>(null);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  // Claim password state
  const [claimToken, setClaimToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimedEmail, setClaimedEmail] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const loadDeal = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await request<{ data: GuestDealPayload }>(`/public/alliance/deal/${token}`);
      setDeal(res.data);
      setSignerName((prev) => prev || res.data.clientName || '');
    } catch (err: any) {
      setError(err?.message || 'Deal room not found or link has expired.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDeal();
  }, [token]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e3a8a';
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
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
      toast.error('Please upload a PNG or JPG image of your signature.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setUploadedSigDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPdf = () => {
    const offer = deal?.offer;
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

  const offer = deal?.offer;
  const isArchived = deal?.listing?.status === 'ARCHIVED' && offer?.status !== 'PAID';
  const hasValidSignature =
    signMode === 'draw'
      ? hasDrawnStroke
      : signMode === 'type'
        ? signerName.trim().length >= 2
        : Boolean(uploadedSigDataUrl);

  const handleSign = async () => {
    if (!offer || !agreedTerms || !hasValidSignature) return;
    let signatureData: string | undefined;
    if (signMode === 'draw' && canvasRef.current) {
      signatureData = canvasRef.current.toDataURL('image/png');
    } else if (signMode === 'upload' && uploadedSigDataUrl) {
      signatureData = uploadedSigDataUrl;
    } else {
      signatureData = `TYPED:${signerName.trim()}`;
    }

    setIsSigning(true);
    try {
      await request(`/public/alliance/deal/${token}/sign`, {
        method: 'POST',
        body: JSON.stringify({
          signedByName: signerName.trim() || deal?.clientName || 'Tenant',
          signatureData,
        }),
      });
      toast.success('Agreement signed. You can now proceed to payment.');
      await loadDeal();
    } catch (err: any) {
      toast.error(err?.message || 'Could not sign agreement');
    } finally {
      setIsSigning(false);
    }
  };

  const handlePay = async () => {
    if (!offer) return;
    setIsPaying(true);
    try {
      const initRes = await request<{
        data: { accessCode?: string; reference: string; amount: number };
      }>(`/public/alliance/deal/${token}/pay/initialize`, {
        method: 'POST',
      });
      const init = initRes.data;
      if (!init?.accessCode) {
        throw new Error('Could not start Paystack checkout.');
      }

      const verifiedRef = await openPaystackInline(init.accessCode, init.amount);

      const payRes = await request<{
        data: { canClaimPassword?: boolean; claimToken?: string | null; email?: string | null };
      }>(`/public/alliance/deal/${token}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentReference: verifiedRef || init.reference,
          paymentMethod: 'TRANSFER',
        }),
      });

      if (payRes.data?.canClaimPassword && payRes.data?.claimToken) {
        setClaimToken(payRes.data.claimToken);
      }
      toast.success('Payment confirmed! Welcome to your new home.');
      await loadDeal();
    } catch (err: any) {
      if (err?.message === 'Payment cancelled') {
        toast.info('Payment cancelled. You can return to this link anytime.');
      } else {
        toast.error(err?.message || 'Payment verification failed');
      }
    } finally {
      setIsPaying(false);
    }
  };

  const handleClaimPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimToken || password.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    setIsClaiming(true);
    try {
      const res = await request<{ data: { success: boolean; email: string } }>(
        `/public/alliance/deal/${token}/claim`,
        {
          method: 'POST',
          body: JSON.stringify({ claimToken, password }),
        },
      );
      setClaimedEmail(res.data?.email || deal?.clientEmail || '');
      toast.success('Password set! You can now sign in to My Home.');
    } catch (err: any) {
      toast.error(err?.message || 'Could not set password.');
    } finally {
      setIsClaiming(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 size={24} className="animate-spin" style={{ color: 'var(--clay)' }} />
      </div>
    );
  }

  if (error || !deal) {
    return (
      <div style={{ maxWidth: 480, margin: '64px auto', padding: '0 16px', textAlign: 'center' }}>
        <div
          style={{
            background: '#ffffff',
            borderRadius: 18,
            border: '1px solid var(--border-solid, #e2ddd7)',
            padding: '36px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <AlertCircle size={32} color="#dc2626" />
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Deal Room Unavailable</h1>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {error || 'This link could not be found.'}
          </p>
          <Link
            href="/alliance"
            style={{
              marginTop: 8,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: 40,
              padding: '0 20px',
              borderRadius: 10,
              background: 'var(--clay)',
              color: '#ffffff',
              textDecoration: 'none',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Browse Apartments
          </Link>
        </div>
      </div>
    );
  }

  const locationText = formatLocation(deal.listing);

  return (
    <div
      style={{
        maxWidth: 580,
        margin: '0 auto',
        padding: '20px 16px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        boxSizing: 'border-box',
      }}
    >
      {/* Minimal Brand Header */}
      {(() => {
        const dealEmailLower = (deal.clientEmail || '').trim().toLowerCase();
        const userEmailLower = (user?.email || '').trim().toLowerCase();
        const isDifferentUser = Boolean(
          isLoggedIn && userEmailLower && dealEmailLower && userEmailLower !== dealEmailLower,
        );
        const dealRedirect = encodeURIComponent(`/alliance/deal/${token}`);
        const signInHref = deal.clientEmail
          ? `/login?email=${encodeURIComponent(deal.clientEmail)}&redirect=${dealRedirect}`
          : `/login?redirect=${dealRedirect}`;

        return (
          <>
            {isLoggedIn ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.history.length > 1) {
                      router.back();
                    } else {
                      router.push('/dashboard/alliance?tab=deals');
                    }
                  }}
                  className="pay-alliance-detail__back-btn"
                  aria-label="Go back"
                >
                  <ArrowLeft size={16} />
                  <span>Back</span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <UpwardLogo size={26} />
                  <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Upward</span>
                </div>
                <Link
                  href={signInHref}
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    textDecoration: 'none',
                  }}
                >
                  Sign In
                </Link>
              </div>
            )}

            {isDifferentUser && (
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 12,
                  padding: '10px 14px',
                  fontSize: 12.5,
                  color: '#92400e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  Signed in as <strong>{user?.email}</strong>. This Deal Room is for{' '}
                  <strong>{deal.clientEmail}</strong>.
                </span>
                <button
                  type="button"
                  disabled={isSwitchingAccount}
                  onClick={async () => {
                    setIsSwitchingAccount(true);
                    try {
                      await logout();
                    } finally {
                      router.push(signInHref);
                    }
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#92400e',
                    fontWeight: 700,
                    fontSize: 12.5,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isSwitchingAccount ? 'Switching...' : 'Switch account'}
                </button>
              </div>
            )}
          </>
        );
      })()}

      {/* Listing Summary Card */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid var(--border-solid, #e7e5e4)',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        {deal.listing.primaryImageUrl && (
          <div style={{ width: '100%', aspectRatio: '16 / 9', background: '#f3f4f6' }}>
            <img
              src={deal.listing.primaryImageUrl}
              alt={deal.listing.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        )}
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--clay)' }}>
            {deal.listing.intent === 'SHORTLET'
              ? 'Booking Room'
              : deal.listing.intent === 'SALE'
                ? 'Purchase Room'
                : 'Deal Room'}{' '}
            · {deal.pm.displayName}
          </span>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: 'var(--text)' }}>
            {deal.listing.title}
          </h1>
          {deal.listing.intent === 'SHORTLET' && offer?.checkInDate && offer?.checkOutDate && (
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', marginTop: 2 }}>
              {new Date(offer.checkInDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
              {' '}to{' '}
              {new Date(offer.checkOutDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
              {' '}· {offer.nightsCount || 1} night{(offer.nightsCount || 1) > 1 ? 's' : ''}
              {' '}· {offer.guestsCount || 1} guest{(offer.guestsCount || 1) > 1 ? 's' : ''}
            </div>
          )}
          {locationText && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <MapPin size={13} style={{ flexShrink: 0, color: 'var(--clay)' }} />
              <span>{locationText}</span>
            </div>
          )}
        </div>
      </div>

      {/* Closed / Archived / No Offer Notice */}
      {isArchived ? (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--border-solid, #e7e5e4)',
            borderRadius: 16,
            padding: 20,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>Listing No Longer Available</div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              This property has already been taken or archived. Reach out to {deal.pm.displayName} for similar options.
            </p>
          </div>
        </div>
      ) : (deal.status === 'CLOSED' || deal.status === 'LOST' || deal.stage === 'LOST') &&
        offer?.status !== 'PAID' ? (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--border-solid, #e7e5e4)',
            borderRadius: 16,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                {deal.listing.intent === 'SHORTLET'
                  ? 'Booking Request Closed'
                  : 'Inquiry Closed'}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                This {deal.listing.intent === 'SHORTLET' ? 'booking request' : 'property inquiry'} was
                closed by {deal.pm.displayName}, so any previous offer is no longer active. You can
                explore other verified listings on Upward anytime.
              </p>
            </div>
          </div>
          <Link
            href={user ? '/dashboard/alliance' : '/alliance'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              height: 40,
              padding: '0 16px',
              borderRadius: 10,
              background: 'var(--clay)',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 700,
              textDecoration: 'none',
              alignSelf: 'flex-start',
            }}
          >
            <span>Browse Other Apartments</span>
          </Link>
        </div>
      ) : !offer ? (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--border-solid, #e7e5e4)',
            borderRadius: 16,
            padding: 20,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <Clock size={20} style={{ color: 'var(--clay)', flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>Inquiry Received</div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {deal.pm.displayName} has your request and will reach out to schedule an inspection and share your package details here.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Total Package Breakdown */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid var(--border-solid, #e7e5e4)',
              borderRadius: 16,
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
              {deal.listing.intent === 'SHORTLET'
                ? 'Booking Cost Breakdown'
                : deal.listing.intent === 'SALE'
                  ? offer.isDepositOnly
                    ? 'Reservation Deposit Breakdown'
                    : 'Purchase Breakdown'
                  : 'Total Package Breakdown'}
            </div>
            {(offer.items || []).map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{item.label}</span>
                <strong style={{ color: 'var(--text)', flexShrink: 0 }}>
                  {formatMoney(item.amount, offer.currency)}
                </strong>
              </div>
            ))}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                paddingTop: 10,
                borderTop: '1px solid var(--border-solid, #e7e5e4)',
                fontSize: 15,
              }}
            >
              <strong style={{ color: 'var(--text)' }}>
                {deal.listing.intent === 'SHORTLET'
                  ? 'Total Stay'
                  : deal.listing.intent === 'SALE'
                    ? 'Total Due'
                    : 'Total Package'}
              </strong>
              <strong style={{ color: 'var(--clay)', flexShrink: 0 }}>
                {formatMoney(offer.totalPackageAmount, offer.currency)}
              </strong>
            </div>
          </div>

          {/* Collapsible Personalized Tenancy Agreement + PDF Download */}
          {offer.contractContent && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-solid, #e7e5e4)',
                borderRadius: 16,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '12px 16px',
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
                  <FileText size={16} style={{ color: 'var(--clay)', flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: 'var(--text)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {offer.contractTitle || 'Tenancy Agreement'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>
                    <span>{showContract ? 'Hide' : 'View'}</span>
                    {showContract ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-solid, #e2ddd7)',
                    background: '#ffffff',
                    color: 'var(--clay)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Download size={13} />
                  <span>PDF</span>
                </button>
              </div>

              {showContract && !offer.contractPreviewUrl && (
                <div
                  style={{
                    borderTop: '1px solid var(--border-solid, #e7e5e4)',
                    padding: 16,
                    maxHeight: 320,
                    overflowY: 'auto',
                    fontSize: 12.5,
                    lineHeight: 1.65,
                    color: 'var(--text)',
                    whiteSpace: isHtmlContract(offer.contractContent) ? 'normal' : 'pre-wrap',
                  }}
                  dangerouslySetInnerHTML={
                    isHtmlContract(offer.contractContent)
                      ? { __html: sanitizeContractHtml(offer.contractContent) }
                      : undefined
                  }
                >
                  {isHtmlContract(offer.contractContent) ? undefined : offer.contractContent}
                </div>
              )}
            </div>
          )}

          {/* Status-Driven Action Panel */}
          {offer.status === 'PENDING_APPROVAL' && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-solid, #e7e5e4)',
                borderRadius: 16,
                padding: 18,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
              }}
            >
              <Lock size={19} style={{ color: 'var(--clay)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>
                  Waiting for Property Manager approval
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  You can preview your package and download the agreement above right now. Once {deal.pm.displayName} confirms after inspection and vetting, signing and payment will unlock right here. We will email you immediately.
                </p>
              </div>
            </div>
          )}

          {offer.status === 'SENT' && offer.contractContent && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-solid, #e7e5e4)',
                borderRadius: 16,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ fontSize: 14.5, fontWeight: 700 }}>Sign Agreement</div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {(
                  [
                    { id: 'draw', label: 'Draw', icon: PenTool },
                    { id: 'type', label: 'Type', icon: TypeIcon },
                    { id: 'upload', label: 'Upload', icon: Upload },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = signMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSignMode(item.id)}
                      style={{
                        height: 36,
                        borderRadius: 9,
                        border: `1px solid ${active ? 'var(--clay)' : 'var(--border-solid, #e2ddd7)'}`,
                        background: active ? 'rgba(217,119,87,0.08)' : '#ffffff',
                        color: active ? 'var(--clay)' : 'var(--text-secondary)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size={13} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                className="pay-alliance-modal__input"
                placeholder="Full legal name"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
              />

              {signMode === 'draw' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div
                    style={{
                      border: '1px solid var(--border-solid, #d6d3d1)',
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: '#ffffff',
                    }}
                  >
                    <canvas
                      ref={canvasRef}
                      width={760}
                      height={220}
                      style={{ display: 'block', width: '100%', height: 120, touchAction: 'none', cursor: 'crosshair' }}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    style={{
                      alignSelf: 'flex-end',
                      background: 'none',
                      border: 'none',
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Clear pad</span>
                  </button>
                </div>
              )}

              {signMode === 'type' && (
                <div
                  style={{
                    minHeight: 72,
                    borderRadius: 10,
                    border: '1px dashed var(--border-solid, #d6d3d1)',
                    background: '#faf9f5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: "'Georgia', serif",
                    fontStyle: 'italic',
                    fontSize: 26,
                    color: '#1e3a8a',
                    padding: '10px 14px',
                  }}
                >
                  {signerName.trim() || 'Your signature'}
                </div>
              )}

              {signMode === 'upload' && (
                <label
                  style={{
                    minHeight: 96,
                    borderRadius: 10,
                    border: '1.5px dashed var(--border-solid, #d6d3d1)',
                    background: '#faf9f5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 12,
                  }}
                >
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUploadSignature} />
                  {uploadedSigDataUrl ? (
                    <img src={uploadedSigDataUrl} alt="Signature" style={{ maxHeight: 72, objectFit: 'contain' }} />
                  ) : (
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      Tap to upload signature image
                    </span>
                  )}
                </label>
              )}

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  style={{ marginTop: 2 }}
                />
                <span>I have reviewed the Total Package breakdown and agree to the tenancy terms.</span>
              </label>

              <button
                type="button"
                disabled={!agreedTerms || !hasValidSignature || isSigning}
                onClick={handleSign}
                className="pay-alliance-modal__submit-btn"
                style={{ width: '100%' }}
              >
                {isSigning ? <Loader2 size={15} className="animate-spin" /> : <PenTool size={15} />}
                <span>{isSigning ? 'Signing...' : 'Sign Agreement'}</span>
              </button>
            </div>
          )}

          {(offer.status === 'SIGNED' || (offer.status === 'SENT' && !offer.contractContent)) && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-solid, #e7e5e4)',
                borderRadius: 16,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              {deal.listing.intent === 'SHORTLET' &&
                !offer.contractContent &&
                deal.listing.shortletConfig?.houseRules && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--bg)',
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                      House Rules
                    </div>
                    <div style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>
                      {deal.listing.shortletConfig.houseRules}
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

              {offer.signedAt && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#16a34a' }}>
                  <ShieldCheck size={15} />
                  <span>Agreement signed by {offer.signedByName || deal.clientName}</span>
                </div>
              )}

              <button
                type="button"
                disabled={
                  isPaying ||
                  Boolean(
                    deal.listing.intent === 'SHORTLET' &&
                      !offer.contractContent &&
                      deal.listing.shortletConfig?.houseRules &&
                      !agreedHouseRules,
                  )
                }
                onClick={handlePay}
                className="pay-alliance-modal__submit-btn"
                style={{ width: '100%' }}
              >
                {isPaying ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}
                <span>
                  {isPaying
                    ? 'Processing...'
                    : `Pay ${formatMoney(offer.totalPackageAmount, offer.currency)} via Paystack`}
                </span>
              </button>
            </div>
          )}

          {offer.status === 'PAID' && (() => {
            const isShortletDeal = deal.listing.intent === 'SHORTLET';
            const isSaleDeal = deal.listing.intent === 'SALE';
            const isRentDeal = !isShortletDeal && !isSaleDeal;
            const targetPath = isRentDeal ? '/dashboard/my-home' : '/dashboard/alliance?tab=deals';
            const targetLabel = isRentDeal ? 'Go to My Home' : 'View in My Deals';
            const confirmHeading = isShortletDeal
              ? 'Booking Confirmed'
              : isSaleDeal
                ? offer.isDepositOnly
                  ? 'Reservation Deposit Paid'
                  : 'Purchase Secured'
                : 'Payment Confirmed';
            const confirmSub = isShortletDeal
              ? 'Your stay is locked in. Save your check-in details below.'
              : isSaleDeal
                ? 'Your payment receipt and agreement are saved in My Deals.'
                : 'Your Total Package is paid and your home is ready in My Home.';
            return (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid rgba(22, 163, 74, 0.25)',
                borderRadius: 16,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={26} color="#16a34a" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800 }}>{confirmHeading}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {confirmSub}
                  </div>
                </div>
              </div>

              {isShortletDeal && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'var(--bg)',
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div>
                    <strong>Check-in:</strong>{' '}
                    {deal.listing.shortletConfig?.checkInTime || '2:00 PM'} ·{' '}
                    <strong>Check-out:</strong>{' '}
                    {deal.listing.shortletConfig?.checkOutTime || '12:00 PM'}
                  </div>
                  {deal.pm.phone && (
                    <div>
                      <strong>Host contact:</strong> {deal.pm.phone}
                    </div>
                  )}
                  {offer.paymentReference && (
                    <div>
                      <strong>Booking ref:</strong> {offer.paymentReference}
                    </div>
                  )}
                  {deal.listing.shortletConfig?.houseRules && (
                    <div style={{ marginTop: 6, whiteSpace: 'pre-line' }}>
                      <strong>House rules:</strong>
                      {'\n'}
                      {deal.listing.shortletConfig.houseRules}
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const dealEmailLower = (deal.clientEmail || '').trim().toLowerCase();
                const userEmailLower = (user?.email || '').trim().toLowerCase();
                const isDifferentUser = Boolean(
                  isLoggedIn && userEmailLower && dealEmailLower && userEmailLower !== dealEmailLower,
                );
                const isAuthenticatedOwner = Boolean(isLoggedIn && !isDifferentUser);
                const postLoginRedirect = encodeURIComponent(targetPath);
                const loginTarget = deal.clientEmail
                  ? `/login?email=${encodeURIComponent(deal.clientEmail)}&redirect=${postLoginRedirect}`
                  : `/login?redirect=${postLoginRedirect}`;

                if (isAuthenticatedOwner) {
                  return (
                    <Link
                      href={targetPath}
                      className="pay-alliance-modal__submit-btn"
                      style={{ width: '100%', textDecoration: 'none' }}
                    >
                      {targetLabel}
                    </Link>
                  );
                }

                if (claimedEmail) {
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 13, color: '#16a34a', fontWeight: 600 }}>
                        Account activated for {claimedEmail}.
                      </div>
                      <Link
                        href={`/login?email=${encodeURIComponent(claimedEmail)}&redirect=${postLoginRedirect}`}
                        className="pay-alliance-modal__submit-btn"
                        style={{ width: '100%', textDecoration: 'none' }}
                      >
                        {isRentDeal ? 'Sign In to My Home' : 'Sign In to My Deals'}
                      </Link>
                    </div>
                  );
                }

                if (claimToken) {
                  return (
                    <form onSubmit={handleClaimPassword} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        Set a password to access My Home, receipts &amp; rent reminders
                      </div>
                      <div className="input-with-icon">
                        <Lock size={17} />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          minLength={8}
                          required
                          autoComplete="new-password"
                          placeholder="Create a password (min. 8 characters)"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="password-toggle"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                      {password.length > 0 && <PasswordStrengthMeter password={password} />}
                      <button
                        type="submit"
                        disabled={isClaiming}
                        className="pay-alliance-modal__submit-btn"
                        style={{ width: '100%' }}
                      >
                        {isClaiming ? 'Saving...' : 'Activate Account'}
                      </button>
                    </form>
                  );
                }

                return (
                  <Link
                    href={loginTarget}
                    className="pay-alliance-modal__submit-btn"
                    style={{ width: '100%', textDecoration: 'none' }}
                  >
                    {deal.accountState === 'UNCLAIMED'
                      ? 'Claim Account & Sign In'
                      : isRentDeal
                        ? 'Sign In to My Home'
                        : 'Sign In to My Deals'}
                  </Link>
                );
              })()}
            </div>
            );
          })()}

          {(offer.status === 'DECLINED' || offer.status === 'EXPIRED') && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-solid, #e7e5e4)',
                borderRadius: 16,
                padding: 18,
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}
            >
              This offer is {offer.status.toLowerCase()}. Please contact {deal.pm.displayName} if you would like to continue.
            </div>
          )}
        </>
      )}
    </div>
  );
}
