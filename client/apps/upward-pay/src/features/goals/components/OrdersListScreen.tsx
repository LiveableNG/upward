'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Package,
  Clock,
  Download,
  AlertCircle,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Truck,
  Wrench,
  Loader2,
  CreditCard,
  Trash2,
} from 'lucide-react'
import {
  useTenantOrders,
  useDownloadCommerceReceipt,
  useDeleteAbandonedCommerceOrder,
} from '../hooks/useCommerceOrders'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import { useToast } from '@/components/common/Toast'
import { formatEscrowCountdown, useEscrowNow } from '../utils/escrowCountdown'
import type { CustomerFulfilmentStatus, TenantOrderSummaryDto } from '../types/commerce.types'
import '../styles/goals.css'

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
    })
  } catch {
    return dateStr
  }
}

function getStatusBadge(
  status: CustomerFulfilmentStatus,
  isService: boolean,
  paymentStatus?: string,
  orderStatus?: string,
) {
  if (orderStatus === 'CANCELLED' || status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      className: 'orders-hub__badge--cancelled',
    }
  }
  if (orderStatus === 'REFUNDED') {
    return {
      label: 'Refunded',
      className: 'orders-hub__badge--cancelled',
    }
  }
  if (orderStatus === 'PARTIALLY_REFUNDED') {
    return {
      label: 'Partially Refunded',
      className: 'orders-hub__badge--delivered',
    }
  }
  if (orderStatus === 'COMPLETED') {
    return {
      label: 'Completed',
      className: 'orders-hub__badge--delivered',
    }
  }
  if (status === 'QUOTE_REQUESTED') {
    return {
      label: 'Under Review',
      className: 'orders-hub__badge--processing',
    }
  }
  if (status === 'QUOTE_PROVIDED') {
    return {
      label: 'Price Ready',
      className: 'orders-hub__badge--confirmed',
    }
  }
  if (status === 'QUOTE_DECLINED') {
    return {
      label: 'Quote Declined',
      className: 'orders-hub__badge--cancelled',
    }
  }

  if (paymentStatus && !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(paymentStatus)) {
    return {
      label: 'Awaiting Payment',
      className: 'orders-hub__badge--unpaid',
    }
  }

  switch (status) {
    case 'ORDER_CONFIRMED':
      return {
        label: isService ? 'Confirmed' : 'Order Placed',
        className: 'orders-hub__badge--confirmed',
      }
    case 'PROCESSING':
      return {
        label: 'Processing',
        className: 'orders-hub__badge--processing',
      }
    case 'DISPATCHED':
      return {
        label: 'Dispatched',
        className: 'orders-hub__badge--dispatched',
      }
    case 'OUT_FOR_DELIVERY':
      return {
        label: 'Out for Delivery',
        className: 'orders-hub__badge--out-for-delivery',
      }
    case 'SERVICE_SCHEDULED':
      return {
        label: 'Scheduled',
        className: 'orders-hub__badge--scheduled',
      }
    case 'TECHNICIAN_EN_ROUTE':
      return {
        label: 'Tech En Route',
        className: 'orders-hub__badge--en-route',
      }
    case 'DELIVERED':
    case 'SERVICE_COMPLETED':
    case 'RECEIVED_CONFIRMED':
      return {
        label: isService ? 'Completed' : 'Delivered',
        className: 'orders-hub__badge--delivered',
      }
    case 'DISPUTED':
      return {
        label: 'Issue Under Review',
        className: 'orders-hub__badge--disputed',
      }
    default:
      return {
        label: String(status).replace('_', ' '),
        className: 'orders-hub__badge--default',
      }
  }
}

export function OrdersListSkeleton({ onBack }: { onBack?: () => void }) {
  const handleBack = onBack || (() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back()
    }
  })

  return (
    <div className="orders-hub">
      <header className="orders-hub__header">
        <button
          type="button"
          className="orders-hub__back-btn"
          onClick={handleBack}
          aria-label="Back to lifestyle marketplace"
        >
          <ArrowLeft size={16} />
          <span>Marketplace</span>
        </button>
        <div className="orders-hub__header-title">My Orders</div>
      </header>

      <div className="orders-hub__content">
        <div className="orders-hub__loading">
          {[1, 2, 3].map((i) => (
            <div key={i} className="orders-hub__skeleton animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  )
}

const NON_DELETABLE_PAYMENT_STATUSES = new Set([
  'PAID',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'REVERSED',
])

const NON_DELETABLE_ORDER_STATUSES = new Set([
  'CONFIRMED',
  'PROCESSING',
  'COMPLETED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
])

const IN_TRANSIT_OR_ACTIVE_STATUSES = new Set([
  'PROCESSING',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'SERVICE_SCHEDULED',
  'TECHNICIAN_EN_ROUTE',
  'SERVICE_COMPLETED',
  'RECEIVED_CONFIRMED',
  'DISPUTED',
])

function canUserDeleteOrder(ord: TenantOrderSummaryDto): boolean {
  if (NON_DELETABLE_PAYMENT_STATUSES.has(ord.paymentStatus)) return false
  if (NON_DELETABLE_ORDER_STATUSES.has(ord.status)) return false
  if (IN_TRANSIT_OR_ACTIVE_STATUSES.has(ord.primaryStatus)) return false
  return true
}

export function OrdersListScreen() {
  const router = useRouter()
  const toast = useToast()
  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'PAST'>('ACTIVE')
  const { data, isLoading } = useTenantOrders({ take: 50 })
  const downloadReceipt = useDownloadCommerceReceipt()
  const deleteOrder = useDeleteAbandonedCommerceOrder()
  const [downloadingUuid, setDownloadingUuid] = useState<string | null>(null)
  const [orderToDelete, setOrderToDelete] = useState<TenantOrderSummaryDto | null>(null)

  const handleConfirmDelete = async () => {
    if (!orderToDelete) return
    try {
      const res = await deleteOrder.mutateAsync(orderToDelete.uuid)
      const restoredNaira = Math.floor(Number(res.voucherRestoredKobo || 0) / 100)
      toast.success(
        restoredNaira > 0
          ? `Order ${orderToDelete.orderNumber} deleted and ₦${restoredNaira.toLocaleString('en-NG')} voucher restored.`
          : `Order ${orderToDelete.orderNumber} deleted.`,
      )
      setOrderToDelete(null)
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete this order.')
    }
  }

  const handleDownload = async (uuid: string, orderNumber: string) => {
    try {
      setDownloadingUuid(uuid)
      await downloadReceipt.mutateAsync({
        orderUuid: uuid,
        filename: `${orderNumber}-receipt.pdf`,
      })
    } catch (err: any) {
      alert(err?.message || 'Could not download receipt. Please try again.')
    } finally {
      setDownloadingUuid(null)
    }
  }

  const allOrders = data?.orders || []
  const hasAwaitingConfirmation = allOrders.some(
    (ord) =>
      ['DELIVERED', 'SERVICE_COMPLETED'].includes(ord.primaryStatus) &&
      Boolean(ord.coolingPeriodEndsAt),
  )
  const nowMs = useEscrowNow(hasAwaitingConfirmation)

  const isOrderHistory = (ord: TenantOrderSummaryDto) => {
    if (['COMPLETED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(ord.status)) {
      return true
    }
    if (ord.primaryStatus === 'RECEIVED_CONFIRMED') return true
    if (ord.primaryStatus === 'DISPUTED' && ord.disputedItemsCount === 0) return true
    if (['DELIVERED', 'SERVICE_COMPLETED'].includes(ord.primaryStatus)) {
      return (ord.pendingConfirmationCount ?? 1) <= 0
    }
    return false
  }

  const activeOrders = allOrders.filter((ord) => !isOrderHistory(ord))
  const pastOrders = allOrders.filter((ord) => isOrderHistory(ord))

  const displayedOrders = activeTab === 'ACTIVE' ? activeOrders : pastOrders

  return (
    <div className="orders-hub">
      {/* Header Bar */}
      <header className="orders-hub__header">
        <button
          type="button"
          className="orders-hub__back-btn"
          onClick={() => router.push('/dashboard/lifestyle')}
          aria-label="Back to lifestyle marketplace"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="orders-hub__header-text">
          <h1 className="orders-hub__title">My Orders & Fulfillment</h1>
          <p className="orders-hub__subtitle">Track live delivery progress, view timeline updates and download official receipts</p>
        </div>
      </header>

      {/* Tabs */}
      <div className="orders-hub__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ACTIVE'}
          className={`orders-hub__tab ${activeTab === 'ACTIVE' ? 'orders-hub__tab--active' : ''}`}
          onClick={() => setActiveTab('ACTIVE')}
        >
          <span>Active Orders</span>
          {activeOrders.length > 0 && (
            <span className="orders-hub__tab-count">{activeOrders.length}</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'PAST'}
          className={`orders-hub__tab ${activeTab === 'PAST' ? 'orders-hub__tab--active' : ''}`}
          onClick={() => setActiveTab('PAST')}
        >
          <span>Order History</span>
          {pastOrders.length > 0 && (
            <span className="orders-hub__tab-count">{pastOrders.length}</span>
          )}
        </button>
      </div>

      {/* Order List Content */}
      <div className="orders-hub__content">
        {isLoading ? (
          <div className="orders-hub__loading">
            {[1, 2].map((i) => (
              <div key={i} className="orders-hub__skeleton animate-pulse" />
            ))}
          </div>
        ) : displayedOrders.length === 0 ? (
          <div className="orders-hub__empty">
            <div className="orders-hub__empty-icon">
              <Package size={36} color="var(--text-muted)" />
            </div>
            <h3 className="orders-hub__empty-title">
              {activeTab === 'ACTIVE' ? 'No active orders in progress' : 'No past orders yet'}
            </h3>
            <p className="orders-hub__empty-desc">
              {activeTab === 'ACTIVE'
                ? 'Your active orders, tracking milestones, and technician appointments will appear here.'
                : 'Completed and fulfilled lifestyle purchases will be cataloged here for easy receipt re-download.'}
            </p>
            <button
              type="button"
              className="orders-hub__explore-btn"
              onClick={() => router.push('/dashboard/lifestyle')}
            >
              <span>Explore Marketplace</span>
              <ChevronRight size={16} />
            </button>
          </div>
        ) : (
          <div className="orders-hub__list">
            {displayedOrders.map((order) => {
              const itemsList = order.itemsPreview || []
              const isService = itemsList.some((i) => i.offeringType === 'SERVICE')
              const isCancelled =
                order.status === 'CANCELLED' ||
                order.status === 'REFUNDED' ||
                order.primaryStatus === 'CANCELLED'
              const badge = getStatusBadge(
                order.primaryStatus,
                isService,
                order.paymentStatus,
                order.status,
              )
              const isDownloading = downloadingUuid === order.uuid
              const isUnpaid =
                !isCancelled &&
                !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus)

              return (
                <div key={order.uuid} className="orders-hub__card">
                  {/* Card Header */}
                  <div className="orders-hub__card-header">
                    <div className="orders-hub__card-meta">
                      <span className="orders-hub__order-number">{order.orderNumber}</span>
                      <span className="orders-hub__dot">·</span>
                      <span className="orders-hub__date">{formatDate(order.createdAt)}</span>
                    </div>
                    <span className={`orders-hub__badge ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>

                  {/* Card Items Preview */}
                  <div className="orders-hub__items">
                    {itemsList.map((item, idx) => (
                      <div key={idx} className="orders-hub__item">
                        <div className="orders-hub__item-thumb">
                          {item.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.thumbnailUrl}
                              alt={item.title}
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none'
                              }}
                            />
                          ) : item.offeringType === 'SERVICE' ? (
                            <Wrench size={16} color="var(--clay)" />
                          ) : (
                            <Package size={16} color="var(--clay)" />
                          )}
                        </div>
                        <div className="orders-hub__item-info">
                          <div className="orders-hub__item-title">{item.title}</div>
                          <div className="orders-hub__item-sub">
                            Qty: {item.quantity} · {item.offeringType}
                          </div>
                        </div>
                      </div>
                    ))}
                    {(order.itemsCount ?? 0) > itemsList.length && (
                      <div className="orders-hub__more-items">
                        +{(order.itemsCount ?? 0) - itemsList.length} more item(s)
                      </div>
                    )}
                  </div>

                  {/* 48-Hour Escrow Confirmation Countdown Banner */}
                  {['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus) &&
                    ['DELIVERED', 'SERVICE_COMPLETED'].includes(order.primaryStatus) &&
                    (order.pendingConfirmationCount ?? 1) > 0 && (() => {
                      const countdown = formatEscrowCountdown(order.coolingPeriodEndsAt, nowMs)
                      return (
                        <div
                          style={{
                            margin: '0 0 12px',
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: 'rgba(217, 119, 87, 0.08)',
                            border: '1px solid rgba(217, 119, 87, 0.25)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                            <Clock size={14} style={{ color: 'var(--clay, #d97757)', flexShrink: 0 }} />
                            <span style={{ color: 'var(--text, #1a1714)' }}>
                              <strong>Confirm delivery:</strong>{' '}
                              {countdown ? (
                                <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#b45309' }}>
                                  {countdown.label}
                                </span>
                              ) : (
                                'Within 48 hours'
                              )}{' '}
                              <span style={{ color: 'var(--text-muted, #6b6560)' }}>
                                (auto-accepts after 48h)
                              </span>
                            </span>
                          </div>
                        </div>
                      )
                    })()}

                  {/* Card Footer */}
                  {(() => {
                    const isQuotePending =
                      order.primaryStatus === 'QUOTE_REQUESTED' &&
                      Number(order.totalAmountKobo || 0) <= 0
                    const isQuoteReady =
                      order.primaryStatus === 'QUOTE_PROVIDED' &&
                      !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) &&
                      Number(order.totalAmountKobo || 0) > 0

                    return (
                      <div className="orders-hub__card-footer">
                        <div className="orders-hub__total-wrap">
                          <span className="orders-hub__total-label">
                            {isCancelled
                              ? 'Order Total'
                              : isQuotePending
                                ? 'Pricing'
                                : isQuoteReady
                                  ? 'Service Price'
                                  : isUnpaid
                                    ? 'Total Due'
                                    : 'Total Paid'}
                          </span>
                          <span className="orders-hub__total-value">
                            {isQuotePending
                              ? 'Pending Price'
                              : formatKoboToNgn(order.totalAmountKobo)}
                          </span>
                        </div>

                        <div className="orders-hub__actions">
                          {canUserDeleteOrder(order) && (
                            <button
                              type="button"
                              className="orders-hub__receipt-btn"
                              style={{
                                color: '#dc2626',
                                borderColor: 'rgba(220, 38, 38, 0.25)',
                                background: 'rgba(220, 38, 38, 0.05)',
                              }}
                              onClick={() => setOrderToDelete(order)}
                              aria-label={`Delete abandoned order ${order.orderNumber}`}
                              title="Delete abandoned order"
                            >
                              <Trash2 size={14} />
                              <span>Delete</span>
                            </button>
                          )}

                          {['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) && (
                            <button
                              type="button"
                              className="orders-hub__receipt-btn"
                              onClick={() => handleDownload(order.uuid, order.orderNumber)}
                              disabled={isDownloading}
                              title="Download official branded PDF receipt"
                            >
                              {isDownloading ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Download size={14} />
                              )}
                              <span>Receipt</span>
                            </button>
                          )}

                          {(() => {
                            if (isQuotePending) {
                              return (
                                <button
                                  type="button"
                                  className="orders-hub__track-btn"
                                  onClick={() => router.push(`/dashboard/lifestyle/orders?uuid=${order.uuid}`)}
                                >
                                  <span>View Request</span>
                                  <ChevronRight size={14} />
                                </button>
                              )
                            }

                            if (isQuoteReady) {
                              return (
                                <button
                                  type="button"
                                  className="orders-hub__track-btn orders-hub__track-btn--pay"
                                  onClick={() => router.push(`/dashboard/lifestyle/orders?uuid=${order.uuid}`)}
                                >
                                  <CreditCard size={14} />
                                  <span>Review &amp; Pay</span>
                                </button>
                              )
                            }

                            if (isUnpaid && Number(order.totalAmountKobo || 0) > 0) {
                              return (
                                <button
                                  type="button"
                                  className="orders-hub__track-btn orders-hub__track-btn--pay"
                                  onClick={() => router.push(`/dashboard/lifestyle/orders?uuid=${order.uuid}`)}
                                >
                                  <CreditCard size={14} />
                                  <span>Pay Now</span>
                                </button>
                              )
                            }

                            const isCompleted =
                              ['DELIVERED', 'SERVICE_COMPLETED', 'RECEIVED_CONFIRMED'].includes(order.primaryStatus) ||
                              ['CANCELLED', 'REFUNDED'].includes(order.status)

                            return (
                              <button
                                type="button"
                                className={`orders-hub__track-btn ${isCompleted ? 'orders-hub__track-btn--completed' : ''}`}
                                onClick={() => router.push(`/dashboard/lifestyle/orders?uuid=${order.uuid}`)}
                              >
                                <span>{isCompleted ? 'View Details' : 'Track Live'}</span>
                                <ChevronRight size={14} />
                              </button>
                            )
                          })()}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <BottomSheetModal
        isOpen={Boolean(orderToDelete)}
        onClose={() => {
          if (!deleteOrder.isPending) setOrderToDelete(null)
        }}
        title="Delete Abandoned Order?"
        subtitle={orderToDelete ? orderToDelete.orderNumber : undefined}
        maxWidth="440px"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button
              type="button"
              onClick={() => setOrderToDelete(null)}
              disabled={deleteOrder.isPending}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 12,
                border: '1px solid var(--border-solid, #e2ddd7)',
                background: 'var(--surface, #fff)',
                color: 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: 13.5,
                cursor: 'pointer',
              }}
            >
              Keep Order
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deleteOrder.isPending}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 12,
                border: 'none',
                background: '#dc2626',
                color: '#fff',
                fontWeight: 700,
                fontSize: 13.5,
                cursor: deleteOrder.isPending ? 'not-allowed' : 'pointer',
                opacity: deleteOrder.isPending ? 0.7 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {deleteOrder.isPending ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Deleting…</span>
                </>
              ) : (
                <>
                  <Trash2 size={14} />
                  <span>Delete Order</span>
                </>
              )}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
          This unpaid order will be permanently removed from your list. Any reserved Upward Voucher
          balance linked to it will be returned to your Voucher Wallet immediately.
        </p>
      </BottomSheetModal>
    </div>
  )
}
