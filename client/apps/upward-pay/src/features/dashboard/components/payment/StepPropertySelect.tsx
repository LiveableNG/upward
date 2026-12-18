import React from 'react'
import { Home, ChevronRight, AlertCircle, Plus, Clock, Receipt } from 'lucide-react'
import type { GtActivityBill } from '@/features/my-home/hooks/useMyHome'
import {
  findProofUnderReviewForProperty,
  formatManagerLabel,
  formatPendingInvoiceTitle,
  formatPropertyPaymentSubline,
  formatPropertyTitleWithUnit,
  getPendingDueBadge,
  getPropertyCardClassName,
  getRentCycleDisplay,
  isProofUnderReview,
  sortPropertiesForDisplay,
} from './propertyPayDisplay'

export function StepPropertySelect({
  properties,
  pending = [],
  gtBills = [],
  isLandlordOnly = false,
  onPayEstateBills,
  onSelect,
  onAddProperty,
  onSelectPending,
}: {
  properties: any[]
  pending?: any[]
  gtBills?: GtActivityBill[]
  isLandlordOnly?: boolean
  onPayEstateBills?: () => void
  onSelect: (prop: any) => void
  onAddProperty: () => void
  onSelectPending?: (p: any) => void
}) {
  const actionablePending = pending.filter(p => !isProofUnderReview(p))

  const estateBillsSection = gtBills.length > 0 ? (
    <section className={`pay-flow__section${actionablePending.length > 0 ? ' pay-flow__section--spaced' : ''}`}>
      <p className="pay-flow__section-label">Service Charge &amp; Estate Dues</p>
      <div className="pay-flow__property-list">
        {gtBills.map((bill) => {
          const proofStatus = bill.proof_status?.toLowerCase()
          const pillLabel =
            proofStatus === 'rejected'
              ? 'Proof rejected'
              : proofStatus === 'pending' || (Boolean(bill.proof_file) && proofStatus !== 'approved')
                ? 'In review'
                : 'Due'

          return (
            <button
              key={`${bill.propertyUuid}-${bill.id}`}
              type="button"
              className="pay-flow__card pay-flow__card--pending"
              onClick={() => onPayEstateBills?.()}
            >
              <div className="pay-flow__card-icon pay-flow__card-icon--primary">
                <Receipt size={18} />
              </div>
              <div className="pay-flow__card-body">
                <div className="pay-flow__card-top-row">
                  <div className="pay-flow__card-title">{bill.reason || 'Estate Bill'}</div>
                  <span className="pay-flow__rent-pill pay-flow__rent-pill--soon">{pillLabel}</span>
                </div>
                <div className="pay-flow__card-meta">
                  {[bill.unitName || bill.propertyLabel, `₦${bill.amount}`].filter(Boolean).join(' · ')}
                </div>
              </div>
              <ChevronRight size={18} className="pay-flow__card-trailing" />
            </button>
          )
        })}
      </div>
    </section>
  ) : null

  if (properties.length === 0) {
    if (isLandlordOnly) {
      return (
        <div>
          {estateBillsSection}

          {gtBills.length === 0 ? (
            <div className="pay-flow__empty">
              <div className="pay-flow__empty-icon">
                <Receipt size={30} />
              </div>
              <h3 className="pay-flow__empty-title">No Service Charge or Estate Dues Due</h3>
              <p className="pay-flow__empty-text">
                You&apos;re all caught up. Pending service charges and estate dues from your community manager will appear here when issued.
              </p>
              {onPayEstateBills ? (
                <button type="button" className="pay-flow__cta" onClick={onPayEstateBills}>
                  View My Home Payments
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )
    }

    return (
      <div className="pay-flow__empty">
        <div className="pay-flow__empty-icon">
          <Home size={32} />
        </div>
        <h3 className="pay-flow__empty-title">No Properties Linked</h3>
        <p className="pay-flow__empty-text">
          To build your credit score, we need to know which property you&apos;re paying for. Please add your property
          info first.
        </p>
        <button type="button" className="pay-flow__cta" onClick={onAddProperty}>
          Add Property
        </button>
      </div>
    )
  }

  const sortedProperties = sortPropertiesForDisplay(properties)

  return (
    <div>
      {estateBillsSection}

      {actionablePending.length > 0 && (
        <section className={`pay-flow__section${gtBills.length > 0 ? ' pay-flow__section--spaced' : ''}`}>
          <p className="pay-flow__section-label">Pending Invoices</p>
          {actionablePending.map((p) => {
            const dueBadge = getPendingDueBadge(p)
            const remaining = (p.total_amount || p.amount || 0) - (p.amountPaid || 0)

            return (
              <div
                key={p.uuid}
                role="button"
                tabIndex={0}
                className={`pay-flow__card pay-flow__card--pending${dueBadge?.overdue ? ' pay-flow__card--overdue' : ''}`}
                onClick={() => onSelectPending?.(p)}
                onKeyDown={(e) => e.key === 'Enter' && onSelectPending?.(p)}
              >
                <div className="pay-flow__card-icon pay-flow__card-icon--primary">
                  <ChevronRight size={20} />
                </div>
                <div className="pay-flow__card-body">
                  <div className="pay-flow__card-top-row">
                    <div className="pay-flow__card-title">{formatPendingInvoiceTitle(p)}</div>
                    {dueBadge ? (
                      <span
                        className={`pay-flow__rent-pill pay-flow__rent-pill--${dueBadge.overdue ? 'expired' : 'soon'}`}
                      >
                        {dueBadge.label}
                      </span>
                    ) : null}
                  </div>
                  <div className="pay-flow__card-meta">
                    {p.manager_name && <span>{p.manager_name} · </span>}
                    {new Intl.NumberFormat('en-NG', {
                      style: 'currency',
                      currency: p.currency || 'NGN',
                    }).format(remaining > 0 ? remaining : p.total_amount || p.amount || 0)}
                  </div>
                </div>
                <ChevronRight size={18} className="pay-flow__card-trailing" />
              </div>
            )
          })}
        </section>
      )}

      <section className={`pay-flow__section${actionablePending.length > 0 || gtBills.length > 0 ? ' pay-flow__section--spaced' : ''}`}>
        <p className="pay-flow__section-label">Your Properties</p>
        <div className="pay-flow__property-list">
          {sortedProperties.map((prop) => {
            const rentCycle = getRentCycleDisplay(prop)
            const paymentSubline = formatPropertyPaymentSubline(prop)
            const cardToneClass = getPropertyCardClassName(prop)
            const proofReview = findProofUnderReviewForProperty(pending, prop.uuid)
            const isUnderReview = !!proofReview
            const amountLabel = proofReview
              ? new Intl.NumberFormat('en-NG', {
                  style: 'currency',
                  currency: proofReview.currency || prop.currency || 'NGN',
                }).format(proofReview.total_amount || proofReview.amount || 0)
              : null

            if (isUnderReview) {
              return (
                <div
                  key={prop.uuid}
                  className="pay-flow__card pay-flow__property-card pay-flow__property-card--compact pay-flow__property-card--review"
                  aria-disabled="true"
                >
                  <div className="pay-flow__card-body">
                    <div className="pay-flow__card-top-row">
                      <div className="pay-flow__card-title">{formatPropertyTitleWithUnit(prop)}</div>
                      <span className="pay-flow__rent-pill pay-flow__rent-pill--review">Under review</span>
                    </div>
                    <div className="pay-flow__card-meta">{formatManagerLabel(prop)}</div>
                    <div className="pay-flow__card-meta pay-flow__card-meta--review">
                      <Clock size={13} />
                      Proof of payment waiting for review
                      {amountLabel ? ` · ${amountLabel}` : ''}
                    </div>
                  </div>
                </div>
              )
            }

            const hasPayoutRoute = !!(
              prop.isVerified ||
              prop.subaccount ||
              prop.dedicatedAccount ||
              prop.manualAccount
            )

            return (
              <button
                key={prop.uuid}
                type="button"
                className={`pay-flow__card pay-flow__property-card pay-flow__property-card--compact${cardToneClass ? ` ${cardToneClass}` : ''}`}
                onClick={() => onSelect(prop)}
              >
                <div className="pay-flow__card-body">
                  <div className="pay-flow__card-top-row">
                    <div className="pay-flow__card-title">{formatPropertyTitleWithUnit(prop)}</div>
                    {!hasPayoutRoute ? (
                      <span className="pay-flow__rent-pill pay-flow__rent-pill--soon">
                        Setup payment details
                      </span>
                    ) : (
                      <span className={`pay-flow__rent-pill pay-flow__rent-pill--${rentCycle.tone}`}>
                        {rentCycle.label}
                      </span>
                    )}
                  </div>
                  <div className="pay-flow__card-meta">{formatManagerLabel(prop)}</div>
                  {!hasPayoutRoute ? (
                    <div className="pay-flow__card-meta pay-flow__card-meta--review">
                      <AlertCircle size={13} />
                      Landlord bank details needed to pay rent
                    </div>
                  ) : paymentSubline ? (
                    <div className="pay-flow__card-meta pay-flow__card-meta--muted">{paymentSubline}</div>
                  ) : null}
                </div>
                <ChevronRight size={18} className="pay-flow__card-trailing" />
              </button>
            )
          })}

          <button type="button" className="pay-flow__card pay-flow__card--dashed" onClick={onAddProperty}>
            <div className="pay-flow__card-icon pay-flow__card-icon--soft">
              <Plus size={22} />
            </div>
            <div className="pay-flow__card-body">
              <div className="pay-flow__card-title">Add Property</div>
              <div className="pay-flow__card-meta pay-flow__card-meta--muted">Pay rent for a new property</div>
            </div>
            <span className="pay-flow__card-trailing">
              <ChevronRight size={18} />
            </span>
          </button>
        </div>
      </section>

      <div className="pay-flow__tip">
        <AlertCircle size={18} className="pay-flow__tip-icon" />
        <p>On-time payments will help your credit score.</p>
      </div>
    </div>
  )
}
