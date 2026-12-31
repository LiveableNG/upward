'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Send,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  FileText,
  MailCheck,
  AlertCircle,
} from 'lucide-react';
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
}) => {
  const isShortlet = listingIntent === 'SHORTLET';
  const isSale = listingIntent === 'SALE';
  const isInstantBook = isShortlet && !shortletConfig?.requireHostApproval;
  const minNights = Math.max(1, Number(shortletConfig?.minNights || 1));
  const maxGuests = Math.max(1, Number(shortletConfig?.maxGuests || 2));

  const todayIso = new Date().toISOString().slice(0, 10);

  const [clientName, setClientName] = useState(initialClientName);
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState(initialClientEmail);
  const [message, setMessage] = useState('');
  const [checkInDate, setCheckInDate] = useState(initialCheckInDate || '');
  const [checkOutDate, setCheckOutDate] = useState(initialCheckOutDate || '');
  const [guestsCount, setGuestsCount] = useState(initialGuestsCount || 1);

  const [touched, setTouched] = useState({
    name: false,
    phone: false,
    email: false,
    dates: false,
  });

  const [isSuccess, setIsSuccess] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [dealUrl, setDealUrl] = useState<string | null>(null);
  const [offerGenerated, setOfferGenerated] = useState(false);
  const [instantBooked, setInstantBooked] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    // Sync exact state from parent (including empty strings when user cleared dates)
    if (initialCheckInDate !== undefined) setCheckInDate(initialCheckInDate);
    if (initialCheckOutDate !== undefined) setCheckOutDate(initialCheckOutDate);
    if (initialGuestsCount && initialGuestsCount >= 1) {
      setGuestsCount(Math.min(maxGuests, initialGuestsCount));
    }
    setServerError(null);
  }, [isOpen, initialCheckInDate, initialCheckOutDate, initialGuestsCount, maxGuests]);

  useEffect(() => {
    if (initialClientName && !clientName) {
      setClientName(initialClientName);
    }
  }, [initialClientName, clientName]);

  useEffect(() => {
    if (initialClientEmail && !clientEmail) {
      setClientEmail(initialClientEmail);
    }
  }, [initialClientEmail, clientEmail]);

  const { mutate: submitInquiry, isPending } = useSubmitAllianceInquiry();

  if (!isOpen) return null;

  const nightsCount =
    checkInDate && checkOutDate
      ? Math.round(
          (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
            (24 * 60 * 60 * 1000),
        )
      : 0;

  const overlapConflict =
    isShortlet && checkInDate && checkOutDate && nightsCount > 0
      ? bookedDateRanges.find(
          (range) => range.checkInDate < checkOutDate && range.checkOutDate > checkInDate,
        )
      : undefined;

  // Real-time Shortlet date validation (always shown immediately when a rule is tripped)
  let dateError: string | null = null;
  if (isShortlet) {
    if (!checkInDate || !checkOutDate) {
      dateError = 'Please select both check-in and check-out dates.';
    } else if (checkInDate < todayIso) {
      dateError = 'Check-in date cannot be in the past.';
    } else if (nightsCount < 1) {
      dateError = 'Check-out date must be at least 1 night after check-in.';
    } else if (nightsCount < minNights) {
      dateError = `Minimum stay for this shortlet is ${minNights} night${minNights > 1 ? 's' : ''} (you selected ${nightsCount}).`;
    } else if (overlapConflict) {
      dateError = `Those dates overlap an unavailable period (${overlapConflict.checkInDate} to ${overlapConflict.checkOutDate}). Please choose different dates.`;
    }
  }

  // Real-time contact validation
  const trimmedName = clientName.trim();
  const trimmedPhone = clientPhone.trim();
  const phoneDigits = trimmedPhone.replace(/\D/g, '');
  const trimmedEmail = clientEmail.trim();

  const nameError =
    touched.name && trimmedName.length < 2 ? 'Please enter your full name.' : null;
  const phoneError =
    touched.phone && phoneDigits.length < 7
      ? 'Please enter a valid phone or WhatsApp number.'
      : null;
  const emailError =
    touched.email && !EMAIL_RE.test(trimmedEmail)
      ? 'Please enter a valid email address so we can send your secure link.'
      : null;

  const isDateBlockValid = !isShortlet || !dateError;
  const isGuestsValid = !isShortlet || (guestsCount >= 1 && guestsCount <= maxGuests);
  const isFormValid =
    trimmedName.length >= 2 &&
    phoneDigits.length >= 7 &&
    EMAIL_RE.test(trimmedEmail) &&
    isDateBlockValid &&
    isGuestsValid;

  const staySubtotal =
    isShortlet && !dateError
      ? Math.max(0, Math.round(Number(unitPrice || 0) * Math.max(0, nightsCount)))
      : 0;
  const extraFeesTotal = isShortlet
    ? packageFees.reduce((sum, f) => sum + (Number(f.amount) || 0), 0)
    : 0;
  const estimatedTotal = staySubtotal + extraFeesTotal;
  const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setTouched({ name: true, phone: true, email: true, dates: true });

    if (!isFormValid) {
      return;
    }

    submitInquiry(
      {
        listingUuid,
        data: {
          clientName: trimmedName,
          clientEmail: trimmedEmail,
          clientPhone: trimmedPhone,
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
          setSubmittedEmail(trimmedEmail);
          setDealUrl(!isGuest ? res?.dealUrl || null : null);
          setOfferGenerated(Boolean(res?.offerGenerated));
          setInstantBooked(Boolean(res?.instantBook));
          setIsSuccess(true);
        },
        onError: (err: any) => {
          setServerError(err.message || 'Failed to submit inquiry. Please try again.');
        },
      },
    );
  };

  const handleClose = () => {
    setIsSuccess(false);
    setServerError(null);
    setDealUrl(null);
    setOfferGenerated(false);
    setInstantBooked(false);
    setTouched({ name: false, phone: false, email: false, dates: false });
    onClose();
  };

  const submitButtonLabel = isPending
    ? 'Sending...'
    : isGuest
      ? isShortlet
        ? isInstantBook
          ? 'Email Booking Link'
          : 'Send Booking Request'
        : 'Email Deal Link'
      : isShortlet
        ? isInstantBook
          ? 'Reserve Stay'
          : 'Send Booking Request'
        : 'Send Interest';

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
              background: isGuest ? 'rgba(217, 119, 87, 0.12)' : 'rgba(22, 163, 74, 0.1)',
              color: isGuest ? 'var(--clay, #d97757)' : '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isGuest ? <MailCheck size={28} /> : <CheckCircle2 size={30} />}
          </div>

          <h3 className="pay-alliance-modal__title">
            {isGuest
              ? 'Check Your Email'
              : instantBooked
                ? 'Stay Ready for Checkout'
                : isShortlet
                  ? 'Booking Request Sent'
                  : 'Interest Sent'}
          </h3>

          <p className="pay-alliance-modal__subtitle" style={{ maxWidth: '370px', lineHeight: 1.55 }}>
            {isGuest ? (
              isShortlet ? (
                instantBooked ? (
                  <>
                    We&apos;ve sent your private <strong>Booking Room</strong> link to{' '}
                    <strong>{submittedEmail}</strong>. Open the link from your inbox to verify your
                    email and complete payment to lock your dates.
                  </>
                ) : (
                  <>
                    We&apos;ve sent your booking summary to <strong>{submittedEmail}</strong>. Open
                    the link in your inbox to track availability and complete payment once the host
                    confirms.
                  </>
                )
              ) : (
                <>
                  We&apos;ve sent your private <strong>Deal Room</strong> link to{' '}
                  <strong>{submittedEmail}</strong>. Open the link from your inbox to verify your
                  email, review the breakdown, and track progress.
                </>
              )
            ) : instantBooked ? (
              'Your dates are available. Open your Booking Room to accept house rules and complete payment.'
            ) : isShortlet ? (
              'Your dates are saved in your Booking Room. We will notify you as soon as the host confirms availability.'
            ) : offerGenerated ? (
              'Your Total Package breakdown and personalized agreement preview are ready in your Deal Room.'
            ) : (
              'The property manager has received your details and will reach out shortly.'
            )}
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
                marginTop: '2px',
              }}
            >
              <ShieldCheck size={16} style={{ color: 'var(--clay)', flexShrink: 0 }} />
              <span>
                Referred by <strong>{referringPm.displayName}</strong>
              </span>
            </div>
          )}

          {isGuest ? (
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              Didn&apos;t see it? Check your spam folder or close to use another email.
            </p>
          ) : (
            dealUrl && (
              <Link
                href={dealUrl}
                className="pay-alliance-modal__submit-btn"
                style={{ width: '100%', marginTop: '8px', textDecoration: 'none' }}
                onClick={handleClose}
              >
                <FileText size={15} />
                <span>{isShortlet ? 'Open Booking Room' : 'Open Deal Room'}</span>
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
              marginTop: isGuest ? '6px' : '0',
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

          {serverError && (
            <div
              style={{
                marginTop: '12px',
                background: '#fee2e2',
                color: '#b91c1c',
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="pay-alliance-modal__form" style={{ marginTop: '18px' }}>
            {isShortlet && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="pay-alliance-modal__field">
                    <label className="pay-alliance-modal__label">Check-in</label>
                    <input
                      type="date"
                      min={todayIso}
                      value={checkInDate}
                      onChange={(e) => {
                        setCheckInDate(e.target.value);
                        setTouched((t) => ({ ...t, dates: true }));
                      }}
                      className="pay-alliance-modal__input"
                    />
                  </div>
                  <div className="pay-alliance-modal__field">
                    <label className="pay-alliance-modal__label">Check-out</label>
                    <input
                      type="date"
                      min={checkInDate || todayIso}
                      value={checkOutDate}
                      onChange={(e) => {
                        setCheckOutDate(e.target.value);
                        setTouched((t) => ({ ...t, dates: true }));
                      }}
                      className="pay-alliance-modal__input"
                    />
                  </div>
                </div>

                <div className="pay-alliance-modal__field">
                  <label className="pay-alliance-modal__label">
                    Guests (max {maxGuests})
                  </label>
                  <select
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(Number(e.target.value))}
                    className="pay-alliance-modal__input"
                  >
                    {Array.from({ length: maxGuests }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} guest{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Real-time inline stay rule error */}
                {dateError && (
                  <div
                    role="alert"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      fontSize: '12px',
                      color: '#b91c1c',
                      background: '#fef2f2',
                      border: '1px solid rgba(185, 28, 28, 0.2)',
                      padding: '9px 11px',
                      borderRadius: '10px',
                      lineHeight: 1.4,
                    }}
                  >
                    <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{dateError}</span>
                  </div>
                )}

                {!dateError && nightsCount > 0 && Number(unitPrice || 0) > 0 && (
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
                        {Math.round(Number(unitPrice)).toLocaleString()} × {nightsCount} night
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
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                placeholder="e.g. Chukwuma Obi"
                className="pay-alliance-modal__input"
              />
              {nameError && (
                <span style={{ fontSize: '11.5px', color: '#b91c1c', marginTop: 3 }}>
                  {nameError}
                </span>
              )}
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">Phone / WhatsApp Number</label>
              <input
                type="tel"
                required
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                placeholder="e.g. 0801 234 5678"
                className="pay-alliance-modal__input"
              />
              {phoneError && (
                <span style={{ fontSize: '11.5px', color: '#b91c1c', marginTop: 3 }}>
                  {phoneError}
                </span>
              )}
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">Email Address</label>
              <input
                type="email"
                required
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                placeholder="name@example.com"
                className="pay-alliance-modal__input"
              />
              {emailError ? (
                <span style={{ fontSize: '11.5px', color: '#b91c1c', marginTop: 3 }}>
                  {emailError}
                </span>
              ) : (
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: 3 }}>
                  {isGuest
                    ? isShortlet
                      ? "We'll send your private Booking Room link to this email to verify and continue."
                      : "We'll send your private Deal Room link to this email to verify and continue."
                    : 'For your breakdown, agreement PDF, and payment receipts.'}
                </span>
              )}
            </div>

            <div className="pay-alliance-modal__field">
              <label className="pay-alliance-modal__label">
                {isShortlet ? 'Note to host (optional)' : 'Message to agent (optional)'}
              </label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  isShortlet
                    ? 'Estimated arrival time or any special request...'
                    : 'Preferred inspection day or any quick question...'
                }
                className="pay-alliance-modal__input"
                style={{ height: 'auto', padding: '10px 12px', resize: 'vertical' }}
              />
            </div>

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
                disabled={isPending || !isFormValid}
                className="pay-alliance-modal__submit-btn"
                style={{
                  padding: '0 22px',
                  opacity: isPending || !isFormValid ? 0.48 : 1,
                  cursor: isPending || !isFormValid ? 'not-allowed' : 'pointer',
                }}
              >
                <Send size={15} />
                <span>{submitButtonLabel}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </BottomSheetModal>
  );
};
