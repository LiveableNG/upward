'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Star,
  ShieldCheck,
  Zap,
  Wifi,
  Snowflake,
  UtensilsCrossed,
  Tv,
  Car,
  KeyRound,
  Briefcase,
  Waves,
  Dumbbell,
  Sparkles,
  Sun,
  Gamepad2,
  PawPrint,
  WashingMachine,
  CalendarCheck2,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ScrollText,
  RefreshCcw,
  Tag,
  AlertCircle,
  Building2,
  MailCheck,
  Send,
  X,
  FileText,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import {
  SHORTLET_AMENITY_MAP,
  getShortletCancellationPolicyInfo,
} from '@upward/client-shared';
import {
  submitInquiry,
  type PublicAllianceListingDetail,
  type PublicPmProfile,
} from '@/lib/alliance';
import { WebFlexibleRentComingSoon } from './WebFlexibleRentComingSoon';

interface WebListingDetailInteractiveProps {
  listing: PublicAllianceListingDetail;
  refToken?: string;
  referringPm?: PublicPmProfile | null;
  initialClientName?: string;
  initialClientEmail?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  power_24_7: <Zap size={19} strokeWidth={1.7} />,
  wifi: <Wifi size={19} strokeWidth={1.7} />,
  ac: <Snowflake size={19} strokeWidth={1.7} />,
  kitchen: <UtensilsCrossed size={19} strokeWidth={1.7} />,
  smart_tv: <Tv size={19} strokeWidth={1.7} />,
  security: <ShieldCheck size={19} strokeWidth={1.7} />,
  parking: <Car size={19} strokeWidth={1.7} />,
  self_checkin: <KeyRound size={19} strokeWidth={1.7} />,
  workspace: <Briefcase size={19} strokeWidth={1.7} />,
  washer: <WashingMachine size={19} strokeWidth={1.7} />,
  housekeeping: <Sparkles size={19} strokeWidth={1.7} />,
  balcony: <Sun size={19} strokeWidth={1.7} />,
  pool: <Waves size={19} strokeWidth={1.7} />,
  gym: <Dumbbell size={19} strokeWidth={1.7} />,
  entertainment: <Gamepad2 size={19} strokeWidth={1.7} />,
  pets_allowed: <PawPrint size={19} strokeWidth={1.7} />,
};

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatCompactRange(start?: string, end?: string): string {
  if (!start || !end) return '';
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

function formatReadableRange(start?: string, end?: string): string {
  if (!start || !end) return 'Select your check-in and check-out dates';
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

function formatLocation(listing: PublicAllianceListingDetail): string {
  const parts = [listing.address, listing.city, listing.state, listing.country]
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const seg of parts) {
    for (const token of seg.split(',').map((t) => t.trim()).filter(Boolean)) {
      const key = token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(token);
      }
    }
  }
  return out.join(', ') || 'Location available on inquiry';
}

function CompactHostRow({
  pm,
  ratingSummary,
  roleLabel,
  compact = false,
}: {
  pm: PublicPmProfile;
  ratingSummary?: { averageScore: number; totalRatings: number };
  roleLabel: string;
  compact?: boolean;
}) {
  const qualifications = pm.qualifications || [];
  const metaParts: string[] = [];
  if (pm.pmTitle) metaParts.push(pm.pmTitle);
  for (const q of qualifications.slice(0, 2)) {
    if (q.title) metaParts.push(q.title);
  }
  const subtitle = metaParts.join(' · ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 4 : 8, padding: '2px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <div
          style={{
            width: compact ? 36 : 42,
            height: compact ? 36 : 42,
            borderRadius: '50%',
            background: 'rgba(217, 119, 87, 0.1)',
            color: '#d97757',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Building2 size={compact ? 16 : 18} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                fontSize: compact ? 13.5 : 15,
                fontWeight: 700,
                color: '#141413',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {roleLabel} {pm.displayName}
              </span>
              {qualifications.length > 0 && <ShieldCheck size={14} color="#16a34a" style={{ flexShrink: 0 }} />}
            </div>
            {ratingSummary && ratingSummary.totalRatings > 0 && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#141413',
                  flexShrink: 0,
                }}
              >
                <Star size={12} fill="currentColor" />
                <span>{ratingSummary.averageScore.toFixed(1)}</span>
                <span style={{ color: '#685c49', fontWeight: 500 }}>({ratingSummary.totalRatings})</span>
              </span>
            )}
          </div>
          {subtitle && (
            <p
              style={{
                margin: '2px 0 0',
                fontSize: 12.5,
                color: '#685c49',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {!compact && pm.bio && (
        <p
          style={{
            margin: 0,
            paddingLeft: 54,
            fontSize: 13,
            lineHeight: 1.5,
            color: '#4a4642',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {pm.bio}
        </p>
      )}
    </div>
  );
}

export function WebListingDetailInteractive({
  listing,
  refToken,
  referringPm,
  initialClientName = '',
  initialClientEmail = '',
}: WebListingDetailInteractiveProps) {
  const isShortlet = listing.intent === 'SHORTLET';
  const isSale = listing.intent === 'SALE';
  const shortletCfg = listing.shortletConfig || null;
  const isInstantBook = isShortlet && !shortletCfg?.requireHostApproval;
  const minNights = Math.max(1, Number(shortletCfg?.minNights || 1));
  const maxGuests = Math.max(1, Number(shortletCfg?.maxGuests || 2));
  const bookedDateRanges = listing.bookedDateRanges || [];

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const now = useMemo(() => new Date(), []);

  // Synced Shortlet booking state (initialized once so Clear dates never snaps back)
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [guestsCount, setGuestsCount] = useState(1);
  const datesInitializedRef = useRef(false);

  useEffect(() => {
    if (!isShortlet || datesInitializedRef.current) return;
    datesInitializedRef.current = true;
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + minNights * 24 * 60 * 60 * 1000);
    setCheckInDate(start.toISOString().slice(0, 10));
    setCheckOutDate(end.toISOString().slice(0, 10));
  }, [isShortlet, minNights]);

  // Calendar navigation & warning
  const [baseYear, setBaseYear] = useState(now.getUTCFullYear());
  const [baseMonth, setBaseMonth] = useState(now.getUTCMonth());
  const [pickingEnd, setPickingEnd] = useState(false);
  const [calWarning, setCalWarning] = useState<string | null>(null);

  // Breakdown / Amenities sheet / Inquiry modal
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [amenitiesModalOpen, setAmenitiesModalOpen] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);

  // Inquiry form state
  const [clientName, setClientName] = useState(initialClientName);
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState(initialClientEmail);
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState({ name: false, phone: false, email: false });
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!inquiryOpen && !amenitiesModalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInquiryOpen(false);
        setAmenitiesModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [inquiryOpen, amenitiesModalOpen]);

  const sym = listing.currency === 'USD' ? '$' : listing.currency === 'GBP' ? '£' : '₦';
  const formatPrice = (amount?: number | null) => {
    if (amount === undefined || amount === null) return 'Price on request';
    return `${sym}${Math.round(amount).toLocaleString()}`;
  };

  // Deduplicate referring partner vs listing owner
  const isDistinctReferringPm = Boolean(
    referringPm &&
      ((referringPm.uuid && listing.pm.uuid && referringPm.uuid !== listing.pm.uuid) ||
        (!referringPm.uuid &&
          referringPm.displayName?.trim().toLowerCase() !==
            listing.pm.displayName?.trim().toLowerCase())),
  );

  // Shortlet nights & real-time validation
  const nightsCount =
    isShortlet && checkInDate && checkOutDate
      ? Math.round(
          (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) /
            (24 * 60 * 60 * 1000),
        )
      : 0;

  const overlapConflict =
    isShortlet && checkInDate && checkOutDate && nightsCount > 0
      ? bookedDateRanges.find(
          (r) => r.checkInDate < checkOutDate && r.checkOutDate > checkInDate,
        )
      : undefined;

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
      dateError = `Unavailable (${overlapConflict.checkInDate} to ${overlapConflict.checkOutDate}). Choose other dates.`;
    }
  }

  const hasBothDates = Boolean(checkInDate && checkOutDate);
  const displayNights = nightsCount > 0 ? nightsCount : minNights;
  const activeFees = (listing.packageFees || []).filter((f) => Number(f.amount) > 0);
  const feesTotal = activeFees.reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const staySubtotal = Math.round(Number(listing.price || 0) * displayNights);
  const allInTotal = staySubtotal + feesTotal;

  // Calendar helpers
  const isDateUnavailable = (iso: string) =>
    iso < todayIso || bookedDateRanges.some((r) => iso >= r.checkInDate && iso < r.checkOutDate);
  const rangeHasBlocked = (startIso: string, endIso: string) =>
    bookedDateRanges.some((r) => r.checkInDate < endIso && r.checkOutDate > startIso);

  const handleDayTap = (iso: string) => {
    if (iso < todayIso) return;
    setCalWarning(null);
    if (!pickingEnd || !checkInDate || iso <= checkInDate) {
      if (isDateUnavailable(iso)) return;
      setCheckInDate(iso);
      setCheckOutDate('');
      setPickingEnd(true);
      return;
    }
    const diff = Math.round(
      (new Date(iso).getTime() - new Date(checkInDate).getTime()) / (24 * 60 * 60 * 1000),
    );
    if (diff < minNights) {
      setCalWarning(
        `Minimum stay is ${minNights} night${minNights > 1 ? 's' : ''} (selected ${diff}). Choose a later check-out date.`,
      );
      return;
    }
    if (rangeHasBlocked(checkInDate, iso)) {
      setCalWarning('Selected range includes unavailable dates. Please pick continuous open dates.');
      return;
    }
    setCheckOutDate(iso);
    setPickingEnd(false);
  };

  // Contact form validation
  const trimmedName = clientName.trim();
  const trimmedPhone = clientPhone.trim();
  const phoneDigits = trimmedPhone.replace(/\D/g, '');
  const trimmedEmail = clientEmail.trim();

  const nameError = touched.name && trimmedName.length < 2 ? 'Please enter your full name.' : null;
  const phoneError =
    touched.phone && phoneDigits.length < 7
      ? 'Please enter a valid phone or WhatsApp number.'
      : null;
  const emailError =
    touched.email && !EMAIL_RE.test(trimmedEmail)
      ? 'Please enter a valid email address so we can send your secure link.'
      : null;

  const isFormValid =
    trimmedName.length >= 2 &&
    phoneDigits.length >= 7 &&
    EMAIL_RE.test(trimmedEmail) &&
    (!isShortlet || (!dateError && guestsCount >= 1 && guestsCount <= maxGuests));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setTouched({ name: true, phone: true, email: true });
    if (!isFormValid) return;

    setSubmitting(true);
    try {
      await submitInquiry(listing.uuid, {
        clientName: trimmedName,
        clientPhone: trimmedPhone,
        clientEmail: trimmedEmail,
        message: message.trim() || undefined,
        referralToken: refToken || undefined,
        ...(isShortlet ? { checkInDate, checkOutDate, guestsCount } : {}),
      });
      setSubmittedEmail(trimmedEmail);
    } catch (err: any) {
      setServerError(err?.message || 'Unable to submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const closeInquiryModal = () => {
    setInquiryOpen(false);
    setSubmittedEmail(null);
    setServerError(null);
    setTouched({ name: false, phone: false, email: false });
  };

  // Specs line
  const specLineParts: string[] = [];
  if (isShortlet && shortletCfg?.maxGuests) specLineParts.push(`${shortletCfg.maxGuests} guests`);
  if (listing.bedrooms != null)
    specLineParts.push(`${listing.bedrooms} ${listing.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`);
  if (listing.bathrooms != null)
    specLineParts.push(`${listing.bathrooms} ${listing.bathrooms === 1 ? 'bath' : 'baths'}`);
  if (listing.propertyType) specLineParts.push(listing.propertyType);
  if (isSale && listing.titleDocumentType) specLineParts.push(listing.titleDocumentType);

  // Amenities
  const resolvedAmenities = useMemo(
    () =>
      (shortletCfg?.amenities || [])
        .map((id) => SHORTLET_AMENITY_MAP[id])
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [shortletCfg?.amenities],
  );

  const policy = getShortletCancellationPolicyInfo(shortletCfg?.cancellationPolicy);
  const ratingScore = listing.ratingSummary?.averageScore;
  const totalRatings = listing.ratingSummary?.totalRatings || 0;

  const renderMonth = (year: number, monthIndex: number, extraClass = '') => {
    const label = new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-NG', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ iso: toIsoDate(year, monthIndex, d), day: d });
    }

    return (
      <div className={extraClass}>
        <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 700, marginBottom: 10 }}>
          {label}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            textAlign: 'center',
            fontSize: 11,
            fontWeight: 600,
            color: '#685c49',
            marginBottom: 6,
          }}
        >
          {WEEKDAYS.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
          {cells.map((cell, idx) => {
            if (!cell) return <span key={`e-${idx}`} />;
            const blocked = isDateUnavailable(cell.iso);
            const isStart = cell.iso === checkInDate;
            const isEnd = Boolean(checkOutDate) && cell.iso === checkOutDate;
            const inRange =
              Boolean(checkInDate && checkOutDate) &&
              cell.iso > checkInDate &&
              cell.iso < checkOutDate;
            const canCheckoutHere =
              pickingEnd &&
              Boolean(checkInDate) &&
              cell.iso > checkInDate &&
              !rangeHasBlocked(checkInDate, cell.iso);
            const disabled = blocked && !canCheckoutHere;

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={disabled}
                onClick={() => handleDayTap(cell.iso)}
                className={`web-cal-day${isStart || isEnd ? ' web-cal-day--edge' : ''}${
                  inRange ? ' web-cal-day--in-range' : ''
                }${disabled ? ' web-cal-day--disabled' : ''}`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const nextMonthYear = baseMonth === 11 ? baseYear + 1 : baseYear;
  const nextMonthIdx = baseMonth === 11 ? 0 : baseMonth + 1;

  return (
    <>
      <div className="web-detail-grid" style={{ marginTop: 24 }}>
        {/* Flat Hairline-Divided Left Column */}
        <div className="web-editorial-col">
          {/* Header Block */}
          <section className="web-editorial-section web-editorial-section--hero">
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: '#d97757',
              }}
            >
              <span>{isShortlet ? 'Shortlet' : isSale ? 'For Sale' : 'For Rent'}</span>
              {totalRatings > 0 && ratingScore && (
                <>
                  <span>·</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#141413' }}>
                    <Star size={12} fill="currentColor" />
                    {ratingScore.toFixed(1)} ({totalRatings})
                  </span>
                </>
              )}
            </div>

            <h1
              style={{
                fontSize: 'clamp(1.5rem, 3.2vw, 1.95rem)',
                fontWeight: 800,
                margin: 0,
                letterSpacing: '-0.02em',
                lineHeight: 1.25,
              }}
            >
              {listing.title}
            </h1>

            {specLineParts.length > 0 && (
              <p style={{ margin: 0, fontSize: 14.5, color: '#141413', fontWeight: 500 }}>
                {specLineParts.join(' · ')}
              </p>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: '#685c49' }}>
              <MapPin size={14} color="#d97757" style={{ flexShrink: 0 }} />
              <span>{formatLocation(listing)}</span>
            </div>
          </section>

          {/* Shortlet Scannable Highlights */}
          {isShortlet && (
            <section className="web-editorial-section">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  {isInstantBook ? <Zap size={20} strokeWidth={1.7} /> : <CalendarCheck2 size={20} strokeWidth={1.7} />}
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                      {isInstantBook ? 'Instant booking confirmation' : 'Host-confirmed availability'}
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: '#685c49' }}>
                      {isInstantBook
                        ? 'Select open dates, verify your email via your Booking Room link, and pay securely.'
                        : 'Submit your preferred dates — the host confirms availability before payment.'}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <Clock size={20} strokeWidth={1.7} />
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                      Check-in from {shortletCfg?.checkInTime || '2:00 PM'}
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: '#685c49' }}>
                      Check-out before {shortletCfg?.checkOutTime || '12:00 PM'}
                      {minNights > 1 ? ` · Minimum ${minNights}-night stay` : ''}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <RefreshCcw size={20} strokeWidth={1.7} />
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700 }}>{policy.label} cancellation</div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: '#685c49' }}>{policy.shortLabel}</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Description */}
          {listing.description && (
            <section className="web-editorial-section">
              <h2 className="web-editorial-title">
                {isShortlet ? 'About this space' : 'Property overview'}
              </h2>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: '#4a4642', whiteSpace: 'pre-line' }}>
                {listing.description}
              </p>
            </section>
          )}

          {/* Shortlet Amenities */}
          {isShortlet && resolvedAmenities.length > 0 && (
            <section className="web-editorial-section">
              <h2 className="web-editorial-title">What this place offers</h2>
              <div className="web-amenities-grid">
                {resolvedAmenities.slice(0, 8).map((item) => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14 }}>
                    <span style={{ color: '#4a4642', display: 'inline-flex' }}>
                      {AMENITY_ICONS[item.id] || <ShieldCheck size={19} strokeWidth={1.7} />}
                    </span>
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
              {resolvedAmenities.length > 8 && (
                <button
                  type="button"
                  onClick={() => setAmenitiesModalOpen(true)}
                  style={{
                    alignSelf: 'flex-start',
                    padding: '9px 16px',
                    borderRadius: 10,
                    border: '1px solid #141413',
                    background: 'transparent',
                    color: '#141413',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Show all {resolvedAmenities.length} amenities
                </button>
              )}
            </section>
          )}

          {/* Shortlet Availability Calendar */}
          {isShortlet && (
            <section className="web-editorial-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h2 className="web-editorial-title" style={{ marginBottom: 2 }}>
                    {nightsCount > 0
                      ? `${nightsCount} night${nightsCount > 1 ? 's' : ''}${listing.city ? ` in ${listing.city}` : ''}`
                      : 'Select check-in date'}
                  </h2>
                  <p style={{ margin: 0, fontSize: 13, color: '#685c49' }}>
                    {pickingEnd
                      ? `Choose check-out date (minimum ${minNights} night${minNights > 1 ? 's' : ''})`
                      : formatReadableRange(checkInDate, checkOutDate)}
                  </p>
                </div>
                <div style={{ display: 'inline-flex', gap: 6 }}>
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => {
                      if (baseYear === now.getUTCFullYear() && baseMonth <= now.getUTCMonth()) return;
                      if (baseMonth === 0) {
                        setBaseMonth(11);
                        setBaseYear((y) => y - 1);
                      } else {
                        setBaseMonth((m) => m - 1);
                      }
                    }}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      border: '1px solid rgba(20, 20, 19, 0.14)',
                      background: 'transparent',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => {
                      if (baseMonth === 11) {
                        setBaseMonth(0);
                        setBaseYear((y) => y + 1);
                      } else {
                        setBaseMonth((m) => m + 1);
                      }
                    }}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      border: '1px solid rgba(20, 20, 19, 0.14)',
                      background: 'transparent',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>

              <div className="web-cal-months">
                {renderMonth(baseYear, baseMonth)}
                {renderMonth(nextMonthYear, nextMonthIdx, 'web-cal-month--second')}
              </div>

              {calWarning && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: '#fef2f2',
                    border: '1px solid rgba(185, 28, 28, 0.2)',
                    color: '#b91c1c',
                    fontSize: 12.5,
                  }}
                >
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{calWarning}</span>
                </div>
              )}

              {(checkInDate || checkOutDate) && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInDate('');
                      setCheckOutDate('');
                      setPickingEnd(false);
                      setCalWarning(null);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#141413',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    Clear dates
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Shortlet Things to Know */}
          {isShortlet && (
            <section className="web-editorial-section">
              <h2 className="web-editorial-title">Things to know</h2>
              <div className="web-know-grid">
                <div>
                  <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 0 8px', fontSize: 13.5, fontWeight: 700 }}>
                    <Clock size={14} />
                    <span>Check-in &amp; stay</span>
                  </h3>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#4a4642' }}>
                    <li>Check-in after {shortletCfg?.checkInTime || '2:00 PM'}</li>
                    <li>Check-out before {shortletCfg?.checkOutTime || '12:00 PM'}</li>
                    <li>{maxGuests} guests maximum</li>
                    {minNights > 1 && <li>Minimum {minNights} nights per stay</li>}
                  </ul>
                </div>

                <div>
                  <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 0 8px', fontSize: 13.5, fontWeight: 700 }}>
                    <ScrollText size={14} />
                    <span>House rules</span>
                  </h3>
                  {shortletCfg?.houseRules ? (
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#4a4642', whiteSpace: 'pre-line' }}>
                      {shortletCfg.houseRules}
                    </p>
                  ) : (
                    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#4a4642' }}>
                      <li>Respect neighbours and quiet hours</li>
                      <li>No unauthorized parties or events</li>
                    </ul>
                  )}
                </div>

                <div>
                  <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 0 8px', fontSize: 13.5, fontWeight: 700 }}>
                    <RefreshCcw size={14} />
                    <span>Cancellation &amp; caution</span>
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: '#4a4642' }}>
                    <strong>{policy.label}:</strong> {policy.description}
                  </p>
                  {shortletCfg?.cautionRefundNote && (
                    <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.55, color: '#4a4642' }}>
                      <strong>Caution deposit:</strong> {shortletCfg.cautionRefundNote}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Compact Deduplicated Host & Distinct Referring Partner */}
          <section className="web-editorial-section web-editorial-section--last">
            <CompactHostRow
              pm={listing.pm}
              ratingSummary={listing.ratingSummary}
              roleLabel={isShortlet ? 'Hosted by' : 'Managed by'}
            />
            {isDistinctReferringPm && referringPm && (
              <div style={{ borderTop: '1px solid rgba(20, 20, 19, 0.08)', paddingTop: 12 }}>
                <CompactHostRow pm={referringPm} roleLabel="Referred by" compact />
              </div>
            )}
          </section>
        </div>

        {/* Desktop Sticky Right Rail */}
        <aside className="web-detail-desktop-rail">
          {isShortlet ? (
            <div className="web-booking-rail">
              <div className="web-booking-fees-pill">
                <Tag size={15} color="#d97757" />
                <span>Prices include all fees</span>
              </div>

              <div className="web-booking-card">
                <button
                  type="button"
                  onClick={() => setShowBreakdown((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'baseline',
                    gap: 6,
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 24, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 4 }}>
                    {formatPrice(allInTotal)}
                  </span>
                  <span style={{ fontSize: 14, color: '#4a4642' }}>
                    for {displayNights} night{displayNights > 1 ? 's' : ''}
                  </span>
                  {showBreakdown ? <ChevronUp size={15} color="#685c49" /> : <ChevronDown size={15} color="#685c49" />}
                </button>

                {showBreakdown && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      padding: '12px 0',
                      borderTop: '1px solid rgba(20,20,19,0.08)',
                      borderBottom: '1px solid rgba(20,20,19,0.08)',
                      fontSize: 13,
                      color: '#4a4642',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {formatPrice(listing.price)} × {displayNights} night{displayNights > 1 ? 's' : ''}
                      </span>
                      <span>{formatPrice(staySubtotal)}</span>
                    </div>
                    {activeFees.map((f, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{f.label}</span>
                        <span>{formatPrice(f.amount)}</span>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        paddingTop: 8,
                        borderTop: '1px solid rgba(20,20,19,0.08)',
                        fontWeight: 700,
                        color: '#141413',
                      }}
                    >
                      <span>Total Stay</span>
                      <span>{formatPrice(allInTotal)}</span>
                    </div>
                  </div>
                )}

                <div className="web-booking-inputs">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid rgba(20,20,19,0.2)' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '9px 12px', borderRight: '1px solid rgba(20,20,19,0.2)' }}>
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em' }}>CHECK-IN</span>
                      <input
                        type="date"
                        min={todayIso}
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        style={{ border: 'none', background: 'transparent', fontSize: 13, outline: 'none', width: '100%' }}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '9px 12px' }}>
                      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em' }}>CHECKOUT</span>
                      <input
                        type="date"
                        min={checkInDate || todayIso}
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        style={{ border: 'none', background: 'transparent', fontSize: 13, outline: 'none', width: '100%' }}
                      />
                    </label>
                  </div>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '9px 12px' }}>
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em' }}>GUESTS</span>
                    <select
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(Number(e.target.value))}
                      style={{ border: 'none', background: 'transparent', fontSize: 13, outline: 'none', width: '100%' }}
                    >
                      {Array.from({ length: maxGuests }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} guest{n > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {hasBothDates && dateError && (
                  <div
                    role="alert"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: 12.5,
                    }}
                  >
                    <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{dateError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!hasBothDates || Boolean(dateError)}
                  onClick={() => setInquiryOpen(true)}
                  className="web-booking-cta"
                >
                  <span>
                    {!hasBothDates ? 'Select dates' : isInstantBook ? 'Reserve' : 'Request to Book'}
                  </span>
                </button>

                <p style={{ margin: '-4px 0 0', textAlign: 'center', fontSize: 12.5, color: '#685c49' }}>
                  {isInstantBook
                    ? 'Private Booking Room link emailed to complete checkout'
                    : "You won't be charged yet"}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingTop: 10,
                    borderTop: '1px solid rgba(20,20,19,0.06)',
                    fontSize: 12,
                    color: '#685c49',
                  }}
                >
                  <ShieldCheck size={14} color="#d97757" />
                  <span>Upward Verified Stay</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="web-booking-rail">
              <div className="web-booking-card">
                <div>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#685c49' }}>
                    {isSale ? 'Purchase Price' : 'Annual Rent'}
                  </span>
                  <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: '#141413' }}>
                    {formatPrice(listing.price)}
                    {listing.intent === 'RENT' && (
                      <span style={{ fontSize: 13.5, fontWeight: 500, color: '#685c49' }}> / yr</span>
                    )}
                  </div>
                </div>

                {activeFees.length > 0 && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 12,
                      background: '#faf9f5',
                      border: '1px solid rgba(20, 20, 19, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#685c49' }}>
                      {isSale ? 'Purchase Breakdown' : 'Total Package Breakdown'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#685c49' }}>
                      <span>{isSale ? 'Asking Price' : 'Base Rent'}</span>
                      <strong style={{ color: '#141413' }}>{formatPrice(listing.price)}</strong>
                    </div>
                    {activeFees.map((fee, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#685c49' }}>
                        <span>{fee.label}</span>
                        <strong style={{ color: '#141413' }}>{formatPrice(fee.amount)}</strong>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        paddingTop: 6,
                        borderTop: '1px solid rgba(20, 20, 19, 0.08)',
                        fontSize: 13.5,
                      }}
                    >
                      <strong>{isSale ? 'Total Due' : 'Total Package'}</strong>
                      <strong style={{ color: '#d97757' }}>
                        {formatPrice(listing.totalPackageAmount ?? listing.price)}
                      </strong>
                    </div>
                  </div>
                )}

                {listing.contractPreview && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#faf9f5',
                      border: '1px solid rgba(20, 20, 19, 0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 12,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, minWidth: 0 }}>
                      <FileText size={14} color="#d97757" style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {listing.contractPreview.title}
                      </span>
                    </span>
                    {listing.contractPreview.previewUrl && (
                      <a
                        href={listing.contractPreview.previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#d97757', fontWeight: 700, textDecoration: 'none', flexShrink: 0 }}
                      >
                        <span>Preview</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                {listing.intent === 'RENT' && (
                  <WebFlexibleRentComingSoon annualRent={listing.price} currency={listing.currency} />
                )}

                <button type="button" onClick={() => setInquiryOpen(true)} className="web-booking-cta">
                  <MessageSquare size={16} />
                  <span>I&apos;m Interested</span>
                </button>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingTop: 10,
                    borderTop: '1px solid rgba(20,20,19,0.06)',
                    fontSize: 12,
                    color: '#685c49',
                  }}
                >
                  <ShieldCheck size={14} color="#d97757" />
                  <span>Upward Verified Listing</span>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <div className="web-detail-mobile-bar">
        <div>
          {isShortlet ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                <span style={{ fontSize: 16, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  {formatPrice(allInTotal)}
                </span>
                <span style={{ fontSize: 12.5, color: '#4a4642' }}>
                  for {displayNights} night{displayNights > 1 ? 's' : ''}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#685c49' }}>
                {formatCompactRange(checkInDate, checkOutDate) || 'Includes all fees'}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: '#685c49' }}>
                {isSale ? 'Sale Price' : 'Annual Rent'}
              </div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>
                {formatPrice(listing.price)}
                {listing.intent === 'RENT' && (
                  <span style={{ fontSize: 12, fontWeight: 500, color: '#685c49' }}> /yr</span>
                )}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setInquiryOpen(true)}
          className="web-booking-cta"
          style={{ width: 'auto', height: 42, padding: '0 22px', borderRadius: 12 }}
        >
          <span>{isShortlet ? (isInstantBook ? 'Reserve' : 'Request') : "I'm Interested"}</span>
        </button>
      </div>

      {/* All Amenities Modal */}
      {amenitiesModalOpen && (
        <div
          className="web-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setAmenitiesModalOpen(false)}
        >
          <div className="web-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>What this place offers</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setAmenitiesModalOpen(false)}
                style={{ border: 'none', background: '#f5f4f0', width: 32, height: 32, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>
            <div>
              {resolvedAmenities.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '12px 0',
                    borderBottom: '1px solid rgba(20, 20, 19, 0.08)',
                    fontSize: 14,
                  }}
                >
                  <span style={{ color: '#4a4642', display: 'inline-flex' }}>
                    {AMENITY_ICONS[item.id] || <ShieldCheck size={19} strokeWidth={1.7} />}
                  </span>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Email-Gated Interest / Booking Modal */}
      {inquiryOpen && (
        <div
          className="web-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeInquiryModal}
        >
          <div className="web-modal-sheet" onClick={(e) => e.stopPropagation()}>
            {submittedEmail ? (
              <div style={{ textAlign: 'center', padding: '12px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: '50%',
                    background: 'rgba(217, 119, 87, 0.12)',
                    color: '#d97757',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MailCheck size={28} />
                </div>
                <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Check Your Email</h3>
                <p style={{ margin: 0, fontSize: 13.5, color: '#4a4642', lineHeight: 1.55, maxWidth: 360 }}>
                  {isShortlet ? (
                    isInstantBook ? (
                      <>
                        We&apos;ve sent your private <strong>Booking Room</strong> link to{' '}
                        <strong>{submittedEmail}</strong>. Open the link from your inbox to verify
                        your email, complete payment, and track your stay on Upward Pay.
                      </>
                    ) : (
                      <>
                        We&apos;ve sent your booking summary to <strong>{submittedEmail}</strong>.
                        Open the link from your inbox to track availability and pay once the host confirms.
                      </>
                    )
                  ) : (
                    <>
                      We&apos;ve sent your private <strong>Deal Room</strong> link to{' '}
                      <strong>{submittedEmail}</strong>. Open the link from your inbox to verify your
                      email, review your offer, and track progress on Upward Pay.
                    </>
                  )}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: '#685c49' }}>
                  Didn&apos;t see it? Check spam or close to try another email.
                </p>
                <button
                  type="button"
                  onClick={closeInquiryModal}
                  style={{
                    width: '100%',
                    height: 42,
                    borderRadius: 12,
                    border: '1px solid rgba(20, 20, 19, 0.16)',
                    background: '#ffffff',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                    marginTop: 6,
                  }}
                >
                  Done
                </button>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                      {isInstantBook ? 'Reserve Your Stay' : isShortlet ? 'Request Booking' : "I'm Interested"}
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: '#685c49', fontWeight: 600 }}>
                      {listing.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={closeInquiryModal}
                    style={{ border: 'none', background: '#f5f4f0', width: 32, height: 32, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {isDistinctReferringPm && referringPm && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#faf9f5',
                      padding: '8px 12px',
                      borderRadius: 10,
                      fontSize: 12,
                      color: '#4a4642',
                      marginTop: 12,
                    }}
                  >
                    <ShieldCheck size={14} color="#d97757" style={{ flexShrink: 0 }} />
                    <span>
                      Referred by <strong>{referringPm.displayName}</strong>
                    </span>
                  </div>
                )}

                {serverError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 12,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: 12.5,
                      display: 'flex',
                      gap: 8,
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{serverError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
                  {isShortlet && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                          <span>Check-in</span>
                          <input
                            type="date"
                            min={todayIso}
                            value={checkInDate}
                            onChange={(e) => setCheckInDate(e.target.value)}
                            style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13 }}
                          />
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                          <span>Check-out</span>
                          <input
                            type="date"
                            min={checkInDate || todayIso}
                            value={checkOutDate}
                            onChange={(e) => setCheckOutDate(e.target.value)}
                            style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13 }}
                          />
                        </label>
                      </div>

                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                        <span>Guests (max {maxGuests})</span>
                        <select
                          value={guestsCount}
                          onChange={(e) => setGuestsCount(Number(e.target.value))}
                          style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13, background: '#fff' }}
                        >
                          {Array.from({ length: maxGuests }, (_, idx) => idx + 1).map((n) => (
                            <option key={n} value={n}>
                              {n} guest{n > 1 ? 's' : ''}
                            </option>
                          ))}
                        </select>
                      </label>

                      {dateError && (
                        <div
                          role="alert"
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 8,
                            padding: '9px 11px',
                            borderRadius: 10,
                            background: '#fef2f2',
                            border: '1px solid rgba(185, 28, 28, 0.2)',
                            color: '#b91c1c',
                            fontSize: 12,
                          }}
                        >
                          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                          <span>{dateError}</span>
                        </div>
                      )}

                      {!dateError && nightsCount > 0 && Number(listing.price || 0) > 0 && (
                        <div
                          style={{
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: '#faf9f5',
                            fontSize: 12.5,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4a4642' }}>
                            <span>
                              {formatPrice(listing.price)} × {nightsCount} night{nightsCount > 1 ? 's' : ''}
                            </span>
                            <span>{formatPrice(staySubtotal)}</span>
                          </div>
                          {activeFees.map((f, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#4a4642' }}>
                              <span>{f.label}</span>
                              <span>{formatPrice(f.amount)}</span>
                            </div>
                          ))}
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontWeight: 700,
                              paddingTop: 4,
                              borderTop: '1px solid rgba(20,20,19,0.1)',
                            }}
                          >
                            <span>Estimated Total</span>
                            <span>{formatPrice(allInTotal)}</span>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    <span>Full Name</span>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                      placeholder="e.g. Chukwuma Obi"
                      style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13 }}
                    />
                    {nameError && <span style={{ fontSize: 11.5, color: '#b91c1c', fontWeight: 500 }}>{nameError}</span>}
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    <span>Phone / WhatsApp Number</span>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                      placeholder="e.g. 0801 234 5678"
                      style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13 }}
                    />
                    {phoneError && <span style={{ fontSize: 11.5, color: '#b91c1c', fontWeight: 500 }}>{phoneError}</span>}
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    <span>Email Address</span>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      placeholder="name@example.com"
                      style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13 }}
                    />
                    {emailError ? (
                      <span style={{ fontSize: 11.5, color: '#b91c1c', fontWeight: 500 }}>{emailError}</span>
                    ) : (
                      <span style={{ fontSize: 11.5, color: '#685c49', fontWeight: 400 }}>
                        {isShortlet
                          ? "We'll email your private Booking Room link here to verify and continue."
                          : "We'll email your private Deal Room link here to verify and track progress."}
                      </span>
                    )}
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                    <span>{isShortlet ? 'Note to host (optional)' : 'Message to agent (optional)'}</span>
                    <textarea
                      rows={2}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        isShortlet
                          ? 'Estimated arrival time or any special request...'
                          : 'Preferred inspection day or any quick question...'
                      }
                      style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(20,20,19,0.16)', fontSize: 13, resize: 'vertical' }}
                    />
                  </label>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={closeInquiryModal}
                      style={{
                        height: 44,
                        padding: '0 18px',
                        borderRadius: 12,
                        border: '1px solid rgba(20,20,19,0.16)',
                        background: '#ffffff',
                        color: '#4a4642',
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !isFormValid}
                      className="web-booking-cta"
                      style={{ width: 'auto', height: 44, padding: '0 22px' }}
                    >
                      <Send size={15} />
                      <span>
                        {submitting
                          ? 'Sending...'
                          : isShortlet
                            ? isInstantBook
                              ? 'Email Booking Link'
                              : 'Send Booking Request'
                            : 'Email Deal Link'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
