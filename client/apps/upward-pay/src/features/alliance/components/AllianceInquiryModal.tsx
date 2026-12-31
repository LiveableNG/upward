'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Send, CheckCircle2, ShieldCheck, ArrowRight, FileText } from 'lucide-react';
import { useSubmitAllianceInquiry } from '../hooks/useAllianceMarketplace';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import type {
  AllianceListingIntent,
  AllianceShortletConfig,
  PublicPmProfile,
} from '../types/alliance.types';

interface AllianceInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  listingUuid: string;
  listingTitle: string;
  listingIntent?: AllianceListingIntent;
  unitPrice?: number | null;
  currency?: string;
  packageFees?: Array<{ label: string; category: string; amount: number }>;
  shortletConfig?: AllianceShortletConfig | null;
  bookedDateRanges?: Array<{ checkInDate: string; checkOutDate: string }>;
  referralToken?: string;
  referringPm?: PublicPmProfile;
  initialClientName?: string;
  initialClientEmail?: string;
  initialCheckInDate?: string;
  initialCheckOutDate?: string;
  initialGuestsCount?: number;
  isGuest?: boolean;
  signupHref?: string;
  loginHref?: string;
}

export const AllianceInquiryModal: React.FC<AllianceInquiryModalProps> = ({
  isOpen,
  onClose,
  listingUuid,
  listingTitle,
  listingIntent = 'RENT',
  unitPrice = 0,
  currency = 'NGN',
  packageFees = [],
  shortletConfig,
  bookedDateRanges = [],
  referralToken,
  referringPm,
  initialClientName = '',
  initialClientEmail = '',
  initialCheckInDate,
  initialCheckOutDate,
  initialGuestsCount,
  isGuest = false,
  signupHref,
  loginHref,
}) => {
  const router = useRouter();
  const isShortlet = listingIntent === 'SHORTLET';
  const isSale = listingIntent === 'SALE';
  const isInstantBook = isShortlet && !shortletConfig?.requireHostApproval;
  const minNights = Math.max(1, Number(shortletConfig?.minNights || 1));
  const maxGuests = Math.max(1, Number(shortletConfig?.maxGuests || 2));

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultCheckOutIso = new Date(Date.now() + minNights * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const [clientName, setClientName] = useState(initialClientName);
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState(initialClientEmail);
  const [message, setMessage] = useState('');
  const [checkInDate, setCheckInDate] = useState(initialCheckInDate || todayIso);
  const [checkOutDate, setCheckOutDate] = useState(initialCheckOutDate || defaultCheckOutIso);
  const [guestsCount, setGuestsCount] = useState(initialGuestsCount || 1);
  const [isSuccess, setIsSuccess] = useState(false);
  const [dealUrl, setDealUrl] = useState<string | null>(null);
  const [offerGenerated, setOfferGenerated] = useState(false);
  const [instantBooked, setInstantBooked] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialCheckInDate) setCheckInDate(initialCheckInDate);
    if (initialCheckOutDate) setCheckOutDate(initialCheckOutDate);
    if (initialGuestsCount && initialGuestsCount >= 1) setGuestsCount(initialGuestsCount);
  }, [isOpen, initialCheckInDate, initialCheckOutDate, initialGuestsCount]);

  const nightsCount =
    checkInDate && checkOutDate
      ? Math.round(
          (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
            (24 * 60 * 60 * 1000),
        )
      : 0;

  const overlapConflict = isShortlet && checkInDate && checkOutDate && nightsCount > 0
    ? bookedDateRanges.find(
        (range) => range.checkInDate < checkOutDate && range.checkOutDate > checkInDate,
      )
    : undefined;

  const staySubtotal = isShortlet
    ? Math.max(0, Math.round(Number(unitPrice || 0) * Math.max(0, nightsCount)))
    : 0;
  const extraFeesTotal = isShortlet
    ? packageFees.reduce((sum, f) => sum + (Number(f.amount) || 0), 0)
    : 0;
  const estimatedTotal = staySubtotal + extraFeesTotal;
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';

  useEffect(() => {
    if (initialClientName && !clientName) {
      setClientName(initialClientName);
    }
  }, [initialClientName]);

  useEffect(() => {
    if (initialClientEmail && !clientEmail) {
      setClientEmail(initialClientEmail);
    }
  }, [initialClientEmail]);

  const { mutate: submitInquiry, isPending } = useSubmitAllianceInquiry();

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!clientName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!clientPhone.trim()) {
      setErrorMessage('Please enter your phone or WhatsApp number.');
      return;
    }
    if (!clientEmail.trim() || !clientEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address for your offer and receipts.');
      return;
    }

    if (isShortlet) {
      if (!checkInDate || !checkOutDate || nightsCount < 1) {
        setErrorMessage('Please choose valid check-in and check-out dates.');
        return;
      }
      if (nightsCount < minNights) {
        setErrorMessage(`Minimum stay for this shortlet is ${minNights} night${minNights > 1 ? 's' : ''}.`);
        return;
      }
      if (overlapConflict) {
        setErrorMessage(
          `Those dates overlap a confirmed booking (${overlapConflict.checkInDate} to ${overlapConflict.checkOutDate}).`,
        );
        return;
      }
    }

    submitInquiry(
      {
        listingUuid,
        data: {
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim(),
          message:
            message.trim() ||
            (isShortlet
              ? `I would like to book this shortlet for ${nightsCount} night${nightsCount > 1 ? 's' : ''}.`
              : isSale
                ? 'I am interested in purchasing this property and would like to arrange an inspection.'
                : 'I am interested in this apartment and would like to arrange an inspection or proceed.'),
          referralToken: referralToken || undefined,
          ...(isShortlet
            ? {
                checkInDate,
                checkOutDate,
                guestsCount,
              }
            : {}),
        },
      },
      {
        onSuccess: (res: any) => {
          const targetDealUrl = res?.dealUrl || null;
          const isInstant = Boolean(res?.instantBook);
          setDealUrl(targetDealUrl);
          setOfferGenerated(Boolean(res?.offerGenerated));
          setInstantBooked(isInstant);
          setIsSuccess(true);
          if (isInstant && targetDealUrl) {
            setTimeout(() => {
              handleClose();
              router.push(targetDealUrl);
            }, 650);
          }
        },
        onError: (err: any) => {
          setErrorMessage(
            err.message || 'Failed to submit inquiry. Please try again.',
          );
        },
      },
    );
  };

  const handleClose = () => {
    setIsSuccess(false);
    setErrorMessage(null);
    setDealUrl(null);
    setOfferGenerated(false);
    onClose();
  };

  return (
    <BottomSheetModal isOpen={isOpen} onClose={handleClose} maxWidth="460px">
      {isSuccess ? (
        <div
          style={{
            textAlign: 'center',
            padding: '16px 0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'rgba(22, 163, 74, 0.1)',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircle2 size={32} />
          </div>
          <h3 className="pay-alliance-modal__title">
            {instantBooked
              ? 'Dates Available — Opening Checkout'
              : isShortlet
                ? 'Booking Request Sent'
                : 'Interest Sent'}
          </h3>
          <p className="pay-alliance-modal__subtitle" style={{ maxWidth: '360px' }}>
            {instantBooked
              ? 'Taking you straight to your Booking Room to accept house rules and complete payment.'
              : isShortlet
                ? 'Your dates are saved in your Booking Room. We emailed you the link and will notify you once the host confirms availability.'
                : offerGenerated
                  ? 'Your Total Package breakdown and personalized agreement preview are ready in your Deal Room. We also emailed you the link.'
                  : 'The agent has received your details and will reach out to you shortly. We emailed you a link to track your inquiry.'}
          </p>
          {referringPm && (
            <div
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                background: 'rgba(217, 119, 87, 0.08)',
                border: '1px solid rgba(217, 119, 87, 0.2)',
                borderRadius: '12px',
                padding: '10px 14px',
                fontSize: '12.5px',
                lineHeight: 1.4,
                color: 'var(--text)',
                textAlign: 'left',
                marginTop: '4px',
              }}
            >
              <ShieldCheck size={16} style={{ color: 'var(--clay)', flexShrink: 0 }} />
              <span>
                Referred by <strong>{referringPm.displayName}</strong>
              </span>
            </div>
          )}

          {dealUrl ? (
            <Link
              href={dealUrl}
              className="pay-alliance-modal__submit-btn"
              style={{ width: '100%', marginTop: '10px', textDecoration: 'none' }}
              onClick={handleClose}
            >
              <FileText size={15} />
              <span>{isShortlet ? 'Open Booking Room' : 'Open Your Deal Room'}</span>
              <ArrowRight size={15} />
            </Link>
          ) : (
            isGuest &&
            signupHref && (
              <Link
                href={(() => {
                  const sep = signupHref.includes('?') ? '&' : '?';
                  const extra = new URLSearchParams();
                  if (clientName.trim()) extra.set('name', clientName.trim());
                  if (clientEmail.trim()) extra.set('email', clientEmail.trim());
                  const qs = extra.toString();
                  return qs ? `${signupHref}${sep}${qs}` : signupHref;
                })()}
                className="pay-alliance-modal__submit-btn"
                style={{ width: '100%', marginTop: '10px', textDecoration: 'none' }}
              >
                <span>Create Free Upward Account</span>
                <ArrowRight size={15} />
              </Link>
            )
          )}

          <button
            type="button"
            onClick={handleClose}
            style={{
              width: '100%',
              height: '42px',
              borderRadius: '12px',
              border: '1px solid var(--border-solid, #e2ddd7)',
              background: '#ffffff',
              color: 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      ) : (
        <div>
          <h3 className="pay-alliance-modal__title">
            {isInstantBook
              ? 'Reserve Your Stay'
              : isShortlet
                ? 'Request Booking'
                : "I'm Interested"}
          </h3>
          <p
            className="pay-alliance-modal__subtitle"
            style={{
              display: '-webkit-box',
              WebkitLineClamp: 1,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            <strong>{listingTitle}</strong>
          </p>

          {referringPm && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--surface)',
                padding: '8px 12px',
                borderRadius: '10px',
                fontSize: '12px',
                color: 'var(--text-secondary)',
                marginTop: '12px',
              }}
            >
              <ShieldCheck size={15} style={{ color: 'var(--clay)', flexShrink: 0 }} />
              <span>
                Referred by <strong>{referringPm.displayName}</strong>
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              style={{
                marginTop: '12px',
                background: '#fee2e2',
                color: '#b91c1c',
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: 500,
              }}
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="pay-alliance-modal__form" style={{ marginTop: '18px' }}>
            {isShortlet && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="pay-alliance-modal__field">
                    <label className="pay-alliance-modal__label">Check-in</label>
                    <input
                      type="date"
                      required
                      min={todayIso}
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="pay-alliance-modal__input"
                    />
                  </div>
                  <div className="pay-alliance-modal__field">
                    <label className="pay-alliance-modal__label">Check-out</label>
                    <input
                      type="date"
                      required
                      min={checkInDate || todayIso}
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="pay-alliance-modal__input"
                    />
                  </div>
                </div>

                <div className="pay-alliance-modal__field">
                  <label className="pay-alliance-modal__label">
                    Guests (max {maxGuests})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={maxGuests}
                    value={guestsCount}
                    onChange={(e) =>
                      setGuestsCount(
                        Math.min(maxGuests, Math.max(1, Number(e.target.value) || 1)),
                      )
                    }
                    className="pay-alliance-modal__input"
                  />
                </div>

                {overlapConflict && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#b91c1c',
                      background: '#fef2f2',
                      padding: '8px 10px',
                      borderRadius: '8px',
                    }}
                  >
                    Unavailable: overlaps a confirmed booking ({overlapConflict.checkInDate} to{' '}
                    {overlapConflict.checkOutDate}).
                  </div>
                )}

                {nightsCount > 0 && !overlapConflict && Number(unitPrice || 0) > 0 && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg)',
                      fontSize: '12.5px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>
                        {sym}
                        {Math.round(Number(unitPrice)).toLocaleString()} x {nightsCount} night
                        {nightsCount > 1 ? 's' : ''}
                      </span>
                      <span>
                        {sym}
                        {staySubtotal.toLocaleString()}
                      </span>
                    </div>
                    {packageFees.map((f, idx) => (
                      <div
                        key={idx}
                        style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}
                      >
                        <span>{f.label}</span>
                        <span>
                          {sym}
                          {Math.round(Number(f.amount)).toLocaleString()}
                        </span>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 700,
                        color: 'var(--text)',
                        paddingTop: '4px',
                        borderTop: '1px solid var(--border-solid, #e2ddd7)',
                      }}
                    >
                      <span>Estimated Total</span>
                      <span>
                        {sym}
                        {estimatedTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">Full Name</label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Chukwuma Obi"
                className="pay-alliance-modal__input"
              />
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">Phone / WhatsApp Number</label>
              <input
                type="tel"
                required
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="e.g. 0801 234 5678"
                className="pay-alliance-modal__input"
              />
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">Email Address</label>
              <input
                type="email"
                required
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="name@example.com"
                className="pay-alliance-modal__input"
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                For your offer, personalized contract PDF, and payment receipts.
              </span>
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">
                Message to agent{' '}
                <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
              </label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Preferred inspection day or any quick question..."
                className="pay-alliance-modal__textarea"
              />
            </div>

            {isGuest && loginHref && (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                Already have an Upward account?{' '}
                <Link
                  href={loginHref}
                  style={{
                    color: 'var(--skin-primary, var(--clay))',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  Sign in
                </Link>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={handleClose}
                style={{
                  height: '44px',
                  padding: '0 18px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-solid, #e2ddd7)',
                  background: '#ffffff',
                  color: 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || Boolean(overlapConflict)}
                className="pay-alliance-modal__submit-btn"
                style={{ padding: '0 24px' }}
              >
                <Send size={15} />
                <span>
                  {isPending
                    ? isInstantBook
                      ? 'Checking dates...'
                      : 'Sending...'
                    : isInstantBook
                      ? 'Continue to Payment'
                      : isShortlet
                        ? 'Send Booking Request'
                        : 'Send Interest'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </BottomSheetModal>
  );
};
