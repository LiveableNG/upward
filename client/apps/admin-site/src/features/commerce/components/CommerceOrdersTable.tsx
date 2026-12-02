import React, { useState } from 'react'
import {
  Package,
  Truck,
  Wrench,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Clock,
  MapPin,
  Phone,
  MessageSquare,
  Key,
  Star,
  XCircle,
  ShieldAlert,
  CheckCircle2,
  Wallet,
  Calendar,
} from 'lucide-react'
import { Modal } from '../../../components/common/modal/Modal'
import type {
  AdminCommerceItem,
  AdminCommerceOrder,
  AdminCommerceSubOrder,
  AdminFulfilmentTransitionAction,
} from '../types'
import { SubOrderFulfilmentModal } from './SubOrderFulfilmentModal'
import { CancelOrderModal } from './CancelOrderModal'

function formatKoboToNgn(koboStr: string): string {
  const amount = Number(koboStr) / 100
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}

function getFulfilmentBadge(status: string) {
  switch (status) {
    case 'QUOTE_REQUESTED':
      return {
        label: 'Quote Requested',
        bg: 'rgba(217, 119, 87, 0.12)',
        color: '#C2501F',
        border: 'rgba(217, 119, 87, 0.3)',
      }
    case 'QUOTE_PROVIDED':
      return {
        label: 'Quote Sent',
        bg: 'rgba(99, 102, 241, 0.1)',
        color: '#4F46E5',
        border: 'rgba(99, 102, 241, 0.28)',
      }
    case 'QUOTE_DECLINED':
      return {
        label: 'Quote Declined',
        bg: 'rgba(220, 38, 38, 0.1)',
        color: '#DC2626',
        border: 'rgba(220, 38, 38, 0.28)',
      }
    case 'ORDER_CONFIRMED':
      return {
        label: 'Awaiting Vendor',
        bg: 'rgba(217, 119, 6, 0.08)',
        color: '#D97706',
        border: 'rgba(217, 119, 6, 0.2)',
      }
    case 'PROCESSING':
      return {
        label: 'In Preparation',
        bg: 'rgba(59, 130, 246, 0.08)',
        color: '#2563EB',
        border: 'rgba(59, 130, 246, 0.2)',
      }
    case 'DISPATCHED':
      return {
        label: 'Dispatched & En Route',
        bg: 'rgba(13, 148, 136, 0.08)',
        color: '#0D9488',
        border: 'rgba(13, 148, 136, 0.2)',
      }
    case 'OUT_FOR_DELIVERY':
    case 'TECHNICIAN_EN_ROUTE':
      return {
        label: 'Out for Delivery',
        bg: 'rgba(139, 92, 246, 0.08)',
        color: '#7C3AED',
        border: 'rgba(139, 92, 246, 0.2)',
      }
    case 'DELIVERED':
    case 'SERVICE_COMPLETED':
      return {
        label: 'Delivered',
        bg: 'rgba(16, 185, 129, 0.1)',
        color: '#059669',
        border: 'rgba(16, 185, 129, 0.25)',
      }
    case 'RECEIVED_CONFIRMED':
      return {
        label: 'Received & Confirmed',
        bg: 'rgba(5, 150, 105, 0.15)',
        color: '#047857',
        border: 'rgba(5, 150, 105, 0.3)',
      }
    case 'DISPUTED':
      return {
        label: 'Disputed',
        bg: 'rgba(220, 38, 38, 0.08)',
        color: '#DC2626',
        border: 'rgba(220, 38, 38, 0.2)',
      }
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        bg: 'rgba(107, 114, 128, 0.1)',
        color: '#6B7280',
        border: 'rgba(107, 114, 128, 0.2)',
      }
    default:
      return {
        label: status ? status.replace(/_/g, ' ') : 'Pending',
        bg: 'rgba(0,0,0,0.05)',
        color: 'var(--text-muted)',
        border: 'var(--border)',
      }
  }
}

interface CommerceOrdersTableProps {
  orders: AdminCommerceOrder[]
  total: number
  loading: boolean
  onUpdateSubOrder: (
    subOrderUuid: string,
    payload: {
      action: AdminFulfilmentTransitionAction
      carrierName?: string
      trackingNumber?: string
      trackingUrl?: string
      serviceScheduledAt?: string
      serviceWindowNotes?: string
      technicianName?: string
      technicianPhone?: string
      adminOperationalNotes?: string
    },
  ) => Promise<any>
  onCancelOrder?: (orderUuid: string, reason: string) => Promise<any>
  onSetSubOrderQuote?: (
    subOrderUuid: string,
    payload: { quotedPriceNgn: number; quoteNotes?: string },
  ) => Promise<any>
  onPostSubOrderMessage?: (subOrderUuid: string, message: string) => Promise<any>
  onResolveEscrowItem?: (
    itemUuid: string,
    action: 'REFUND_TO_WALLET' | 'SETTLE_TO_UPWARD',
    notes?: string,
  ) => Promise<any>
}

export function CommerceOrdersTable({
  orders,
  total,
  loading,
  onUpdateSubOrder,
  onCancelOrder,
  onSetSubOrderQuote,
  onPostSubOrderMessage,
  onResolveEscrowItem,
}: CommerceOrdersTableProps) {
  const [activeSubOrderForEdit, setActiveSubOrderForEdit] = useState<AdminCommerceSubOrder | null>(null)
  const [orderToCancel, setOrderToCancel] = useState<AdminCommerceOrder | null>(null)
  const [expandedOrderUuids, setExpandedOrderUuids] = useState<Record<string, boolean>>({})
  const [resolvingItemUuid, setResolvingItemUuid] = useState<string | null>(null)
  const [resolveModalTarget, setResolveModalTarget] = useState<{
    order: AdminCommerceOrder
    subOrder: AdminCommerceSubOrder
    item: AdminCommerceItem
    action: 'REFUND_TO_WALLET' | 'SETTLE_TO_UPWARD'
  } | null>(null)
  const [resolveNotes, setResolveNotes] = useState('')

  const toggleExpand = (orderUuid: string) => {
    setExpandedOrderUuids((prev) => ({
      ...prev,
      [orderUuid]: !prev[orderUuid],
    }))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Showing <strong>{orders.length}</strong> of <strong>{total}</strong> commerce orders
        </span>
      </div>

      <div className="table-wrapper">
        <div className="table-container">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: 'var(--surface-hover)',
                  borderBottom: '2px solid var(--border)',
                }}
              >
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', width: '160px' }}>
                  Order # & Date
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Customer & Delivery
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', width: '180px' }}>
                  Shipments / Vendors
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', width: '140px' }}>
                  Total Amount
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', width: '150px' }}>
                  Payment & Status
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', textAlign: 'right', width: '150px' }}>
                  Sub-Orders
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Clock size={16} className="loader" />
                      <span>Loading commerce orders...</span>
                    </div>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 48, textAlign: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <Package size={36} color="var(--text-muted)" />
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
                        No orders found
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                        There are no customer commerce orders matching the filter criteria.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isExpanded = !!expandedOrderUuids[order.uuid]
                  const subOrdersCount = (order.subOrders || []).length
                  const isPaid = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus)
                  const allOrderItems = (order.subOrders || []).flatMap((s) => s.items || [])
                  const kitovuSubOrders = (order.subOrders || []).filter((s) => {
                    const slug = (s.vendor?.slug || '').toLowerCase()
                    const name = (s.vendor?.name || '').toLowerCase()
                    return slug === 'kitovu' || name.includes('kitovu')
                  })
                  const scheduledDeliveryIso = kitovuSubOrders
                    .flatMap((s) => s.items || [])
                    .map(
                      (it) =>
                        it.snapshotData?.priceLock?.cycleDeliveryAt ||
                        (it.snapshotData?.priceLock?.cycleKey
                          ? `${it.snapshotData.priceLock.cycleKey}T09:00:00+01:00`
                          : null),
                    )
                    .find(Boolean) as string | undefined
                  const scheduledDeliveryLabel = scheduledDeliveryIso
                    ? new Date(scheduledDeliveryIso).toLocaleDateString('en-NG', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : null
                  const flaggedItemsCount = allOrderItems.filter((i) => i.confirmationStatus === 'DISPUTED').length
                  const primarySubOrder = (order.subOrders || [])[0]
                  const primaryStatusBadge =
                    flaggedItemsCount > 0
                      ? {
                          label: `${flaggedItemsCount} Flagged Item${flaggedItemsCount > 1 ? 's' : ''}`,
                          bg: 'rgba(220, 38, 38, 0.1)',
                          color: '#DC2626',
                          border: 'rgba(220, 38, 38, 0.28)',
                        }
                      : order.status === 'PARTIALLY_REFUNDED'
                        ? {
                            label: 'Partially Refunded',
                            bg: 'rgba(124, 58, 237, 0.1)',
                            color: '#6D28D9',
                            border: 'rgba(124, 58, 237, 0.25)',
                          }
                        : order.status === 'REFUNDED'
                          ? {
                              label: 'Refunded',
                              bg: 'rgba(124, 58, 237, 0.1)',
                              color: '#6D28D9',
                              border: 'rgba(124, 58, 237, 0.25)',
                            }
                          : primarySubOrder
                            ? getFulfilmentBadge(primarySubOrder.customerStatus)
                            : null
                  const ratingSubOrder = (order.subOrders || []).find((s) => typeof s.customerRating === 'number' && s.customerRating > 0)
                  const isServiceOrder = (order.subOrders || []).some((s) =>
                    (s.items || []).some((i) => i.offeringType === 'SERVICE'),
                  )
                  const isUnquotedService = isServiceOrder && Number(order.totalAmountKobo || 0) <= 0
                  const isQuoteDeclinedOrder = primarySubOrder?.customerStatus === 'QUOTE_DECLINED'
                  const declinedQuoteEvent = isQuoteDeclinedOrder
                    ? (primarySubOrder?.fulfilmentEvents || []).find(
                        (ev: any) =>
                          ev.status === 'QUOTE_DECLINED' ||
                          (ev.title || '').toLowerCase().includes('declined'),
                      )
                    : null

                  return (
                    <React.Fragment key={order.uuid}>
                      <tr
                        style={{
                          borderBottom: isExpanded ? 'none' : '1px solid var(--border)',
                          backgroundColor: isExpanded ? 'var(--surface-hover)' : 'transparent',
                          transition: 'background-color 0.15s ease',
                        }}
                      >
                        {/* Order Number & Date */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                          <div
                            style={{
                              fontFamily: 'monospace',
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--text)',
                              background: 'var(--surface)',
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                              display: 'inline-block',
                              marginBottom: 4,
                            }}
                          >
                            {order.orderNumber}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {formatDate(order.createdAt)}
                          </div>
                        </td>

                        {/* Customer & Delivery */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>
                              {order.recipientName}
                            </span>
                            {order.recipientPhone && (
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                ({order.recipientPhone})
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: 'var(--text-secondary)',
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 4,
                              maxWidth: 360,
                              lineHeight: 1.4,
                            }}
                          >
                            <MapPin size={13} style={{ flexShrink: 0, marginTop: 2, color: 'var(--text-muted)' }} />
                            <span>{order.deliveryAddress}</span>
                          </div>
                          {scheduledDeliveryLabel && (
                            <div
                              style={{
                                marginTop: 6,
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: 'var(--clay, #C2501F)',
                                background: 'rgba(182, 91, 55, 0.08)',
                                border: '1px solid rgba(182, 91, 55, 0.22)',
                                borderRadius: 6,
                                padding: '3px 8px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              <Calendar size={11} style={{ flexShrink: 0 }} />
                              <span>Scheduled Delivery: {scheduledDeliveryLabel}</span>
                            </div>
                          )}
                          {(order.deliveryNotes || order.deliveryInstructions) && (
                            isServiceOrder ? (
                              <div
                                style={{
                                  marginTop: 6,
                                  fontSize: 12,
                                  color: 'var(--text, #1a1714)',
                                  background: 'rgba(194, 80, 31, 0.06)',
                                  border: '1px solid rgba(194, 80, 31, 0.2)',
                                  borderRadius: 7,
                                  padding: '5px 9px',
                                  display: 'inline-flex',
                                  alignItems: 'flex-start',
                                  gap: 6,
                                  maxWidth: 360,
                                  lineHeight: 1.4,
                                }}
                              >
                                <MessageSquare size={12} style={{ flexShrink: 0, marginTop: 2, color: 'var(--clay, #C2501F)' }} />
                                <span>
                                  <strong style={{ color: 'var(--clay, #C2501F)' }}>Service Request:</strong>{' '}
                                  {order.deliveryNotes || order.deliveryInstructions}
                                </span>
                              </div>
                            ) : (
                              <div
                                style={{
                                  marginTop: 6,
                                  fontSize: 11.5,
                                  color: '#92400e',
                                  background: '#fef3c7',
                                  border: '1px solid #fde68a',
                                  borderRadius: 5,
                                  padding: '3px 7px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  maxWidth: 360,
                                  lineHeight: 1.35,
                                }}
                              >
                                <Key size={11} style={{ flexShrink: 0 }} />
                                <span>
                                  <strong>Gate / Driver Note:</strong> {order.deliveryNotes || order.deliveryInstructions}
                                </span>
                              </div>
                            )
                          )}
                          {isQuoteDeclinedOrder && (
                            <div
                              style={{
                                marginTop: 6,
                                fontSize: 12,
                                color: '#991b1b',
                                background: 'rgba(220, 38, 38, 0.06)',
                                border: '1px solid rgba(220, 38, 38, 0.22)',
                                borderRadius: 7,
                                padding: '5px 9px',
                                display: 'inline-flex',
                                alignItems: 'flex-start',
                                gap: 6,
                                maxWidth: 360,
                                lineHeight: 1.4,
                              }}
                            >
                              <XCircle size={12} style={{ flexShrink: 0, marginTop: 2, color: '#dc2626' }} />
                              <span>
                                <strong>Declined Quote:</strong>{' '}
                                {declinedQuoteEvent?.description || 'Customer declined the quoted price. Open Details to send a revised quote or close the request.'}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Sub-Orders / Vendors */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                            {subOrdersCount}{' '}
                            {isServiceOrder
                              ? subOrdersCount === 1
                                ? 'Service'
                                : 'Services'
                              : subOrdersCount === 1
                                ? 'Shipment'
                                : 'Shipments'}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {(order.subOrders || []).map((sub) => (
                              <span
                                key={sub.uuid}
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  background: 'var(--surface)',
                                  border: '1px solid var(--border)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {sub.vendor?.name || 'Upward Merchant'}
                              </span>
                            ))}
                          </div>
                        </td>

                        {/* Total Amount */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                          {isUnquotedService ? (
                            <>
                              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--clay, #C2501F)' }}>
                                Pending Quote
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                Custom Service
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>
                                {formatKoboToNgn(order.totalAmountKobo)}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {isServiceOrder
                                  ? 'Custom Quote'
                                  : `Delivery: ${formatKoboToNgn(order.deliveryFeeKobo)}`}
                              </div>
                            </>
                          )}
                        </td>

                        {/* Payment & Fulfilment Status */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 6,
                                display: 'inline-block',
                                background:
                                  order.paymentStatus === 'PAID'
                                    ? 'rgba(16, 185, 129, 0.1)'
                                    : order.paymentStatus === 'PARTIALLY_REFUNDED' ||
                                        order.paymentStatus === 'REFUNDED'
                                      ? 'rgba(124, 58, 237, 0.1)'
                                      : 'rgba(245, 158, 11, 0.1)',
                                color:
                                  order.paymentStatus === 'PAID'
                                    ? '#059669'
                                    : order.paymentStatus === 'PARTIALLY_REFUNDED' ||
                                        order.paymentStatus === 'REFUNDED'
                                      ? '#6d28d9'
                                      : '#d97706',
                                border: `1px solid ${
                                  order.paymentStatus === 'PAID'
                                    ? 'rgba(16, 185, 129, 0.2)'
                                    : order.paymentStatus === 'PARTIALLY_REFUNDED' ||
                                        order.paymentStatus === 'REFUNDED'
                                      ? 'rgba(124, 58, 237, 0.24)'
                                      : 'rgba(245, 158, 11, 0.2)'
                                }`,
                              }}
                            >
                              {order.paymentStatus.replace(/_/g, ' ')}
                            </span>
                            {primaryStatusBadge && (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  display: 'inline-block',
                                  background: primaryStatusBadge.bg,
                                  color: primaryStatusBadge.color,
                                  border: `1px solid ${primaryStatusBadge.border}`,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {primaryStatusBadge.label}
                              </span>
                            )}
                            {ratingSubOrder?.customerRating && (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  color: '#b45309',
                                  border: '1px solid rgba(245, 158, 11, 0.3)',
                                  whiteSpace: 'nowrap',
                                }}
                                title={ratingSubOrder.customerFeedback ? `"${ratingSubOrder.customerFeedback}"` : 'Customer Review'}
                              >
                                <Star size={11} fill="#f59e0b" color="#f59e0b" />
                                <span>{ratingSubOrder.customerRating}.0★ Review</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Actions (View & Cancel) */}
                        <td style={{ padding: '14px 16px', verticalAlign: 'top', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {onCancelOrder &&
                              !['CANCELLED', 'COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(
                                order.status,
                              ) &&
                              !(order.subOrders || []).some((s) =>
                                ['DELIVERED', 'SERVICE_COMPLETED', 'RECEIVED_CONFIRMED', 'DISPUTED'].includes(
                                  s.customerStatus,
                                ),
                              ) &&
                              !allOrderItems.some(
                                (it) =>
                                  it.confirmationStatus === 'CONFIRMED' ||
                                  it.confirmationStatus === 'REFUNDED',
                              ) && (
                              <button
                                type="button"
                                onClick={() => setOrderToCancel(order)}
                                className="btn btn-secondary"
                                style={{
                                  height: 32,
                                  padding: '0 10px',
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  color: '#dc2626',
                                  borderColor: 'rgba(220, 38, 38, 0.25)',
                                  backgroundColor: 'rgba(220, 38, 38, 0.04)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  whiteSpace: 'nowrap',
                                }}
                                title={isQuoteDeclinedOrder ? 'Close this declined quote request' : 'Cancel this order and notify customer'}
                              >
                                <XCircle size={13} />
                                <span>{isQuoteDeclinedOrder ? 'Close Request' : 'Cancel'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => toggleExpand(order.uuid)}
                              className="btn btn-secondary"
                              style={{
                                height: 32,
                                padding: '0 12px',
                                fontSize: 12,
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span>{isExpanded ? 'Hide Details' : `View (${subOrdersCount})`}</span>
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Nested Sub-Orders Row */}
                      {isExpanded && (
                        <tr style={{ borderBottom: '1px solid var(--border)' }}>
                          <td colSpan={6} style={{ padding: '0 16px 16px 16px', background: 'var(--surface-hover)' }}>
                            <div
                              style={{
                                background: 'var(--white)',
                                border: '1px solid var(--border)',
                                borderRadius: 10,
                                padding: '12px 14px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12,
                              }}
                            >
                              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                Sub-Orders & Fulfilment Milestones for {order.orderNumber}
                              </div>

                              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                {(order.subOrders || []).map((subOrder) => {
                                  const isService = (subOrder.items || []).some((i) => i.offeringType === 'SERVICE')

                                  return (
                                    <div
                                      key={subOrder.uuid}
                                      style={{
                                        border: '1px solid var(--border)',
                                        borderRadius: 8,
                                        padding: 12,
                                        background: 'var(--bg)',
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        justifyContent: 'space-between',
                                        gap: 16,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 280 }}>
                                        <div
                                          style={{
                                            width: 36,
                                            height: 36,
                                            borderRadius: 8,
                                            background: 'var(--accent-faint)',
                                            border: '1px solid var(--accent-muted)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            color: 'var(--accent)',
                                            flexShrink: 0,
                                          }}
                                        >
                                          {isService ? <Wrench size={18} /> : <Truck size={18} />}
                                        </div>

                                        <div>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                            <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
                                              {subOrder.subOrderNumber}
                                            </span>
                                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                              · Vendor: <strong>{subOrder.vendor?.name || 'Upward Merchant'}</strong>
                                            </span>
                                          </div>

                                          {/* Items List with Escrow Status & Admin Resolution Controls */}
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                                            {(subOrder.items || []).map((item) => {
                                              const status = item.confirmationStatus || 'PENDING'
                                              const escrowKobo = Number(item.escrowAmountKobo || 0)
                                              const canResolve =
                                                ['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus) &&
                                                Boolean(onResolveEscrowItem) &&
                                                status === 'DISPUTED'
                                              const badgeStyle =
                                                status === 'CONFIRMED'
                                                  ? { bg: 'rgba(16, 185, 129, 0.12)', color: '#047857', label: 'Confirmed & Settled' }
                                                  : status === 'DISPUTED'
                                                  ? { bg: 'rgba(220, 38, 38, 0.1)', color: '#dc2626', label: 'Flagged — Held in Escrow' }
                                                  : status === 'REFUNDED'
                                                  ? { bg: 'rgba(124, 58, 237, 0.1)', color: '#6d28d9', label: 'Refunded to Wallet' }
                                                  : { bg: 'rgba(245, 158, 11, 0.12)', color: '#b45309', label: 'Held in Escrow' }

                                              return (
                                                <div
                                                  key={item.uuid}
                                                  style={{
                                                    fontSize: 12.5,
                                                    color: 'var(--text-secondary)',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: 4,
                                                    padding: status === 'DISPUTED' ? '6px 8px' : '2px 0',
                                                    borderRadius: 6,
                                                    background:
                                                      status === 'DISPUTED'
                                                        ? 'rgba(220, 38, 38, 0.04)'
                                                        : 'transparent',
                                                    border:
                                                      status === 'DISPUTED'
                                                        ? '1px solid rgba(220, 38, 38, 0.2)'
                                                        : 'none',
                                                  }}
                                                >
                                                  <div
                                                    style={{
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      justifyContent: 'space-between',
                                                      gap: 8,
                                                      flexWrap: 'wrap',
                                                    }}
                                                  >
                                                    <div>
                                                      {item.offeringType === 'SERVICE' && Number(item.totalPriceKobo || 0) <= 0 ? (
                                                        <>
                                                          • {item.snapshotData?.title || 'Service Request'}{' '}
                                                          <span style={{ color: 'var(--clay, #C2501F)', fontWeight: 600 }}>
                                                            (Pending Quote)
                                                          </span>
                                                        </>
                                                      ) : (
                                                        <>
                                                          • {item.snapshotData?.title || 'Merchandise Item'} × {item.quantity} (
                                                          {formatKoboToNgn(item.totalPriceKobo)})
                                                        </>
                                                      )}
                                                      {isPaid && (
                                                        <span
                                                          style={{
                                                            marginLeft: 8,
                                                            fontSize: 10.5,
                                                            fontWeight: 700,
                                                            padding: '1px 6px',
                                                            borderRadius: 999,
                                                            background: badgeStyle.bg,
                                                            color: badgeStyle.color,
                                                          }}
                                                        >
                                                          {badgeStyle.label}
                                                          {escrowKobo > 0 && status !== 'CONFIRMED' && status !== 'REFUNDED'
                                                            ? ` · ${formatKoboToNgn(String(escrowKobo))}`
                                                            : ''}
                                                        </span>
                                                      )}
                                                    </div>

                                                    {canResolve && status === 'DISPUTED' && (
                                                      <div style={{ display: 'flex', gap: 6 }}>
                                                        <button
                                                          type="button"
                                                          disabled={resolvingItemUuid === item.uuid}
                                                          onClick={() => {
                                                            setResolveNotes('')
                                                            setResolveModalTarget({
                                                              order,
                                                              subOrder,
                                                              item,
                                                              action: 'REFUND_TO_WALLET',
                                                            })
                                                          }}
                                                          style={{
                                                            border: '1px solid rgba(124, 58, 237, 0.35)',
                                                            background: 'rgba(124, 58, 237, 0.08)',
                                                            color: '#6d28d9',
                                                            borderRadius: 6,
                                                            padding: '4px 9px',
                                                            fontSize: 11,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                          }}
                                                        >
                                                          <Wallet size={11} />
                                                          <span>Refund to Wallet</span>
                                                        </button>
                                                        <button
                                                          type="button"
                                                          disabled={resolvingItemUuid === item.uuid}
                                                          onClick={() => {
                                                            setResolveNotes('')
                                                            setResolveModalTarget({
                                                              order,
                                                              subOrder,
                                                              item,
                                                              action: 'SETTLE_TO_UPWARD',
                                                            })
                                                          }}
                                                          style={{
                                                            border: '1px solid rgba(16, 185, 129, 0.35)',
                                                            background: 'rgba(16, 185, 129, 0.08)',
                                                            color: '#047857',
                                                            borderRadius: 6,
                                                            padding: '4px 9px',
                                                            fontSize: 11,
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                          }}
                                                        >
                                                          <CheckCircle2 size={11} />
                                                          <span>Resolve &amp; Settle</span>
                                                        </button>
                                                      </div>
                                                    )}
                                                  </div>

                                                  {item.issueReason && (
                                                    <div style={{ fontSize: 11.5, color: '#b91c1c', paddingLeft: 10 }}>
                                                      Tenant report: <strong>{item.issueReason}</strong>
                                                      {item.issueNotes ? ` — ${item.issueNotes}` : ''}
                                                    </div>
                                                  )}
                                                </div>
                                              )
                                            })}
                                          </div>

                                          {/* Status & Carrier / Tracking meta */}
                                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                                            <span
                                              style={{
                                                fontSize: 11,
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: 4,
                                                background: 'rgba(59, 130, 246, 0.1)',
                                                color: '#2563eb',
                                              }}
                                            >
                                              {subOrder.customerStatus.replace(/_/g, ' ')}
                                            </span>

                                            {subOrder.carrierName && (
                                              <span style={{ color: 'var(--text-muted)' }}>
                                                Carrier: <strong>{subOrder.carrierName}</strong>
                                                {subOrder.trackingNumber && ` (${subOrder.trackingNumber})`}
                                              </span>
                                            )}

                                            {subOrder.trackingUrl && (
                                              <a
                                                href={subOrder.trackingUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: 3,
                                                  color: 'var(--accent)',
                                                  textDecoration: 'underline',
                                                  fontWeight: 600,
                                                }}
                                              >
                                                <span>Track</span>
                                                <ExternalLink size={12} />
                                              </a>
                                            )}

                                            {/* Driver / Courier Details */}
                                            {(subOrder.technicianName || subOrder.technicianPhone) && (
                                              <span
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: 5,
                                                  padding: '2px 8px',
                                                  borderRadius: 4,
                                                  background: 'rgba(182, 91, 55, 0.08)',
                                                  border: '1px solid rgba(182, 91, 55, 0.2)',
                                                  color: 'var(--clay)',
                                                  fontSize: 11.5,
                                                  fontWeight: 600,
                                                }}
                                              >
                                                <Phone size={11} />
                                                <span>
                                                  {isService ? 'Assigned Crew' : 'Driver'}: <strong>{subOrder.technicianName || 'Assigned'}</strong>
                                                  {subOrder.technicianPhone && (
                                                    <a
                                                      href={`tel:${subOrder.technicianPhone}`}
                                                      style={{ color: 'inherit', marginLeft: 4, textDecoration: 'underline' }}
                                                      title="Call driver"
                                                    >
                                                      ({subOrder.technicianPhone})
                                                    </a>
                                                  )}
                                                </span>
                                              </span>
                                            )}

                                            {subOrder.serviceScheduledAt && (
                                              <span style={{ color: 'var(--text-muted)' }}>
                                                Appointment: <strong>{formatDate(subOrder.serviceScheduledAt)}</strong>
                                              </span>
                                            )}
                                          </div>

                                          {/* Operational Dispatch / Logistics Notes */}
                                          {subOrder.adminOperationalNotes && (
                                            <div
                                              style={{
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: 6,
                                                marginTop: 8,
                                                padding: '6px 10px',
                                                borderRadius: 6,
                                                background: 'rgba(0, 0, 0, 0.03)',
                                                border: '1px solid var(--border)',
                                                fontSize: 12,
                                                color: 'var(--text-secondary)',
                                                lineHeight: 1.4,
                                              }}
                                            >
                                              <MessageSquare size={13} style={{ flexShrink: 0, marginTop: 2, color: 'var(--clay)' }} />
                                              <div>
                                                <strong style={{ color: 'var(--text)' }}>Dispatch Note:</strong> {subOrder.adminOperationalNotes}
                                              </div>
                                            </div>
                                          )}

                                          {/* Verified Customer Rating & Feedback */}
                                          {typeof subOrder.customerRating === 'number' && subOrder.customerRating > 0 && (
                                            <div
                                              style={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 6,
                                                marginTop: 8,
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                                background: 'rgba(245, 158, 11, 0.07)',
                                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                              }}
                                            >
                                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                  {[1, 2, 3, 4, 5].map((starVal) => (
                                                    <Star
                                                      key={starVal}
                                                      size={12}
                                                      fill={starVal <= (subOrder.customerRating || 0) ? '#f59e0b' : 'none'}
                                                      color={starVal <= (subOrder.customerRating || 0) ? '#f59e0b' : 'var(--text-muted)'}
                                                    />
                                                  ))}
                                                  <span style={{ fontSize: 12, fontWeight: 800, color: '#92400e', marginLeft: 4 }}>
                                                    {subOrder.customerRating}.0 / 5.0
                                                  </span>
                                                  <span style={{ fontSize: 11, color: '#b45309', fontWeight: 600 }}>
                                                    (Verified Customer Review)
                                                  </span>
                                                </div>
                                                {subOrder.tenantConfirmedAt && (
                                                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                                    {formatDate(subOrder.tenantConfirmedAt)}
                                                  </span>
                                                )}
                                              </div>
                                              {subOrder.customerFeedback && (
                                                <div style={{ fontSize: 12, color: '#78350f', fontStyle: 'italic', lineHeight: 1.4 }}>
                                                  &ldquo;{subOrder.customerFeedback}&rdquo;
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {/* Action Button */}
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        {isPaid ? (
                                          <button
                                            type="button"
                                            onClick={() => setActiveSubOrderForEdit(subOrder)}
                                            className="btn btn-secondary"
                                            style={{
                                              height: 32,
                                              padding: '0 12px',
                                              fontSize: 12,
                                              fontWeight: 700,
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: 6,
                                            }}
                                          >
                                            <Truck size={13} />
                                            <span>Update Milestone</span>
                                          </button>
                                        ) : subOrder.customerStatus === 'QUOTE_REQUESTED' ||
                                          subOrder.customerStatus === 'QUOTE_PROVIDED' ||
                                          subOrder.customerStatus === 'QUOTE_DECLINED' ? (
                                          <button
                                            type="button"
                                            onClick={() => setActiveSubOrderForEdit(subOrder)}
                                            className="btn btn-primary"
                                            style={{
                                              height: 32,
                                              padding: '0 12px',
                                              fontSize: 12,
                                              fontWeight: 700,
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: 6,
                                            }}
                                          >
                                            <span>
                                              {subOrder.customerStatus === 'QUOTE_DECLINED'
                                                ? 'Send Revised Quote / Chat'
                                                : subOrder.customerStatus === 'QUOTE_PROVIDED'
                                                  ? 'Edit Quote / Chat'
                                                  : 'Review & Quote'}
                                            </span>
                                          </button>
                                        ) : (
                                          <span
                                            style={{
                                              fontSize: 11.5,
                                              fontWeight: 600,
                                              color: 'var(--text-muted)',
                                              background: 'rgba(0, 0, 0, 0.04)',
                                              border: '1px dashed var(--border)',
                                              padding: '5px 10px',
                                              borderRadius: 6,
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: 4,
                                            }}
                                            title="This order was abandoned or not yet paid by the customer."
                                          >
                                            Awaiting Payment
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Update Fulfilment Modal */}
      {activeSubOrderForEdit && (
        <SubOrderFulfilmentModal
          subOrder={activeSubOrderForEdit}
          onClose={() => setActiveSubOrderForEdit(null)}
          onUpdate={onUpdateSubOrder}
          onSetQuote={onSetSubOrderQuote}
          onPostMessage={onPostSubOrderMessage}
        />
      )}

      {/* Cancel Order Modal */}
      {orderToCancel && (
        <CancelOrderModal
          isOpen={Boolean(orderToCancel)}
          order={orderToCancel}
          onClose={() => setOrderToCancel(null)}
          onConfirm={async (orderUuid, reason) => {
            if (onCancelOrder) {
              await onCancelOrder(orderUuid, reason)
            }
          }}
        />
      )}

      {/* Resolve Flagged Escrow Item Modal */}
      {onResolveEscrowItem && (
        <Modal
          isOpen={Boolean(resolveModalTarget)}
          onClose={() => {
            if (!resolvingItemUuid) setResolveModalTarget(null)
          }}
          title="Resolve Flagged Escrow Item"
          description={
            resolveModalTarget
              ? `${resolveModalTarget.order.orderNumber} · ${resolveModalTarget.order.recipientName}`
              : undefined
          }
          icon={
            resolveModalTarget?.action === 'REFUND_TO_WALLET' ? (
              <Wallet size={20} color="#6d28d9" />
            ) : (
              <ShieldAlert size={20} color="#047857" />
            )
          }
          maxWidth="500px"
          footerActions={
            resolveModalTarget ? (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(resolvingItemUuid)}
                  onClick={() => setResolveModalTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={Boolean(resolvingItemUuid)}
                  onClick={async () => {
                    const target = resolveModalTarget
                    setResolvingItemUuid(target.item.uuid)
                    try {
                      await onResolveEscrowItem(
                        target.item.uuid,
                        target.action,
                        resolveNotes.trim() || undefined,
                      )
                      setResolveModalTarget(null)
                      setResolveNotes('')
                    } finally {
                      setResolvingItemUuid(null)
                    }
                  }}
                  style={{
                    backgroundColor:
                      resolveModalTarget.action === 'REFUND_TO_WALLET' ? '#6d28d9' : '#059669',
                    borderColor:
                      resolveModalTarget.action === 'REFUND_TO_WALLET' ? '#5b21b6' : '#047857',
                    color: '#ffffff',
                  }}
                >
                  {resolvingItemUuid
                    ? 'Processing...'
                    : resolveModalTarget.action === 'REFUND_TO_WALLET'
                      ? 'Confirm Refund to Wallet'
                      : 'Confirm Resolve & Settle'}
                </button>
              </div>
            ) : undefined
          }
        >
          {resolveModalTarget && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Item & Tenant Report Summary */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'rgba(220, 38, 38, 0.04)',
                  border: '1px solid rgba(220, 38, 38, 0.18)',
                  fontSize: 12.5,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ color: 'var(--text)' }}>
                    {resolveModalTarget.item.snapshotData?.title || 'Order Item'} ×{' '}
                    {resolveModalTarget.item.quantity}
                  </strong>
                  <strong style={{ color: '#b91c1c', whiteSpace: 'nowrap' }}>
                    {formatKoboToNgn(
                      resolveModalTarget.item.escrowAmountKobo ||
                        resolveModalTarget.item.totalPriceKobo,
                    )}{' '}
                    in Escrow
                  </strong>
                </div>
                {resolveModalTarget.item.issueReason && (
                  <div style={{ color: '#991b1b', fontSize: 12 }}>
                    Customer Report: <strong>{resolveModalTarget.item.issueReason}</strong>
                    {resolveModalTarget.item.issueNotes
                      ? ` — ${resolveModalTarget.item.issueNotes}`
                      : ''}
                  </div>
                )}
              </div>

              {/* Resolution Decision Toggle */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                  Resolution Outcome
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() =>
                      setResolveModalTarget((prev) =>
                        prev ? { ...prev, action: 'REFUND_TO_WALLET' } : null,
                      )
                    }
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      border:
                        resolveModalTarget.action === 'REFUND_TO_WALLET'
                          ? '2px solid #6d28d9'
                          : '1px solid var(--border)',
                      background:
                        resolveModalTarget.action === 'REFUND_TO_WALLET'
                          ? 'rgba(124, 58, 237, 0.08)'
                          : '#ffffff',
                      color:
                        resolveModalTarget.action === 'REFUND_TO_WALLET'
                          ? '#5b21b6'
                          : 'var(--text-secondary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>Refund to Wallet</div>
                    <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                      Credits escrow back to customer’s Shopping Wallet
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setResolveModalTarget((prev) =>
                        prev ? { ...prev, action: 'SETTLE_TO_UPWARD' } : null,
                      )
                    }
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      border:
                        resolveModalTarget.action === 'SETTLE_TO_UPWARD'
                          ? '2px solid #059669'
                          : '1px solid var(--border)',
                      background:
                        resolveModalTarget.action === 'SETTLE_TO_UPWARD'
                          ? 'rgba(16, 185, 129, 0.08)'
                          : '#ffffff',
                      color:
                        resolveModalTarget.action === 'SETTLE_TO_UPWARD'
                          ? '#047857'
                          : 'var(--text-secondary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>Resolve &amp; Settle</div>
                    <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                      No refund — item verified or replaced, settle escrow
                    </div>
                  </button>
                </div>
              </div>

              {/* Optional Admin Note */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  htmlFor="resolve-escrow-notes"
                  style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}
                >
                  Resolution Note (sent to customer via email &amp; timeline)
                </label>
                <textarea
                  id="resolve-escrow-notes"
                  rows={3}
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  maxLength={500}
                  placeholder={
                    resolveModalTarget.action === 'REFUND_TO_WALLET'
                      ? 'e.g. Confirmed missing/damaged item — full item amount credited to your Shopping Wallet.'
                      : 'e.g. Verified delivery with dispatch proof / replacement delivered.'
                  }
                  style={{
                    width: '100%',
                    padding: '9px 11px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    fontSize: 12.5,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
