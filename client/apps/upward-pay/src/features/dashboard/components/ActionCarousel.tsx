'use client'

import { ArrowRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { formatCurrency } from '@/lib/utils'
import { type PendingPayment } from '../types'
import { isSelfInitiatedPayment } from './payment/paymentOrigin'
import type { GtActivityBill } from '@/features/my-home/hooks/useMyHome'
import {
  type TenantOrderSummaryDto,
  type GoalOffering,
  usePublicOfferings,
} from '@/features/goals'
import { formatEscrowCountdown, useEscrowNow } from '@/features/goals/utils/escrowCountdown'
import { useUserAllianceJourneys } from '@/features/alliance/hooks/useAllianceMarketplace'

interface ActionCarouselProps {
  pendingPayments: PendingPayment[]
  gtBills?: GtActivityBill[]
  showKYC: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rentReminders: any[]
  isIdentityVerified: boolean
  skin?: 'default' | 'proto'
  benefitsEndsAt?: string | null
  activeOrder?: TenantOrderSummaryDto | null
  activeOrders?: TenantOrderSummaryDto[]
  unpaidOrder?: TenantOrderSummaryDto | null
  promotedOffering?: GoalOffering | null
}

type Urgency = 'critical' | 'pending' | 'neutral'

interface ActionItem {
  id: string
  type: string
  title: string
  meta: string
  actionLabel: string
  action: () => void
  urgency: Urgency
  badgePill?: string
  backgroundImageUrl?: string
}

function formatShortDue(date: string | Date | undefined): string {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' })
}

function parseGtBillAmount(value: string) {
  return parseFloat(value.replace(/,/g, '')) || 0
}

function buildPaymentAlert(p: PendingPayment): Pick<ActionItem, 'title' | 'meta' | 'urgency'> {
  const remaining = p.total_amount - (p.amountPaid || 0)
  const isPartial = (p.amountPaid || 0) > 0
  const dateStr = p.due_date || p.dueDate
  const isOverdue = dateStr ? new Date(dateStr) < new Date() : false
  const dueLabel = formatShortDue(dateStr)
  const duePart = dueLabel ? `Due ${dueLabel}` : ''

  if (p.latestProof) {
    if (p.latestProof.status === 'PENDING') {
      return {
        title: 'Payment In Review',
        meta: `Your uploaded proof is being reviewed${duePart ? ` · ${duePart}` : ''}`,
        urgency: 'neutral',
      }
    }
    if (p.latestProof.status === 'REJECTED') {
      return {
        title: 'Proof Rejected',
        meta: `Action needed: ${p.latestProof.remarks || 'Document was rejected'}${duePart ? ` · ${duePart}` : ''}`,
        urgency: 'critical',
      }
    }
  }

  const isSelfInitiated = isSelfInitiatedPayment(p)
  const displayAmount = isPartial ? remaining : p.total_amount
  const amountSuffix = isPartial ? ' remaining' : ''

  if (isSelfInitiated) {
    if (isOverdue) {
      return {
        title: 'Outstanding Payment',
        meta: `${formatCurrency(remaining, p.currency)} past due${duePart ? ` · ${duePart}` : ''}`,
        urgency: 'critical',
      }
    }
    return {
      title: isPartial ? 'Complete Your Rent Payment' : 'Self-initiated Payment',
      meta: `${formatCurrency(displayAmount, p.currency)}${amountSuffix}${duePart ? ` · ${duePart}` : ''}`,
      urgency: isPartial ? 'critical' : 'pending',
    }
  }

  if (isOverdue && isPartial) {
    return {
      title: 'Overdue Rent Balance',
      meta: `${formatCurrency(remaining, p.currency)} past due${duePart ? ` · ${duePart}` : ''}`,
      urgency: 'critical',
    }
  }

  if (isOverdue) {
    return {
      title: 'Payment Overdue',
      meta: `${formatCurrency(p.total_amount, p.currency)} past due${duePart ? ` · ${duePart}` : ''}`,
      urgency: 'critical',
    }
  }

  if (isPartial) {
    return {
      title: 'Complete Your Rent Payment',
      meta: `${formatCurrency(remaining, p.currency)} remaining${duePart ? ` · ${duePart}` : ''}`,
      urgency: 'critical',
    }
  }

  return {
    title: 'New Invoice',
    meta: `${formatCurrency(p.total_amount, p.currency)} requested${duePart ? ` · ${duePart}` : ''}`,
    urgency: 'pending',
  }
}

export function ActionCarousel({
  pendingPayments,
  gtBills = [],
  showKYC,
  rentReminders,
  isIdentityVerified,
  skin = 'default',
  activeOrder,
  activeOrders,
  unpaidOrder,
  promotedOffering,
}: ActionCarouselProps) {
  const router = useRouter()
  const { data: publicOfferings } = usePublicOfferings()
  const { data: allianceJourneys } = useUserAllianceJourneys()

  const activePromo =
    promotedOffering !== undefined
      ? promotedOffering
      : (publicOfferings?.find((o) => (o.status === 'PUBLISHED' || !o.status) && o.isPromoted) ?? null)

  const items: ActionItem[] = []

  // Highest-priority Activity Center cards: Alliance Total Package Offers ready to Sign or Pay
  ;(allianceJourneys || [])
    .filter(
      (j) =>
        j.status !== 'CLOSED' &&
        j.latestOffer &&
        (j.latestOffer.status === 'SENT' || j.latestOffer.status === 'SIGNED'),
    )
    .forEach((journey) => {
      const offer = journey.latestOffer!
      const isSigned = offer.status === 'SIGNED'
      items.push({
        id: `alliance-offer-${offer.uuid}`,
        type: 'alliance-offer',
        title: isSigned ? 'Pay Your Total Package' : 'Review & Sign Agreement',
        meta: `${journey.listing.title} · ${formatCurrency(offer.totalPackageAmount, offer.currency)}`,
        actionLabel: isSigned ? 'Pay Now' : 'Review & Sign',
        action: () => router.push('/dashboard/alliance?tab=deals'),
        urgency: 'critical',
      })
    })

  const effectiveActiveOrders = activeOrders ?? (activeOrder ? [activeOrder] : [])
  const awaitingConfirmOrders = effectiveActiveOrders.filter((ord) =>
    ['DELIVERED', 'SERVICE_COMPLETED'].includes(ord.primaryStatus),
  )
  const inFlightOrders = effectiveActiveOrders.filter(
    (ord) => !['DELIVERED', 'SERVICE_COMPLETED'].includes(ord.primaryStatus),
  )
  const nowMs = useEscrowNow(awaitingConfirmOrders.some((o) => Boolean(o.coolingPeriodEndsAt)))

  // High-priority Activity Center cards for delivered orders in the 48h escrow confirmation window
  awaitingConfirmOrders.forEach((deliveredOrder) => {
    const countdown = formatEscrowCountdown(deliveredOrder.coolingPeriodEndsAt, nowMs)
    const firstItem = (deliveredOrder.itemsPreview || [])[0]
    const itemTitle = firstItem ? firstItem.title : 'Delivered Order'
    const count = deliveredOrder.itemsCount ?? (deliveredOrder.itemsPreview?.length || 1)
    const countBadge = count > 1 ? ` (+${count - 1} more)` : ''
    const countdownText = countdown
      ? countdown.isExpired
        ? 'Auto-accepting shortly'
        : `${countdown.label} to confirm`
      : '48h confirmation window'

    items.push({
      type: 'live_order',
      id: `confirm-delivery-${deliveredOrder.uuid}`,
      title: `Confirm Delivery · ${countdown ? countdown.shortLabel + ' left' : deliveredOrder.orderNumber}`,
      meta: `${itemTitle}${countBadge} · ${countdownText} · Held in Upward Escrow`,
      actionLabel: 'Confirm Items',
      action: () => router.push(`/dashboard/lifestyle/orders?uuid=${deliveredOrder.uuid}`),
      urgency: 'critical',
    })
  })

  if (inFlightOrders.length > 1) {
    items.push({
      type: 'live_order_multiple',
      id: 'live-orders-multiple',
      title: `${inFlightOrders.length} Active Orders in Progress`,
      meta: 'Multiple shipments and services underway · Track all updates',
      actionLabel: 'View All Orders',
      action: () => router.push('/dashboard/lifestyle/orders'),
      urgency: 'pending',
    })
  } else if (inFlightOrders.length === 1) {
    const singleOrder = inFlightOrders[0]
    const isService = (singleOrder.itemsPreview || []).some((i) => i.offeringType === 'SERVICE')
    const firstItem = (singleOrder.itemsPreview || [])[0]
    const statusLabel =
      singleOrder.primaryStatus === 'OUT_FOR_DELIVERY'
        ? 'Out for Delivery'
        : singleOrder.primaryStatus === 'TECHNICIAN_EN_ROUTE'
        ? 'Technician En Route'
        : singleOrder.primaryStatus === 'DISPATCHED'
        ? 'Dispatched to Carrier'
        : singleOrder.primaryStatus === 'PROCESSING'
        ? 'Order in Preparation'
        : singleOrder.primaryStatus === 'SERVICE_SCHEDULED'
        ? 'Service Scheduled'
        : singleOrder.primaryStatus === 'DISPUTED'
        ? 'Issue Under Review'
        : isService
        ? 'Booking Confirmed'
        : 'Order Confirmed'

    const itemTitle = firstItem ? firstItem.title : 'Lifestyle Order'
    const count = singleOrder.itemsCount ?? (singleOrder.itemsPreview?.length || 1)
    const countBadge = count > 1 ? ` (+${count - 1} more)` : ''

    items.push({
      type: 'live_order',
      id: `live-order-${singleOrder.uuid}`,
      title: `${statusLabel} · ${singleOrder.orderNumber}`,
      meta: `${itemTitle}${countBadge} · Tracking in progress`,
      actionLabel: 'Track Live',
      action: () => router.push(`/dashboard/lifestyle/orders?uuid=${singleOrder.uuid}`),
      urgency: 'pending',
    })
  }

  if (unpaidOrder) {
    const formattedAmt = new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(unpaidOrder.totalAmountKobo) / 100)

    items.push({
      type: 'unpaid_order',
      id: `unpaid-order-${unpaidOrder.uuid}`,
      title: `Payment Pending · ${unpaidOrder.orderNumber}`,
      meta: `Complete payment of ${formattedAmt} to begin merchant fulfilment`,
      actionLabel: 'Pay Now',
      action: () => router.push(`/dashboard/lifestyle/orders?uuid=${unpaidOrder.uuid}`),
      urgency: 'critical',
    })
  }

  if (!isIdentityVerified) {
    items.push({
      type: 'identity_verification',
      id: 'verify-identity-alert',
      title: 'Verify Your Identity',
      meta: 'Required for secure payments',
      actionLabel: 'Verify Now',
      action: () => router.push('/dashboard/verify-identity'),
      urgency: 'critical',
    })
  }

  pendingPayments.forEach((p: PendingPayment & { type?: string; amount?: number }) => {
    if (p.type === 'refund_alert') {
      items.push({
        type: 'refund',
        id: p.uuid,
        title: 'Refund Pending',
        meta: `${formatCurrency(p.amount, p.currency)} ready to claim`,
        actionLabel: 'Claim Refund',
        action: () => router.push('/dashboard/me?view=banking&edit=true'),
        urgency: 'critical',
      })
      return
    }

    if (p.status !== 'PAID' && (p.amountPaid || 0) < p.total_amount) {
      const alert = buildPaymentAlert(p)
      const proofPending = p.latestProof?.status === 'PENDING'
      const proofRejected = p.latestProof?.status === 'REJECTED'

      items.push({
        type: 'pending',
        id: p.uuid,
        ...alert,
        actionLabel: proofPending
          ? 'View status'
          : proofRejected
            ? 'Fix payment'
            : (p.amountPaid || 0) > 0
              ? 'Pay Balance Now'
              : 'Pay Now',
        action: () => {
          if (proofPending) {
            router.push('/dashboard/pay-rent')
            return
          }
          if (proofRejected && p.userPropertyUuid) {
            router.push(`/dashboard/pay-rent?propertyUuid=${p.userPropertyUuid}`)
            return
          }
          router.push(`/dashboard/pay-rent?paymentUuid=${p.uuid}`)
        },
      })
    }
  })

  gtBills.forEach((bill) => {
    const propertyHint = bill.unitName || bill.propertyLabel
    const amount = formatCurrency(parseGtBillAmount(bill.amount), 'NGN')
    const proofStatus = bill.proof_status?.toLowerCase()
    const proofRejected = proofStatus === 'rejected'
    const proofPending =
      proofStatus === 'pending' ||
      (Boolean(bill.proof_file) && !proofRejected && proofStatus !== 'approved')

    items.push({
      type: 'gt_bill',
      id: `gt-${bill.propertyUuid}-${bill.id}`,
      title: proofRejected ? 'Proof Rejected' : bill.reason || 'Bill from Manager',
      meta: proofRejected
        ? `Action needed on ${amount}${propertyHint ? ` · ${propertyHint}` : ''}`
        : proofPending
          ? `${amount} in review${propertyHint ? ` · ${propertyHint}` : ''}`
          : `${amount} requested${propertyHint ? ` · ${propertyHint}` : ''}`,
      actionLabel: proofPending ? 'View status' : proofRejected ? 'Retry payment' : 'Pay Now',
      action: () => router.push('/dashboard/my-home/payments'),
      urgency: proofRejected ? 'critical' : 'pending',
    })
  })

  rentReminders
    .filter((r) => r.urgency === 'overdue' || r.isCritical)
    .forEach((r) => {
      const isOverdue = r.urgency === 'overdue'
      items.push({
        type: 'reminder',
        id: r.id || r.uuid || r.title,
        title: r.title,
        meta: r.meta || r.desc || '',
        actionLabel: r.actionLabel || 'View',
        action: r.action || (() => {}),
        urgency: isOverdue || r.isCritical ? 'critical' : 'pending',
      })
    })

  if (showKYC) {
    items.push({
      type: 'kyc',
      id: 'kyc-alert',
      title: 'Add Your Rental Details',
      meta: 'Add your property details to track rent and build your score',
      actionLabel: 'Add Property',
      action: () => router.push('/dashboard/setup/rental'),
      urgency: 'pending',
    })
  }

  if (activePromo) {
    const promoCover =
      activePromo.promoCoverImage ||
      activePromo.media?.find((m) => m.isPrimary)?.mediaUrl ||
      activePromo.media?.[0]?.mediaUrl ||
      activePromo.imageUrl ||
      'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=900&q=80'

    const promoTarget = activePromo.uuid || activePromo.slug || String(activePromo.id)

    items.push({
      type: 'promoted_bundle_ad',
      id: `promo-bundle-${activePromo.id || activePromo.uuid}`,
      title: activePromo.promoTitle || activePromo.title || activePromo.name || 'Featured Bundle',
      meta:
        activePromo.promoSubtitle ||
        activePromo.subtitle ||
        activePromo.description ||
        'Curated essentials bundle for tenants',
      actionLabel: 'Explore Bundle',
      action: () => router.push(`/dashboard/lifestyle?id=${encodeURIComponent(promoTarget)}`),
      urgency: 'neutral',
      backgroundImageUrl: promoCover,
    })
  }

  // If there are no critical alerts (e.g. no overdue rent), elevate the Home Refresh / Promoted Bundle card to the front
  const hasCriticalAlert = items.some((item) => item.urgency === 'critical')
  if (!hasCriticalAlert) {
    const promoIdx = items.findIndex((item) => item.type === 'promoted_bundle_ad')
    if (promoIdx > 0) {
      const [promoItem] = items.splice(promoIdx, 1)
      items.unshift(promoItem)
    }
  }

  const rootClass = skin === 'proto' ? 'activity-alerts activity-alerts--proto' : 'activity-alerts'

  return (
    <div
      className={rootClass}
      role="region"
      aria-label="Action items"
      data-count={items.length}
    >
      {items.map((item) => (
        <article
          key={item.id}
          className={`activity-alerts__item activity-alerts__item--${item.urgency} ${item.type.startsWith('live_order') ? 'activity-alerts__item--live-order' : ''} ${item.type === 'unpaid_order' ? 'activity-alerts__item--unpaid-order' : ''} ${item.type === 'promoted_bundle_ad' ? 'activity-alerts__item--ad-bg' : ''}`}
          style={
            item.backgroundImageUrl
              ? {
                  backgroundImage: `linear-gradient(92deg, rgba(16, 12, 10, 0.65) 0%, rgba(16, 12, 10, 0.42) 55%, rgba(16, 12, 10, 0.15) 100%), url(${item.backgroundImageUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
          onClick={item.action}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              item.action()
            }
          }}
          role="button"
          tabIndex={0}
        >
          <div className="activity-alerts__body">
            {item.badgePill && (
              <span className="activity-alerts__ad-pill">{item.badgePill}</span>
            )}
            <div className="activity-alerts__header-row">
              {(item.type === 'live_order' || item.type === 'live_order_multiple') && (
                <span
                  className="live-order-card__beacon live-order-card__beacon--pulse"
                  style={{ backgroundColor: '#059669', flexShrink: 0, display: 'inline-block' }}
                  aria-hidden="true"
                />
              )}
              {item.type === 'unpaid_order' && (
                <span
                  className="live-order-card__beacon"
                  style={{ backgroundColor: '#D97706', flexShrink: 0, display: 'inline-block' }}
                  aria-hidden="true"
                />
              )}
              <h4 className="activity-alerts__title">
                {item.title}
              </h4>
            </div>
            {item.meta ? <p className="activity-alerts__meta">{item.meta}</p> : null}
            <span className="activity-alerts__cta">
              {item.actionLabel}
              <ArrowRight size={14} aria-hidden />
            </span>
          </div>
        </article>
      ))}
    </div>
  )
}
