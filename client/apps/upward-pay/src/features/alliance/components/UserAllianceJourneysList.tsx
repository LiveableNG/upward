'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  MapPin,
  ArrowUpRight,
  Star,
  ShieldCheck,
  AlertCircle,
  XCircle,
  FileText,
  Home,
} from 'lucide-react';
import {
  useUserAllianceJourneys,
  useAcceptAllianceJourney,
  useWithdrawAllianceJourney,
} from '../hooks/useAllianceMarketplace';
import { AllianceRatingModal } from './AllianceRatingModal';
import { TotalPackageReviewSheet } from './TotalPackageReviewSheet';
import { BottomSheetModal } from '@/components/common/BottomSheetModal';
import { useToast } from '@/components/common/Toast';
import {
  getAllianceListingImage,
  ALLIANCE_REAL_ESTATE_PLACEHOLDERS,
} from '../utils/allianceImages';
import type { UserAllianceJourney } from '../types/alliance.types';

interface UserAllianceJourneysListProps {
  onExploreClick?: () => void;
}

const STAGE_STEP_MAP: Record<string, { step: number; label: string }> = {
  NEW: { step: 1, label: 'Interest Sent' },
  CONTACTED: { step: 1, label: 'Interest Sent' },
  INTERESTED: { step: 1, label: 'Interest Sent' },
  VIEWING: { step: 1, label: 'Inspection & Vetting' },
  APPLICATION: { step: 2, label: 'Sign & Pay' },
  CONVERTED: { step: 3, label: 'Deal Secured' },
  LOST: { step: 0, label: 'Closed' },
};

export const UserAllianceJourneysList: React.FC<UserAllianceJourneysListProps> = ({
  onExploreClick,
}) => {
  const { data: journeys, isLoading, isError, error, refetch } = useUserAllianceJourneys();
  const acceptMutation = useAcceptAllianceJourney();
  const withdrawMutation = useWithdrawAllianceJourney();
  const toast = useToast();

  const [filterTab, setFilterTab] = useState<'recommended' | 'active' | 'closed'>('active');
  const [withdrawTarget, setWithdrawTarget] = useState<UserAllianceJourney | null>(null);
  const [offerSheetReferralUuid, setOfferSheetReferralUuid] = useState<string | null>(null);
  const [ratingModalState, setRatingModalState] = useState<{
    isOpen: boolean;
    referralUuid: string;
    pmName: string;
  }>({
    isOpen: false,
    referralUuid: '',
    pmName: '',
  });

  const formatPrice = (amount?: number | null, currency = 'NGN') => {
    if (amount === undefined || amount === null) return 'Price on Request';
    const symbol = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦';
    return `${symbol}${amount.toLocaleString()}`;
  };

  const items = journeys || [];
  const recommendedItems = useMemo(
    () => items.filter((j) => j.status === 'ACTIVE' && j.stage === 'NEW'),
    [items],
  );
  const activeItems = useMemo(
    () => items.filter((j) => j.status !== 'CLOSED' && j.stage !== 'LOST' && j.stage !== 'NEW'),
    [items],
  );
  const closedItems = useMemo(
    () => items.filter((j) => j.status === 'CLOSED' || j.stage === 'LOST'),
    [items],
  );

  // Auto-select Recommended tab if user only has recommended items and no active items yet
  const effectiveTab =
    filterTab === 'active' && activeItems.length === 0 && recommendedItems.length > 0
      ? 'recommended'
      : filterTab;

  const visibleItems =
    effectiveTab === 'recommended'
      ? recommendedItems
      : effectiveTab === 'active'
        ? activeItems
        : closedItems;

  const handleAcceptRecommended = async (journey: UserAllianceJourney) => {
    try {
      await acceptMutation.mutateAsync(journey.referralUuid);
      toast.success('Interest confirmed! Moved to Active Deals.');
      setFilterTab('active');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to confirm interest');
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await withdrawMutation.mutateAsync(withdrawTarget.referralUuid);
      toast.success('Inquiry closed. The manager has been updated.');
      setWithdrawTarget(null);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to close inquiry');
    }
  };

  if (isLoading) {
    return (
      <div className="pay-deals__list">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="pay-alliance-skeleton">
            <div className="pay-alliance-skeleton__media" />
            <div className="pay-alliance-skeleton__line" style={{ width: '70%' }} />
            <div className="pay-alliance-skeleton__line" style={{ width: '45%' }} />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="pay-alliance-empty" style={{ borderColor: '#fca5a5' }}>
        <div
          className="pay-alliance-empty__icon"
          style={{ background: '#fee2e2', color: '#dc2626' }}
        >
          <AlertCircle size={28} />
        </div>
        <h3 className="pay-alliance-empty__title" style={{ color: '#991b1b' }}>
          Unable to Load Your Deals
        </h3>
        <p className="pay-alliance-empty__desc">
          {(error as any)?.message || 'Something went wrong while loading your inquiries.'}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="pay-alliance-empty__btn"
          style={{ background: '#dc2626' }}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="pay-alliance-empty">
        <div className="pay-alliance-empty__icon">
          <Building2 size={28} />
        </div>
        <h3 className="pay-alliance-empty__title">No Active Deals Yet</h3>
        <p className="pay-alliance-empty__desc">
          When you inquire on a listing or receive a curated home from an agent, you can track its
          progress and manage your shortlist right here.
        </p>
        {onExploreClick && (
          <button type="button" onClick={onExploreClick} className="pay-alliance-empty__btn">
            Browse Apartments
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="pay-deals">
      {/* Recommended / Active / Closed filter pills */}
      {(recommendedItems.length > 0 || closedItems.length > 0) && (
        <div className="pay-deals__tabs">
          {recommendedItems.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterTab('recommended')}
              className={`pay-deals__tab ${effectiveTab === 'recommended' ? 'pay-deals__tab--active' : ''}`}
            >
              Recommended ({recommendedItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setFilterTab('active')}
            className={`pay-deals__tab ${effectiveTab === 'active' ? 'pay-deals__tab--active' : ''}`}
          >
            Active ({activeItems.length})
          </button>
          {closedItems.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterTab('closed')}
              className={`pay-deals__tab ${effectiveTab === 'closed' ? 'pay-deals__tab--active' : ''}`}
            >
              Closed ({closedItems.length})
            </button>
          )}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="pay-alliance-empty">
          <p className="pay-alliance-empty__desc" style={{ marginBottom: 14 }}>
            {filterTab === 'active'
              ? 'You have no active property inquiries right now.'
              : 'No closed inquiries.'}
          </p>
          {filterTab === 'active' && onExploreClick && (
            <button type="button" onClick={onExploreClick} className="pay-alliance-empty__btn">
              Browse Apartments
            </button>
          )}
        </div>
      ) : (
        <div className="pay-deals__list">
          {visibleItems.map((journey) => {
            const listing = journey.listing;
            const referringPm = journey.referringPm;
            const isClosed = journey.status === 'CLOSED' || journey.stage === 'LOST';
            const isConverted = journey.stage === 'CONVERTED' || journey.status === 'CONVERTED';
            const isShortlet = listing.intent === 'SHORTLET';
            const isSale = listing.intent === 'SALE';
            const isRent = !isShortlet && !isSale;
            const stageMeta = isShortlet
              ? isConverted
                ? { step: 3, label: 'Booking Confirmed' }
                : journey.latestOffer?.status === 'SENT' || journey.latestOffer?.status === 'SIGNED'
                  ? { step: 2, label: 'Ready to Pay' }
                  : isClosed
                    ? { step: 0, label: 'Closed' }
                    : { step: 1, label: 'Request Sent' }
              : isSale
                ? isConverted
                  ? { step: 3, label: journey.latestOffer?.isDepositOnly ? 'Deposit Paid' : 'Purchase Secured' }
                  : journey.latestOffer?.status === 'SENT' || journey.latestOffer?.status === 'SIGNED'
                    ? { step: 2, label: 'Offer Ready' }
                    : isClosed
                      ? { step: 0, label: 'Closed' }
                      : { step: 1, label: 'Inquiry Sent' }
                : STAGE_STEP_MAP[journey.stage] || {
                    step: 1,
                    label: journey.stageLabel || 'In Progress',
                  };
            const dealRoomHref = journey.shareToken
              ? `/alliance/deal/${encodeURIComponent(journey.shareToken)}`
              : null;
            const detailHref = journey.shareToken
              ? `/dashboard/alliance/${listing.uuid}?ref=${encodeURIComponent(journey.shareToken)}`
              : `/dashboard/alliance/${listing.uuid}`;
            const stayDatesLabel =
              isShortlet && journey.latestOffer?.checkInDate && journey.latestOffer?.checkOutDate
                ? `${new Date(journey.latestOffer.checkInDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' })} - ${new Date(journey.latestOffer.checkOutDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' })} · ${journey.latestOffer.nightsCount || 1} night${(journey.latestOffer.nightsCount || 1) > 1 ? 's' : ''}`
                : null;

            return (
              <div key={journey.referralUuid} className="pay-deals__card">
                {/* Full-Width Tappable Cover Photo */}
                <Link href={detailHref} className="pay-deals__media">
                  <img
                    src={getAllianceListingImage({
                      primaryMedia: listing.media?.[0],
                      media: listing.media,
                      uuid: listing.uuid,
                    })}
                    alt={listing.title}
                    className="pay-deals__img"
                    loading="lazy"
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.onerror = null;
                      target.src = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0];
                    }}
                  />

                  <span
                    className={`pay-deals__status-pill ${
                      isConverted
                        ? 'pay-deals__status-pill--success'
                        : isClosed
                          ? 'pay-deals__status-pill--muted'
                          : 'pay-deals__status-pill--active'
                    }`}
                  >
                    {stageMeta.label}
                  </span>
                </Link>

                {/* Crisp, Clutter-Free Card Body */}
                <div className="pay-deals__body">
                  <div className="pay-deals__price-row">
                    <div>
                      <span className="pay-deals__price">
                        {formatPrice(listing.price, listing.currency)}
                      </span>
                      {isRent && (
                        <span className="pay-deals__period"> / yr</span>
                      )}
                      {isShortlet && (
                        <span className="pay-deals__period"> / night</span>
                      )}
                    </div>
                    <span className="pay-deals__type-tag">
                      {isShortlet ? 'Shortlet' : isSale ? 'For Sale' : listing.propertyType || 'For Rent'}
                    </span>
                  </div>

                  <Link href={detailHref} className="pay-deals__title">
                    {listing.title}
                  </Link>

                  {stayDatesLabel && (
                    <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text)', marginBottom: '2px' }}>
                      {stayDatesLabel}
                    </div>
                  )}

                  <div className="pay-deals__meta-row">
                    <MapPin size={13} />
                    <span>
                      {[listing.address, listing.city, listing.state].filter(Boolean).join(', ') ||
                        'Location on request'}
                    </span>
                  </div>

                  <div className="pay-deals__agent-row">
                    <span>
                      Via <strong>{referringPm.displayName}</strong>
                    </span>
                    <ShieldCheck size={14} style={{ color: '#16a34a', flexShrink: 0 }} />
                  </div>

                  {/* Clean 3-Segment Progress Bar */}
                  {!isClosed && (
                    <div className="pay-deals__progress">
                      <div className="pay-deals__progress-head">
                        <span>
                          Step {stageMeta.step} of 3 · <strong>{stageMeta.label}</strong>
                        </span>
                      </div>
                      <div className="pay-deals__progress-bars" aria-hidden="true">
                        {[1, 2, 3].map((n) => (
                          <span
                            key={n}
                            className={`pay-deals__progress-seg ${
                              n <= stageMeta.step
                                ? isConverted
                                  ? 'pay-deals__progress-seg--done'
                                  : 'pay-deals__progress-seg--active'
                                : ''
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Warm Action Buttons (Recommended vs Active vs Converted) */}
                  <div
                    className={`pay-deals__actions ${isConverted ? 'pay-deals__actions--converted' : ''}`}
                  >
                    {journey.stage === 'NEW' && !isClosed ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleAcceptRecommended(journey)}
                          disabled={acceptMutation.isPending}
                          className="pay-deals__btn pay-deals__btn--primary"
                        >
                          <span>
                            {acceptMutation.isPending ? 'Confirming...' : "I'm Interested"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWithdrawTarget(journey)}
                          className="pay-deals__btn pay-deals__btn--ghost"
                        >
                          <XCircle size={15} />
                          <span>Not Interested</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {journey.latestOffer &&
                        (journey.latestOffer.status === 'SENT' ||
                          journey.latestOffer.status === 'SIGNED') ? (
                          <button
                            type="button"
                            onClick={() => setOfferSheetReferralUuid(journey.referralUuid)}
                            className="pay-deals__btn pay-deals__btn--primary"
                          >
                            <FileText size={15} />
                            <span>
                              {isShortlet
                                ? 'Pay & Confirm Stay'
                                : journey.latestOffer.status === 'SIGNED'
                                  ? 'Pay Total Package'
                                  : isSale
                                    ? 'Review Offer'
                                    : 'Review Total Package'}
                            </span>
                          </button>
                        ) : isConverted ? (
                          isRent ? (
                            <Link
                              href="/dashboard/my-home?returnTo=%2Fdashboard%2Falliance%3Ftab%3Ddeals"
                              className="pay-deals__btn pay-deals__btn--primary pay-deals__btn--full"
                            >
                              <Home size={15} />
                              <span>Go to My Home</span>
                              <ArrowUpRight size={15} />
                            </Link>
                          ) : (
                            <Link
                              href={dealRoomHref || detailHref}
                              className="pay-deals__btn pay-deals__btn--primary pay-deals__btn--full"
                            >
                              <FileText size={15} />
                              <span>
                                {isShortlet ? 'View Booking Pass' : 'View Purchase & Receipt'}
                              </span>
                              <ArrowUpRight size={15} />
                            </Link>
                          )
                        ) : isClosed ? (
                          <span
                            className="pay-deals__btn pay-deals__btn--ghost"
                            style={{ opacity: 0.65, cursor: 'default' }}
                          >
                            <span>Deal Closed</span>
                          </span>
                        ) : (
                          <Link href={detailHref} className="pay-deals__btn pay-deals__btn--primary">
                            <span>View Listing</span>
                            <ArrowUpRight size={15} />
                          </Link>
                        )}

                        {!isClosed && !isConverted && (
                          <button
                            type="button"
                            onClick={() => setWithdrawTarget(journey)}
                            className="pay-deals__btn pay-deals__btn--ghost"
                          >
                            <XCircle size={15} />
                            <span>Withdraw</span>
                          </button>
                        )}

                        {isConverted && (
                          <div className="pay-deals__secondary-row">
                            {journey.latestOffer?.status === 'PAID' && (
                              <button
                                type="button"
                                onClick={() => setOfferSheetReferralUuid(journey.referralUuid)}
                                className="pay-deals__btn pay-deals__btn--secondary"
                              >
                                <FileText size={14} />
                                <span>Receipt</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setRatingModalState({
                                  isOpen: true,
                                  referralUuid: journey.referralUuid,
                                  pmName: referringPm.displayName,
                                })
                              }
                              className="pay-deals__btn pay-deals__btn--secondary"
                            >
                              <Star size={14} />
                              <span>Rate</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Withdraw Confirmation BottomSheetModal */}
      <BottomSheetModal
        isOpen={Boolean(withdrawTarget)}
        onClose={() => setWithdrawTarget(null)}
        title="Withdraw Inquiry?"
        subtitle={withdrawTarget?.listing?.title}
        maxWidth="sm"
        footer={
          <div className="pay-alliance-sheet__footer">
            <button
              type="button"
              onClick={() => setWithdrawTarget(null)}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--secondary"
            >
              Keep Active
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmWithdraw()}
              disabled={withdrawMutation.isPending}
              className="pay-alliance-sheet__btn pay-alliance-sheet__btn--primary"
            >
              {withdrawMutation.isPending ? 'Closing...' : 'Yes, Withdraw'}
            </button>
          </div>
        }
      >
        <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)', margin: '4px 0 8px' }}>
          No longer interested in this apartment? Closing this inquiry removes it from your active
          shortlist and lets the property manager know you&apos;ve moved on.
        </p>
      </BottomSheetModal>

      {/* Total Package Review, E-Sign & Payment Sheet */}
      <TotalPackageReviewSheet
        isOpen={Boolean(offerSheetReferralUuid)}
        onClose={() => setOfferSheetReferralUuid(null)}
        referralUuid={offerSheetReferralUuid}
        onCompleted={() => void refetch()}
      />

      {/* Rating Modal */}
      <AllianceRatingModal
        isOpen={ratingModalState.isOpen}
        onClose={() => setRatingModalState((prev) => ({ ...prev, isOpen: false }))}
        referralUuid={ratingModalState.referralUuid}
        pmName={ratingModalState.pmName}
      />
    </div>
  );
};
