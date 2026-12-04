'use client'

import React, { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  Truck,
  Wrench,
  Package,
  Clock,
  Download,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  MessageSquare,
  X,
  Loader2,
  MapPin,
  Calendar,
  User,
  Phone,
  PackageCheck,
  Star,
  CreditCard,
  Key,
  Send,
  Ticket,
  Trash2,
} from 'lucide-react'
import { useToast } from '@/components/common/Toast'
import { formatEscrowCountdown, useEscrowNow } from '../utils/escrowCountdown'
import {
  useTenantOrderDetail,
  useDownloadCommerceReceipt,
  useConfirmSubOrderReceipt,
  useInitializeCommercePayment,
  useVerifyCommercePayment,
  usePostCommerceOrderMessage,
  useDeclineServiceQuote,
  useDeleteAbandonedCommerceOrder,
  useUserVoucher,
} from '../hooks/useCommerceOrders'
import { openPaystackInline } from '../utils/paystackInline'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import { haptics } from '@/lib/haptics'
import '../styles/goals.css'
import '../styles/voucher.css'
import type {
  CustomerFulfilmentStatus,
  TenantOrderDetailDto,
  TenantSubOrderDetailDto,
} from '../types/commerce.types'

function formatKoboToNgn(koboStr: string): string {
  const amount = Number(koboStr) / 100
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return 'N/A'
  try {
    return new Date(dateStr).toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  } catch {
    return dateStr
  }
}

export function OrderTrackingScreen({
  orderUuid: propOrderUuid,
  onBack,
}: {
  orderUuid?: string
  onBack?: () => void
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()

  const handleBack = () => {
    try {
      haptics.light()
    } catch (_) {}
    if (typeof onBack === 'function') {
      onBack()
      return
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
    } else {
      router.push('/dashboard/lifestyle/orders')
    }
  }

  const orderUuid = React.useMemo(() => {
    if (propOrderUuid && propOrderUuid !== 'placeholder') {
      return propOrderUuid
    }
    const fromSearch = searchParams?.get('uuid') || searchParams?.get('order') || searchParams?.get('id')
    if (fromSearch) return fromSearch
    if (typeof window !== 'undefined') {
      const parts = window.location.pathname.split('/dashboard/lifestyle/orders/')
      if (parts[1]) {
        const seg = parts[1].split(/[/?#]/)[0]
        if (seg && seg !== 'placeholder') return seg
      }
    }
    return propOrderUuid || ''
  }, [propOrderUuid, searchParams])

  const { data: order, isLoading, error } = useTenantOrderDetail(
    orderUuid,
    Boolean(orderUuid && orderUuid !== 'placeholder'),
  )
  const downloadReceipt = useDownloadCommerceReceipt()
  const confirmReceipt = useConfirmSubOrderReceipt()
  const initializePayment = useInitializeCommercePayment()
  const verifyPayment = useVerifyCommercePayment()
  const postOrderMessage = usePostCommerceOrderMessage()
  const declineServiceQuote = useDeclineServiceQuote()
  const deleteOrder = useDeleteAbandonedCommerceOrder()
  const { data: voucherSummary } = useUserVoucher()
  const [applyQuoteVoucher, setApplyQuoteVoucher] = useState(false)
  const [applyQuoteOrderVoucher, setApplyQuoteOrderVoucher] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)

  const [subOrderToConfirm, setSubOrderToConfirm] = useState<TenantSubOrderDetailDto | null>(null)
  const [checkedItemUuids, setCheckedItemUuids] = useState<Set<string>>(new Set())
  const [flaggedReasons, setFlaggedReasons] = useState<Record<string, string>>({})
  const [flaggedNotes, setFlaggedNotes] = useState<Record<string, string>>({})
  const [rating, setRating] = useState<number>(5)
  const [feedback, setFeedback] = useState<string>('')
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({})
  const [expandedChatSubOrders, setExpandedChatSubOrders] = useState<Record<string, boolean>>({})
  const [sendingSubOrderUuid, setSendingSubOrderUuid] = useState<string | null>(null)
  const [isDecliningQuote, setIsDecliningQuote] = useState(false)
  const [isDeclineModalOpen, setIsDeclineModalOpen] = useState(false)
  const [declineReasonPreset, setDeclineReasonPreset] = useState<string>('Price is too high')
  const [declineReasonNote, setDeclineReasonNote] = useState<string>('')
  const [hoveredRating, setHoveredRating] = useState<number | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isPaying, setIsPaying] = useState(false)
  const hasCoolingCountdown = Boolean(
    order?.subOrders?.some(
      (s) =>
        ['DELIVERED', 'SERVICE_COMPLETED'].includes(s.customerStatus) &&
        Boolean(s.coolingPeriodEndsAt),
    ),
  )
  const nowMs = useEscrowNow(hasCoolingCountdown)

  if (isLoading) {
    return (
      <div className="order-tracking">
        <header className="order-tracking__header">
          <button
            type="button"
            className="order-tracking__back-btn"
            onClick={handleBack}
            aria-label="Back"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="order-tracking__title-skel animate-pulse" />
        </header>
        <div className="order-tracking__content">
          <div className="order-tracking__card-skel animate-pulse" />
          <div className="order-tracking__card-skel animate-pulse" />
        </div>
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="order-tracking">
        <header className="order-tracking__header">
          <button
            type="button"
            className="order-tracking__back-btn"
            onClick={handleBack}
            aria-label="Back to orders"
          >
            <ArrowLeft size={16} />
          </button>
        </header>
        <div className="orders-hub__empty">
          <AlertTriangle size={40} color="#D97706" />
          <h2 className="orders-hub__empty-title">Order Not Found</h2>
          <p className="orders-hub__empty-desc">
            We could not locate this order or it belongs to a different session.
          </p>
          <button
            type="button"
            className="orders-hub__explore-btn"
            onClick={handleBack}
          >
            <span>Back to My Orders</span>
          </button>
        </div>
      </div>
    )
  }

  const canDeleteOrder =
    !['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED', 'REVERSED'].includes(order.paymentStatus) &&
    !['CONFIRMED', 'PROCESSING', 'COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(order.status) &&
    !(order.subOrders || []).some((s) =>
      [
        'PROCESSING',
        'DISPATCHED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'SERVICE_SCHEDULED',
        'TECHNICIAN_EN_ROUTE',
        'SERVICE_COMPLETED',
        'RECEIVED_CONFIRMED',
        'DISPUTED',
      ].includes(s.customerStatus),
    )

  const handleConfirmDeleteOrder = async () => {
    try {
      const res = await deleteOrder.mutateAsync(order.uuid)
      const restoredNaira = Math.floor(Number(res.voucherRestoredKobo || 0) / 100)
      toast.success(
        restoredNaira > 0
          ? `Order ${order.orderNumber} deleted and ₦${restoredNaira.toLocaleString('en-NG')} voucher restored.`
          : `Order ${order.orderNumber} deleted.`,
      )
      setIsDeleteModalOpen(false)
      handleBack()
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete this order.')
    }
  }

  const handleDownloadReceipt = async () => {
    try {
      setIsDownloading(true)
      await downloadReceipt.mutateAsync({
        orderUuid: order.uuid,
        filename: `${order.orderNumber}-receipt.pdf`,
      })
    } catch (err: any) {
      toast.error(err?.message || 'Could not download receipt.')
    } finally {
      setIsDownloading(false)
    }
  }

  const openConfirmChecklist = (subOrder: TenantSubOrderDetailDto) => {
    const pendingUuids = (subOrder.items || [])
      .filter((it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING')
      .map((it) => it.uuid)
    setCheckedItemUuids(new Set(pendingUuids))
    setFlaggedReasons({})
    setFlaggedNotes({})
    setRating(5)
    setFeedback('')
    setHoveredRating(null)
    setSubOrderToConfirm(subOrder)
  }

  const executeConfirmReceipt = async () => {
    if (!subOrderToConfirm) return
    const pendingItems = (subOrderToConfirm.items || []).filter(
      (it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING',
    )
    const confirmedItemUuids = pendingItems
      .filter((it) => checkedItemUuids.has(it.uuid))
      .map((it) => it.uuid)
    const flaggedItems = pendingItems
      .filter((it) => !checkedItemUuids.has(it.uuid))
      .map((it) => ({
        itemUuid: it.uuid,
        reason: flaggedReasons[it.uuid] || 'Missing or damaged item',
        notes: flaggedNotes[it.uuid]?.trim() || undefined,
      }))

    try {
      const res = await confirmReceipt.mutateAsync({
        subOrderUuid: subOrderToConfirm.uuid,
        rating,
        feedback: feedback.trim() || undefined,
        confirmedItemUuids,
        flaggedItems,
      })
      if (flaggedItems.length > 0) {
        toast.info(
          res?.message ||
            `${confirmedItemUuids.length} item(s) confirmed. ${flaggedItems.length} flagged item(s) remain safely held in Upward Escrow for review.`,
        )
      } else {
        toast.success('Delivery confirmed! Thank you for rating.')
      }
      setSubOrderToConfirm(null)
      setRating(5)
      setFeedback('')
      setHoveredRating(null)
    } catch (err: any) {
      toast.error(err?.message || 'Could not confirm delivery.')
    }
  }

  const handleSendMilestoneReply = async (subOrderUuid: string) => {
    const text = (messageDrafts[subOrderUuid] || '').trim()
    if (!text || !order) return
    // Clear input immediately for 0ms optimistic chat UX
    setMessageDrafts((prev) => ({ ...prev, [subOrderUuid]: '' }))
    try {
      setSendingSubOrderUuid(subOrderUuid)
      await postOrderMessage.mutateAsync({
        orderUuid: order.uuid,
        subOrderUuid,
        message: text,
      })
    } catch (err: any) {
      // Restore draft if sending failed
      setMessageDrafts((prev) => ({ ...prev, [subOrderUuid]: text }))
      toast.error(err?.message || 'Could not send message.')
    } finally {
      setSendingSubOrderUuid(null)
    }
  }

  const handleDeclineQuote = async () => {
    if (!order) return
    const combinedReason = [declineReasonPreset, declineReasonNote.trim()]
      .filter(Boolean)
      .join(' — ')
    try {
      setIsDecliningQuote(true)
      await declineServiceQuote.mutateAsync({
        orderUuid: order.uuid,
        reason: combinedReason || undefined,
      })
      setIsDeclineModalOpen(false)
      setDeclineReasonNote('')
      toast.info('Quote declined. No payment was charged.')
    } catch (err: any) {
      toast.error(err?.message || 'Could not decline quote.')
    } finally {
      setIsDecliningQuote(false)
    }
  }

  const handlePayNow = async (useVoucher = false, useOrderVoucher = false) => {
    if (!order) return
    try {
      setIsPaying(true)
      const paymentInit = await initializePayment.mutateAsync({
        orderUuid: order.uuid,
        applyVoucher: useVoucher ? true : undefined,
        applyOrderVoucher: useOrderVoucher ? true : undefined,
      })

      if (paymentInit.paidWithVoucher) {
        toast.success('Order confirmed and paid in full with your Upward voucher!')
        return
      }

      if (paymentInit.accessCode) {
        const payableNgn = Number(paymentInit.amountKobo || order.totalAmountKobo) / 100
        const paidRef = await openPaystackInline(paymentInit.accessCode, payableNgn)
        try {
          await verifyPayment.mutateAsync({
            orderUuid: order.uuid,
            reference: paidRef || paymentInit.reference,
          })
        } catch (verifyErr) {
          console.warn('Payment direct verification note:', verifyErr)
        }
        toast.success('Payment confirmed! Fulfilment has commenced.')
      } else if (paymentInit.authorizationUrl) {
        window.location.href = paymentInit.authorizationUrl
      }
    } catch (err: any) {
      if (err?.message === 'Payment cancelled') {
        toast.info('Payment cancelled. You can complete payment at any time.')
      } else {
        toast.error(err?.message || 'Could not launch payment gateway.')
      }
    } finally {
      setIsPaying(false)
    }
  }

  return (
    <div className="order-tracking">
      {/* Header */}
      <header className="order-tracking__header">
        <button
          type="button"
          className="order-tracking__back-btn"
          onClick={handleBack}
          aria-label="Back to orders"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="order-tracking__header-meta">
          <div className="order-tracking__order-id">{order.orderNumber}</div>
          <div className="order-tracking__order-date">
            Placed on {formatDateTime(order.createdAt)} · {formatKoboToNgn(order.totalAmountKobo)}
          </div>
        </div>
        {order.status === 'CANCELLED' ? (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '6px',
              background: 'rgba(107, 114, 128, 0.12)',
              color: '#4b5563',
              border: '1px solid rgba(107, 114, 128, 0.25)',
            }}
          >
            Cancelled
          </span>
        ) : ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) ? (
          <button
            type="button"
            className="order-tracking__receipt-cta"
            onClick={handleDownloadReceipt}
            disabled={isDownloading}
            title="Download official PDF receipt"
          >
            {isDownloading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            <span>Receipt</span>
          </button>
        ) : (
          <span className="order-tracking__header-badge-unpaid">
            Payment Pending
          </span>
        )}
      </header>

      {/* Cancelled Order Banner */}
      {order.status === 'CANCELLED' ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            padding: '16px',
            borderRadius: '12px',
            background: 'rgba(220, 38, 38, 0.06)',
            border: '1px solid rgba(220, 38, 38, 0.2)',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(220, 38, 38, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#dc2626',
              flexShrink: 0,
            }}
          >
            <AlertCircle size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <strong style={{ fontSize: '14px', color: '#1a1714', fontWeight: 700 }}>
                Order Cancelled
              </strong>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: 'rgba(220, 38, 38, 0.1)',
                  color: '#dc2626',
                }}
              >
                Closed
              </span>
            </div>
            <p style={{ fontSize: '13px', color: '#4a4238', margin: 0, lineHeight: 1.5 }}>
              This order has been cancelled by Upward Operations.
              {['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus)
                ? ' The refunded amount has been credited back to your Upward Shopping Wallet.'
                : ' No payment was captured for this order.'}
            </p>
          </div>
        </div>
      ) : order.subOrders.some((s) => s.customerStatus === 'QUOTE_DECLINED') ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            padding: '16px',
            borderRadius: '12px',
            background: 'rgba(217, 119, 87, 0.08)',
            border: '1px solid rgba(217, 119, 87, 0.28)',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'rgba(217, 119, 87, 0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--clay, #C2501F)',
              flexShrink: 0,
            }}
          >
            <AlertCircle size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <strong style={{ fontSize: '14px', color: '#1a1714', fontWeight: 700 }}>
                Quote Declined
              </strong>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: 'rgba(217, 119, 87, 0.14)',
                  color: 'var(--clay, #C2501F)',
                }}
              >
                No Charge
              </span>
            </div>
            <p style={{ fontSize: '13px', color: '#4a4238', margin: 0, lineHeight: 1.5 }}>
              You declined this quote and no payment was taken. Our team has been notified—if you&apos;d like to adjust the scope or discuss a revised price, send a message below.
            </p>
          </div>
        </div>
      ) : !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) &&
        Number(order.totalAmountKobo) > 0 &&
        !order.subOrders.some((s) => s.customerStatus === 'QUOTE_PROVIDED' || s.customerStatus === 'QUOTE_DECLINED') && (
        <div className="order-tracking__unpaid-banner">
          <div className="order-tracking__unpaid-icon">
            <AlertTriangle size={20} color="#D97706" />
          </div>
          <div className="order-tracking__unpaid-content">
            <div className="order-tracking__unpaid-head">
              <strong className="order-tracking__unpaid-title">
                Payment Pending · {formatKoboToNgn(order.totalAmountKobo)}
              </strong>
              <span className="order-tracking__unpaid-badge">Action Required</span>
            </div>
            <p className="order-tracking__unpaid-desc">
              Your order has been placed, but payment is not complete. Pay now with Paystack so the merchant can begin preparation and dispatch.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                className="order-tracking__unpaid-pay-btn"
                onClick={() => handlePayNow(false)}
                disabled={isPaying || deleteOrder.isPending}
              >
                {isPaying ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Connecting to Paystack...</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={15} />
                    <span>Pay {formatKoboToNgn(order.totalAmountKobo)} Now</span>
                  </>
                )}
              </button>

              {canDeleteOrder && (
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  disabled={isPaying || deleteOrder.isPending}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid rgba(220, 38, 38, 0.28)',
                    background: 'rgba(220, 38, 38, 0.06)',
                    color: '#dc2626',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete Order</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Destination Card */}
      {(() => {
        const kitovuSubOrders = (order.subOrders || []).filter((s) => {
          const slug = (s.vendor?.slug || s.vendorSlug || '').toLowerCase()
          const name = (s.vendor?.name || s.vendorName || '').toLowerCase()
          return slug === 'kitovu' || name.includes('kitovu')
        })

        const scheduledIso = kitovuSubOrders
          .flatMap((s) => s.items || [])
          .map(
            (it) =>
              (it.snapshotData as any)?.priceLock?.cycleDeliveryAt ||
              ((it.snapshotData as any)?.priceLock?.cycleKey
                ? `${(it.snapshotData as any).priceLock.cycleKey}T09:00:00+01:00`
                : null),
          )
          .find(Boolean) as string | undefined

        const isAlreadyDelivered =
          kitovuSubOrders.length > 0 &&
          kitovuSubOrders.every((s) =>
            ['DELIVERED', 'SERVICE_COMPLETED', 'RECEIVED_CONFIRMED'].includes(s.customerStatus),
          )

        const expectedDeliveryLabel =
          scheduledIso && order.status !== 'CANCELLED'
            ? new Date(scheduledIso).toLocaleDateString('en-NG', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                timeZone: 'Africa/Lagos',
              })
            : null

        return (
          <div className="order-tracking__destination-card">
            <div className="order-tracking__destination-icon">
              <MapPin size={18} color="var(--clay)" />
            </div>
            <div className="order-tracking__destination-info">
              <div className="order-tracking__destination-title">Fulfillment Destination</div>
              <div className="order-tracking__destination-address">{order.deliveryAddress}</div>
              <div className="order-tracking__destination-contact">
                Recipient: {order.recipientName} ({order.recipientPhone})
              </div>
              {expectedDeliveryLabel && (
                <div
                  style={{
                    marginTop: 7,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: isAlreadyDelivered ? '#047857' : 'var(--clay, #d97757)',
                    background: isAlreadyDelivered
                      ? 'rgba(16, 185, 129, 0.1)'
                      : 'rgba(217, 119, 87, 0.1)',
                    border: isAlreadyDelivered
                      ? '1px solid rgba(16, 185, 129, 0.24)'
                      : '1px solid rgba(217, 119, 87, 0.24)',
                    borderRadius: 999,
                    padding: '3px 9px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Calendar size={11} style={{ flexShrink: 0 }} />
                  <span>
                    {isAlreadyDelivered ? 'Scheduled Drop: ' : 'Expected Delivery: '}
                    {expectedDeliveryLabel}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Sub-Orders Section */}
      <div className="order-tracking__suborders">
        {order.subOrders.map((subOrder, subIdx) => {
          const isService = subOrder.items.some((i) => i.offeringType === 'SERVICE')

          // Consolidated 3-step pipeline for physical goods
          const productSteps = [
            { key: 'CONFIRMED', label: 'Order Confirmed' },
            { key: 'DISPATCHED', label: 'Dispatched & En Route' },
            { key: 'DELIVERED', label: 'Delivered' },
          ]

          const serviceSteps = [
            { key: 'QUOTE_REQUESTED', label: 'Reviewing' },
            { key: 'QUOTE_PROVIDED', label: 'Approve & Pay' },
            { key: 'SERVICE_SCHEDULED', label: 'Team Assigned' },
            { key: 'TECHNICIAN_EN_ROUTE', label: 'En Route' },
            { key: 'SERVICE_COMPLETED', label: 'Completed' },
          ]

          const steps = isService ? serviceSteps : productSteps

          // Resolve effective milestone status so a DISPUTED / support inquiry never regresses
          // the progress bar back to Step 1 (Reviewing)
          const effectiveStatus = (() => {
            if (subOrder.customerStatus !== 'DISPUTED') return subOrder.customerStatus
            if (subOrder.tenantConfirmedAt || subOrder.deliveredAt) {
              return isService ? 'SERVICE_COMPLETED' : 'DELIVERED'
            }
            const lastNonDisputeEvent = [...(subOrder.fulfilmentEvents || [])]
              .reverse()
              .find((ev) => ev.status && ev.status !== 'DISPUTED')
            if (lastNonDisputeEvent) return lastNonDisputeEvent.status
            if (['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus)) {
              return isService ? 'SERVICE_SCHEDULED' : 'ORDER_CONFIRMED'
            }
            return subOrder.customerStatus
          })()

          let activeStepIndex = 0
          if (isService) {
            if (['SERVICE_COMPLETED', 'RECEIVED_CONFIRMED'].includes(effectiveStatus)) {
              activeStepIndex = 4
            } else if (effectiveStatus === 'TECHNICIAN_EN_ROUTE') {
              activeStepIndex = 3
            } else if (
              effectiveStatus === 'SERVICE_SCHEDULED' ||
              effectiveStatus === 'PROCESSING' ||
              effectiveStatus === 'ORDER_CONFIRMED'
            ) {
              activeStepIndex = 2
            } else if (effectiveStatus === 'QUOTE_PROVIDED') {
              activeStepIndex = 1
            } else {
              activeStepIndex = 0
            }
          } else {
            if (['DELIVERED', 'RECEIVED_CONFIRMED'].includes(effectiveStatus)) {
              activeStepIndex = 2
            } else if (['DISPATCHED', 'OUT_FOR_DELIVERY'].includes(effectiveStatus)) {
              activeStepIndex = 1
            } else {
              activeStepIndex = 0
            }
          }

          const isDispatchedLive =
            (!isService && ['DISPATCHED', 'OUT_FOR_DELIVERY'].includes(subOrder.customerStatus)) ||
            (isService && subOrder.customerStatus === 'TECHNICIAN_EN_ROUTE')

          return (
            <div key={subOrder.uuid} className="order-tracking__suborder-card">
              {/* Suborder Header */}
              <div className="order-tracking__suborder-head">
                <div>
                  <div className="order-tracking__suborder-num">
                    {isService
                      ? 'Service Request'
                      : order.subOrders.length > 1
                        ? `Package ${subIdx + 1} of ${order.subOrders.length}`
                        : 'Fulfillment Package'}
                  </div>
                  <div className="order-tracking__vendor-tag">
                    <ShieldCheck size={14} color="var(--clay)" />
                    <span>Fulfilled by {subOrder.vendor?.name || subOrder.vendorName || 'Upward Verified Merchant'}</span>
                  </div>
                </div>

                <div className="order-tracking__suborder-actions">
                  {['DELIVERED', 'SERVICE_COMPLETED'].includes(subOrder.customerStatus) && (
                    <button
                      type="button"
                      className="order-tracking__confirm-btn"
                      onClick={() => openConfirmChecklist(subOrder)}
                    >
                      <CheckCircle2 size={13} />
                      <span>Confirm Delivery</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Upward Escrow Protection & 48h Confirmation Status Strip */}
              {['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) && (() => {
                const subItems = subOrder.items || []
                const pendingItems = subItems.filter(
                  (it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING',
                )
                const disputedItems = subItems.filter(
                  (it) => it.confirmationStatus === 'DISPUTED',
                )
                const heldKobo = [...pendingItems, ...disputedItems].reduce(
                  (sum, it) => sum + Number(it.escrowAmountKobo || 0),
                  0,
                )
                const disputedKobo = disputedItems.reduce(
                  (sum, it) => sum + Number(it.escrowAmountKobo || 0),
                  0,
                )
                const isAwaitingConfirm =
                  ['DELIVERED', 'SERVICE_COMPLETED'].includes(subOrder.customerStatus) &&
                  pendingItems.length > 0
                const countdown = isAwaitingConfirm
                  ? formatEscrowCountdown(subOrder.coolingPeriodEndsAt, nowMs)
                  : null

                if (heldKobo <= 0 && disputedItems.length === 0) return null

                return (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      marginBottom: 14,
                    }}
                  >
                    {heldKobo > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: isAwaitingConfirm
                            ? 'rgba(217, 119, 87, 0.08)'
                            : 'rgba(16, 185, 129, 0.08)',
                          border: isAwaitingConfirm
                            ? '1px solid rgba(217, 119, 87, 0.28)'
                            : '1px solid rgba(16, 185, 129, 0.22)',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <ShieldCheck
                            size={16}
                            style={{
                              color: isAwaitingConfirm ? 'var(--clay, #d97757)' : '#059669',
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ fontSize: 12, lineHeight: 1.35, color: 'var(--text, #1a1714)' }}>
                            <strong>
                              ₦{Math.round(heldKobo / 100).toLocaleString('en-NG')} held in Upward Escrow
                            </strong>
                            {isAwaitingConfirm && countdown ? (
                              <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted, #6b6560)', marginTop: 2 }}>
                                Please check &amp; confirm your items.{' '}
                                <strong style={{ color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>
                                  {countdown.label}
                                </strong>{' '}
                                before auto-acceptance.
                              </span>
                            ) : (
                              <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted, #6b6560)' }}>
                                Safely protected in your Upward Escrow until you confirm delivery.
                              </span>
                            )}
                          </div>
                        </div>
                        {isAwaitingConfirm && (
                          <button
                            type="button"
                            onClick={() => openConfirmChecklist(subOrder)}
                            style={{
                              border: 'none',
                              borderRadius: 9,
                              padding: '7px 12px',
                              background: 'var(--clay, #d97757)',
                              color: '#ffffff',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Review &amp; Confirm Items
                          </button>
                        )}
                      </div>
                    )}

                    {disputedItems.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: 'rgba(245, 158, 11, 0.09)',
                          border: '1px solid rgba(245, 158, 11, 0.28)',
                          fontSize: 12,
                          lineHeight: 1.4,
                          color: '#92400e',
                        }}
                      >
                        <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>
                          <strong>
                            {disputedItems.length} item{disputedItems.length > 1 ? 's' : ''} under Upward review
                          </strong>{' '}
                          — ₦{Math.round(disputedKobo / 100).toLocaleString('en-NG')} remains safely
                          held in your Escrow Wallet while our team reviews your report.
                        </span>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Stepper Progression or Cancelled State */}
              {order.status === 'CANCELLED' || subOrder.customerStatus === 'CANCELLED' ? (
                <div
                  style={{
                    padding: '12px 14px',
                    background: 'rgba(107, 114, 128, 0.08)',
                    border: '1px solid rgba(107, 114, 128, 0.2)',
                    borderRadius: 8,
                    fontSize: '12.5px',
                    color: '#4b5563',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <AlertCircle size={15} color="#6b7280" />
                  <span>This fulfillment package has been cancelled.</span>
                </div>
              ) : (
                <div className="order-tracking__stepper">
                  <div className="order-tracking__stepper-track">
                    <div
                      className="order-tracking__stepper-fill"
                      style={{
                        width: ['DELIVERED', 'RECEIVED_CONFIRMED', 'SERVICE_COMPLETED'].includes(subOrder.customerStatus)
                          ? '100%'
                          : `${(activeStepIndex / (steps.length - 1)) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="order-tracking__stepper-nodes">
                    {steps.map((step, idx) => {
                      const isFinalReached = ['DELIVERED', 'RECEIVED_CONFIRMED', 'SERVICE_COMPLETED'].includes(subOrder.customerStatus)
                      const isAllFinalized = ['RECEIVED_CONFIRMED', 'SERVICE_COMPLETED'].includes(subOrder.customerStatus)
                      const isDone = isFinalReached ? idx <= activeStepIndex : idx < activeStepIndex
                      const isCurrent = isFinalReached ? false : idx === activeStepIndex
                      const isBeamingStep = isCurrent && isDispatchedLive

                      return (
                        <div
                          key={step.key}
                          className={`order-tracking__node ${isDone
                            ? 'order-tracking__node--done'
                            : isCurrent
                              ? 'order-tracking__node--current'
                              : ''
                            }`}
                        >
                          <div
                            className={`order-tracking__node-dot ${isBeamingStep ? 'order-tracking__node-dot--beaming' : ''
                              }`}
                          >
                            {isBeamingStep ? (
                              <>
                                <span className="order-tracking__radar-ring" />
                                <Truck size={13} className="order-tracking__icon-moving" />
                              </>
                            ) : isDone ? (
                              <CheckCircle2 size={12} />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <div className="order-tracking__node-label">
                            <span>
                              {isAllFinalized && idx === steps.length - 1
                                ? (isService ? 'Service Confirmed' : 'Delivered & Confirmed')
                                : step.label}
                            </span>
                            {isBeamingStep && (
                              <span className="order-tracking__live-pill">
                                <span className="order-tracking__live-beacon" />
                                LIVE
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Operational Dispatch Message / Live Advisory */}
              {subOrder.adminOperationalNotes && (
                <div className="order-tracking__alert-banner order-tracking__alert-banner--dispatch" style={{ marginTop: 12 }}>
                  <MessageSquare size={15} color="var(--clay)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div className="order-tracking__alert-text">
                    <strong>Update from Upward:</strong> {subOrder.adminOperationalNotes}
                  </div>
                </div>
              )}

              {/* Quote Ready & Payment Approval Card (Service Quote Milestone 3) */}
              {isService &&
                subOrder.customerStatus === 'QUOTE_PROVIDED' &&
                !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) &&
                order.status !== 'CANCELLED' &&
                (() => {
                  const availableVoucherKobo = Number(
                    voucherSummary?.wallet?.availableBalanceKobo || 0,
                  )
                  const availableOrderVoucherCount =
                    voucherSummary?.orderVouchers?.availableCount ?? 0
                  const orderVoucherTicketKobo = Number(
                    voucherSummary?.orderVouchers?.ticketAmountKobo || 500_000,
                  )
                  const orderVoucherMinOrderKobo = Number(
                    voucherSummary?.orderVouchers?.minOrderKobo || 1_000_000,
                  )
                  const existingDiscountKobo = Number(order.discountKobo || 0)
                  const isQuoteVoucherEligible = subOrder.items.some(
                    (it) => Boolean(it.voucherEligible),
                  )
                  const quotedTotalKobo = Number(order.totalAmountKobo || 0)

                  const canToggleQuoteOrderVoucher =
                    isQuoteVoucherEligible &&
                    availableOrderVoucherCount > 0 &&
                    quotedTotalKobo >= orderVoucherMinOrderKobo &&
                    existingDiscountKobo === 0
                  const previewOrderVoucherKobo =
                    canToggleQuoteOrderVoucher && applyQuoteOrderVoucher
                      ? Math.min(orderVoucherTicketKobo, quotedTotalKobo)
                      : 0

                  const remainingForWalletKobo = Math.max(
                    0,
                    quotedTotalKobo - previewOrderVoucherKobo,
                  )
                  const canToggleQuoteVoucher =
                    isQuoteVoucherEligible &&
                    availableVoucherKobo > 0 &&
                    remainingForWalletKobo > 0 &&
                    existingDiscountKobo === 0
                  const previewWalletVoucherKobo =
                    canToggleQuoteVoucher && applyQuoteVoucher
                      ? Math.min(availableVoucherKobo, remainingForWalletKobo)
                      : 0

                  const previewDiscountKobo =
                    previewOrderVoucherKobo + previewWalletVoucherKobo
                  const netPayableKobo = Math.max(0, quotedTotalKobo - previewDiscountKobo)

                  return (
                    <div className="order-tracking__quote-card">
                      <div className="order-tracking__quote-header">
                        <span className="order-tracking__quote-badge">
                          <ShieldCheck size={12} />
                          <span>Your Price is Ready</span>
                        </span>
                        <span className="order-tracking__quote-subtitle">All-inclusive</span>
                      </div>

                      <div className="order-tracking__quote-amount-row">
                        <span className="order-tracking__quote-amount">
                          {formatKoboToNgn(String(netPayableKobo))}
                        </span>
                        {previewDiscountKobo > 0 && (
                          <span
                            style={{
                              fontSize: '14px',
                              textDecoration: 'line-through',
                              color: 'var(--text-muted)',
                              marginLeft: '8px',
                            }}
                          >
                            {formatKoboToNgn(order.totalAmountKobo)}
                          </span>
                        )}
                      </div>

                      {subOrder.quoteNotes && (
                        <p className="order-tracking__quote-note">
                          {subOrder.quoteNotes}
                        </p>
                      )}

                      {canToggleQuoteOrderVoucher && (
                        <button
                          type="button"
                          className={`voucher-apply-card ${
                            applyQuoteOrderVoucher ? 'voucher-apply-card--active' : ''
                          }`}
                          style={{ marginBottom: '10px' }}
                          onClick={() => setApplyQuoteOrderVoucher((prev) => !prev)}
                          disabled={isPaying || isDecliningQuote}
                          role="switch"
                          aria-checked={applyQuoteOrderVoucher}
                        >
                          <div className="voucher-apply-card__left">
                            <span className="voucher-apply-card__icon" aria-hidden="true">
                              <Ticket size={15} />
                            </span>
                            <div className="voucher-apply-card__copy">
                              <span className="voucher-apply-card__title">
                                Apply {formatKoboToNgn(String(orderVoucherTicketKobo))} Order Voucher ({availableOrderVoucherCount} left)
                              </span>
                              <span
                                className={`voucher-apply-card__sub ${
                                  applyQuoteOrderVoucher ? 'voucher-apply-card__sub--saving' : ''
                                }`}
                              >
                                {applyQuoteOrderVoucher
                                  ? `Saving ${formatKoboToNgn(String(previewOrderVoucherKobo))} on this quote`
                                  : `1 voucher per eligible order (${formatKoboToNgn(String(orderVoucherMinOrderKobo))}+)`}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`voucher-apply-card__switch ${
                              applyQuoteOrderVoucher ? 'voucher-apply-card__switch--on' : ''
                            }`}
                            aria-hidden="true"
                          >
                            <span className="voucher-apply-card__knob" />
                          </span>
                        </button>
                      )}

                      {canToggleQuoteVoucher && (
                        <button
                          type="button"
                          className={`voucher-apply-card ${
                            applyQuoteVoucher ? 'voucher-apply-card--active' : ''
                          }`}
                          style={{ marginBottom: '12px' }}
                          onClick={() => setApplyQuoteVoucher((prev) => !prev)}
                          disabled={isPaying || isDecliningQuote}
                          role="switch"
                          aria-checked={applyQuoteVoucher}
                        >
                          <div className="voucher-apply-card__left">
                            <span className="voucher-apply-card__icon" aria-hidden="true">
                              <Ticket size={15} />
                            </span>
                            <div className="voucher-apply-card__copy">
                              <span className="voucher-apply-card__title">
                                Apply Voucher Wallet Balance
                              </span>
                              <span
                                className={`voucher-apply-card__sub ${
                                  applyQuoteVoucher ? 'voucher-apply-card__sub--saving' : ''
                                }`}
                              >
                                {applyQuoteVoucher
                                  ? `Saving ${formatKoboToNgn(String(previewWalletVoucherKobo))} on this quote`
                                  : `${formatKoboToNgn(String(availableVoucherKobo))} available`}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`voucher-apply-card__switch ${
                              applyQuoteVoucher ? 'voucher-apply-card__switch--on' : ''
                            }`}
                            aria-hidden="true"
                          >
                            <span className="voucher-apply-card__knob" />
                          </span>
                        </button>
                      )}

                      <div className="order-tracking__quote-actions">
                        <button
                          type="button"
                          className="order-tracking__quote-pay-btn"
                          onClick={() =>
                            handlePayNow(
                              canToggleQuoteVoucher && applyQuoteVoucher,
                              canToggleQuoteOrderVoucher && applyQuoteOrderVoucher,
                            )
                          }
                          disabled={isPaying || isDecliningQuote}
                        >
                          {isPaying ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : netPayableKobo === 0 && previewDiscountKobo > 0 ? (
                            <Ticket size={15} />
                          ) : (
                            <CreditCard size={15} />
                          )}
                          <span>
                            {isPaying
                              ? netPayableKobo === 0
                                ? 'Confirming…'
                                : 'Opening Paystack…'
                              : netPayableKobo === 0 && previewDiscountKobo > 0
                                ? 'Confirm with Voucher (₦0)'
                                : `Pay ${formatKoboToNgn(String(netPayableKobo))}`}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="order-tracking__quote-decline-btn"
                          onClick={() => setIsDeclineModalOpen(true)}
                          disabled={isPaying || isDecliningQuote}
                        >
                          {isDecliningQuote ? 'Declining…' : 'Decline Price'}
                        </button>
                      </div>
                    </div>
                  )
                })()}

              {/* Redesigned Service Appointment & Assigned Crew Card */}
              {isService &&
                (subOrder.serviceScheduledAt || subOrder.technicianName || subOrder.technicianPhone) && (
                  <div className="order-tracking__service-card">
                    {subOrder.serviceScheduledAt && (
                      <div className="order-tracking__service-row">
                        <div className="order-tracking__service-icon">
                          <Calendar size={17} />
                        </div>
                        <div className="order-tracking__service-meta">
                          <div className="order-tracking__service-label">Scheduled Appointment</div>
                          <div className="order-tracking__service-val">
                            {formatDateTime(subOrder.serviceScheduledAt)}
                          </div>
                          {subOrder.serviceWindowNotes && (
                            <div className="order-tracking__service-sub">
                              {subOrder.serviceWindowNotes}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {subOrder.serviceScheduledAt &&
                      (subOrder.technicianName || subOrder.technicianPhone) && (
                        <div className="order-tracking__service-divider" />
                      )}

                    {(subOrder.technicianName || subOrder.technicianPhone) && (
                      <div className="order-tracking__service-row order-tracking__service-row--crew">
                        <div className="order-tracking__service-icon">
                          <User size={17} />
                        </div>
                        <div className="order-tracking__service-meta">
                          <div className="order-tracking__service-label">Assigned Crew</div>
                          <div className="order-tracking__service-val">
                            <span>{subOrder.technicianName || 'Assigned Crew'}</span>
                            <span className="order-tracking__service-verified">
                              <ShieldCheck size={11} />
                              <span>Verified</span>
                            </span>
                          </div>
                          {subOrder.technicianPhone && (
                            <div className="order-tracking__service-sub">
                              {subOrder.technicianPhone}
                            </div>
                          )}
                        </div>
                        {subOrder.technicianPhone && (
                          <a
                            href={`tel:${subOrder.technicianPhone.replace(/\s+/g, '')}`}
                            className="order-tracking__service-call-btn"
                            aria-label={`Call assigned crew at ${subOrder.technicianPhone}`}
                          >
                            <Phone size={13} />
                            <span>Call</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {/* Interactive Scope & Clarification Conversation Thread (Service Orders) */}
              {isService &&
                (() => {
                  const msgs = subOrder.messages || []
                  const isQuotePhase =
                    ['QUOTE_REQUESTED', 'QUOTE_PROVIDED', 'QUOTE_DECLINED'].includes(subOrder.customerStatus) &&
                    !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus) &&
                    order.status !== 'CANCELLED'

                  if (!isQuotePhase && msgs.length === 0) return null

                  if (isQuotePhase) {
                    return (
                      <div className="order-tracking__chat-card">
                        <div className="order-tracking__chat-header">
                          <MessageSquare size={14} color="var(--clay, #d97757)" />
                          <span>Service Discussion</span>
                        </div>

                        <div className="order-tracking__chat-list">
                          {msgs.length === 0 ? (
                            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted, #8a8a8a)' }}>
                              Our team is reviewing your request. Any follow-up questions will appear here.
                            </p>
                          ) : (
                            msgs.map((msg) => {
                              const isMine = msg.senderType === 'TENANT'
                              return (
                                <div
                                  key={msg.uuid}
                                  className={`order-tracking__chat-bubble ${
                                    isMine
                                      ? 'order-tracking__chat-bubble--mine'
                                      : 'order-tracking__chat-bubble--admin'
                                  }`}
                                >
                                  <div className="order-tracking__chat-sender">
                                    {isMine ? 'You' : 'Upward Team'}
                                  </div>
                                  <div style={{ whiteSpace: 'pre-wrap' }}>{msg.message}</div>
                                </div>
                              )
                            })
                          )}
                        </div>

                        <div className="order-tracking__chat-composer">
                          <input
                            type="text"
                            className="order-tracking__chat-input"
                            value={messageDrafts[subOrder.uuid] || ''}
                            onChange={(e) =>
                              setMessageDrafts((prev) => ({
                                ...prev,
                                [subOrder.uuid]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                handleSendMilestoneReply(subOrder.uuid)
                              }
                            }}
                            placeholder="Reply or add extra details…"
                          />
                          <button
                            type="button"
                            className="order-tracking__chat-send-btn"
                            onClick={() => handleSendMilestoneReply(subOrder.uuid)}
                            disabled={
                              sendingSubOrderUuid === subOrder.uuid ||
                              !(messageDrafts[subOrder.uuid] || '').trim()
                            }
                          >
                            {sendingSubOrderUuid === subOrder.uuid ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Send size={14} />
                            )}
                            <span>Send</span>
                          </button>
                        </div>
                      </div>
                    )
                  }

                  const isExpanded = Boolean(expandedChatSubOrders[subOrder.uuid])
                  return (
                    <div className="order-tracking__chat-accordion">
                      <button
                        type="button"
                        className="order-tracking__chat-toggle"
                        onClick={() =>
                          setExpandedChatSubOrders((prev) => ({
                            ...prev,
                            [subOrder.uuid]: !prev[subOrder.uuid],
                          }))
                        }
                        aria-expanded={isExpanded}
                      >
                        <span className="order-tracking__chat-toggle-left">
                          <MessageSquare size={14} color="var(--clay, #d97757)" style={{ flexShrink: 0 }} />
                          <span className="order-tracking__chat-toggle-title">Service Discussion</span>
                          <span className="order-tracking__chat-toggle-count">
                            {msgs.length} {msgs.length === 1 ? 'message' : 'messages'}
                          </span>
                        </span>
                        <span className="order-tracking__chat-toggle-right">
                          <span>{isExpanded ? 'Hide' : 'View'}</span>
                          <ChevronDown
                            size={14}
                            className={`order-tracking__chat-chevron ${
                              isExpanded ? 'order-tracking__chat-chevron--open' : ''
                            }`}
                          />
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="order-tracking__chat-body">
                          <div className="order-tracking__chat-list">
                            {msgs.map((msg) => {
                              const isMine = msg.senderType === 'TENANT'
                              return (
                                <div
                                  key={msg.uuid}
                                  className={`order-tracking__chat-bubble ${
                                    isMine
                                      ? 'order-tracking__chat-bubble--mine'
                                      : 'order-tracking__chat-bubble--admin'
                                  }`}
                                >
                                  <div className="order-tracking__chat-sender">
                                    {isMine ? 'You' : 'Upward Team'}
                                  </div>
                                  <div style={{ whiteSpace: 'pre-wrap' }}>{msg.message}</div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })()}

              {/* Submitted Service Review Summary */}
              {isService && subOrder.serviceRating && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'rgba(34, 197, 94, 0.06)',
                    border: '1px solid rgba(34, 197, 94, 0.2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#15803d' }}>
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    <span>Your Service Rating: {subOrder.serviceRating}/5</span>
                  </div>
                  {subOrder.serviceReviewComment && (
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #4a4642)', lineHeight: 1.45 }}>
                      “{subOrder.serviceReviewComment}”
                    </p>
                  )}
                </div>
              )}

              {/* Carrier or Rider Info Box (Physical goods delivery) */}
              {!isService &&
                (subOrder.carrierName || subOrder.technicianName || subOrder.technicianPhone) && (
                  <div className="order-tracking__dispatch-box">
                    {/* Delivery Rider */}
                    {(subOrder.technicianName || subOrder.technicianPhone) && (
                      <div className="order-tracking__dispatch-item order-tracking__dispatch-item--rider">
                        <Truck size={16} color="var(--clay)" />
                        <div className="order-tracking__dispatch-details">
                          <div className="order-tracking__dispatch-label">Delivery Rider</div>
                          <div className="order-tracking__dispatch-val">
                            {subOrder.technicianName || 'Assigned Rider'}
                            {subOrder.technicianPhone && (
                              <span className="order-tracking__dispatch-phone"> · {subOrder.technicianPhone}</span>
                            )}
                          </div>
                        </div>
                        {subOrder.technicianPhone && (
                          <a
                            href={`tel:${subOrder.technicianPhone.replace(/\s+/g, '')}`}
                            className="order-tracking__call-btn"
                            aria-label={`Call delivery rider at ${subOrder.technicianPhone}`}
                          >
                            <Phone size={13} />
                            <span>Call Rider</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* 3rd Party Carrier details if provided */}
                    {subOrder.carrierName && (
                      <div className="order-tracking__dispatch-item">
                        <Truck size={16} color="var(--clay)" />
                        <div>
                          <div className="order-tracking__dispatch-label">Carrier & Tracking</div>
                          <div className="order-tracking__dispatch-val">
                            {subOrder.carrierName}
                            {subOrder.trackingNumber && ` · #${subOrder.trackingNumber}`}
                          </div>
                          {subOrder.trackingUrl && (
                            <a
                              href={subOrder.trackingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="order-tracking__carrier-link"
                            >
                              <span>Carrier Tracking Portal</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* Items in this suborder */}
              <div className="order-tracking__items-section">
                <div className="order-tracking__items-heading">
                  {isService ? 'Service Details' : 'Items in Package'}
                </div>
                <div className="order-tracking__items-list">
                  {subOrder.items.map((item) => {
                    const itemTitle = item.title || (item.snapshotData as any)?.title || 'Package Item'
                    const itemImage =
                      item.thumbnailUrl ||
                      (item.snapshotData as any)?.thumbnailUrl ||
                      (item.snapshotData as any)?.imageUrl ||
                      null

                    return (
                      <div key={item.uuid} className="order-tracking__item-row">
                        <div className="order-tracking__item-thumb">
                          {itemImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={itemImage}
                              alt={itemTitle}
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none'
                              }}
                            />
                          ) : isService ? (
                            <Wrench size={18} color="var(--clay)" />
                          ) : (
                            <Package size={18} color="var(--clay)" />
                          )}
                        </div>
                        <div className="order-tracking__item-info">
                          <div className="order-tracking__item-title">{itemTitle}</div>
                          <div className="order-tracking__item-qty">
                            {isService && Number(item.totalPriceKobo || 0) <= 0
                              ? 'Price Requested'
                              : `Qty: ${item.quantity} · ${formatKoboToNgn(item.unitPriceKobo)} each`}
                          </div>
                          {order.paymentStatus !== 'UNPAID' && item.confirmationStatus && (
                            <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                              {item.confirmationStatus === 'CONFIRMED' && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    color: '#047857',
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                  }}
                                >
                                  Confirmed
                                </span>
                              )}
                              {item.confirmationStatus === 'DISPUTED' && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    color: '#b45309',
                                    background: 'rgba(245, 158, 11, 0.14)',
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                  }}
                                >
                                  Under Review — Held in Escrow
                                </span>
                              )}
                              {item.confirmationStatus === 'REFUNDED' && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    color: '#6d28d9',
                                    background: 'rgba(124, 58, 237, 0.12)',
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                  }}
                                >
                                  Refunded to Shopping Wallet
                                </span>
                              )}
                            </div>
                          )}
                          {item.confirmationStatus === 'DISPUTED' && item.issueReason && (
                            <div style={{ marginTop: 3, fontSize: 11, color: '#92400e', lineHeight: 1.35 }}>
                              Reported: <strong>{item.issueReason}</strong>
                              {item.issueNotes ? ` — ${item.issueNotes}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="order-tracking__item-price">
                          {isService && Number(item.totalPriceKobo || 0) <= 0 ? (
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: 'var(--clay, #d97757)',
                                background: 'rgba(var(--clay-rgb, 217, 119, 87), 0.1)',
                                padding: '3px 8px',
                                borderRadius: 6,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              Pending Price
                            </span>
                          ) : (
                            formatKoboToNgn(item.totalPriceKobo)
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Chronological Timeline History */}
              <div className="order-tracking__timeline-section">
                <div className="order-tracking__timeline-heading">
                  <Clock size={15} />
                  <span>Timeline Milestones</span>
                </div>
                <div className="order-tracking__timeline-list">
                  {subOrder.fulfilmentEvents.map((ev, i) => (
                    <div key={ev.uuid} className="order-tracking__timeline-item">
                      <div className="order-tracking__timeline-beacon" />
                      <div className="order-tracking__timeline-body">
                        <div className="order-tracking__timeline-title-row">
                          <span className="order-tracking__timeline-title">{ev.title}</span>
                          <span className="order-tracking__timeline-time">
                            {formatDateTime(ev.createdAt)}
                          </span>
                        </div>
                        <div className="order-tracking__timeline-desc">{ev.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Unified Order Financial Summary — hidden while service quote is still pending */}
      {!(
        Number(order.totalAmountKobo || 0) <= 0 &&
        order.subOrders.some((s) => s.customerStatus === 'QUOTE_REQUESTED')
      ) ? (
        <div className="order-tracking__summary-card">
          <h3 className="order-tracking__summary-title">Order Financial Summary</h3>
          <div className="order-tracking__summary-rows">
            <div className="order-tracking__summary-row">
              <span>{order.subOrders.some((s) => s.items.some((i) => i.offeringType === 'SERVICE')) ? 'Service Fee' : 'Items Subtotal'}</span>
              <span>{formatKoboToNgn(order.itemsSubtotalKobo)}</span>
            </div>
            {!order.subOrders.every((s) => s.items.every((i) => i.offeringType === 'SERVICE')) && (
              <div className="order-tracking__summary-row">
                <span>Verified Logistics & Delivery</span>
                <span>
                  {BigInt(order.deliveryFeeKobo || 0) > BigInt(0)
                    ? formatKoboToNgn(order.deliveryFeeKobo)
                    : 'Free'}
                </span>
              </div>
            )}
            {BigInt(order.discountKobo || 0) > BigInt(0) && (
              <div className="order-tracking__summary-row order-tracking__summary-row--discount">
                <span>Applied Discount</span>
                <span>-{formatKoboToNgn(order.discountKobo)}</span>
              </div>
            )}
            <div className="order-tracking__summary-row order-tracking__summary-row--total">
              <span>
                {['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(order.paymentStatus)
                  ? 'Total Paid'
                  : 'Total Due'}
              </span>
              <strong>{formatKoboToNgn(order.totalAmountKobo)}</strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="order-tracking__summary-card">
          <h3 className="order-tracking__summary-title">Quote Under Review</h3>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary, #4a4642)' }}>
            No payment is due yet. Once our team reviews your request and finalizes the scope, your tailored quote will appear here for approval.
          </p>
        </div>
      )}

      {/* Confirm Delivery Receipt BottomSheet Modal */}
      <BottomSheetModal
        isOpen={Boolean(subOrderToConfirm)}
        onClose={() => setSubOrderToConfirm(null)}
        title="Confirm Order Received"
        subtitle={
          subOrderToConfirm
            ? `Package: ${subOrderToConfirm.subOrderNumber} · ${subOrderToConfirm.vendor?.name || subOrderToConfirm.vendorName || 'Upward Merchant'}`
            : undefined
        }
        icon={<PackageCheck size={20} color="var(--clay)" />}
        maxWidth="480px"
      >
        {subOrderToConfirm && (
          <div className="order-tracking__confirm-sheet">
            {/* Vendor & Delivery Rating System */}
            <div className="order-tracking__rating-card">
              <div className="order-tracking__rating-header">
                <h4 className="order-tracking__rating-title">Rate Delivery & Experience</h4>
                <p className="order-tracking__rating-subtitle">
                  How satisfied are you with {subOrderToConfirm.vendor?.name || subOrderToConfirm.vendorName || 'the merchant'}&apos;s service?
                </p>
              </div>

              {/* 5-Star Rating Selector */}
              <div
                className="order-tracking__rating-stars"
                role="radiogroup"
                aria-label="Service Rating"
                onMouseLeave={() => setHoveredRating(null)}
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const effectiveRating = hoveredRating !== null ? hoveredRating : rating
                  const isFilled = starVal <= effectiveRating

                  return (
                    <button
                      key={starVal}
                      type="button"
                      className={`order-tracking__star-btn ${isFilled ? 'order-tracking__star-btn--filled' : ''}`}
                      onClick={() => setRating(starVal)}
                      onMouseEnter={() => setHoveredRating(starVal)}
                      aria-label={`${starVal} star${starVal > 1 ? 's' : ''}`}
                    >
                      <Star
                        size={28}
                        strokeWidth={1.5}
                        fill={isFilled ? '#F59E0B' : 'transparent'}
                        color={isFilled ? '#F59E0B' : 'var(--text-muted)'}
                      />
                    </button>
                  )
                })}
              </div>

              {/* Dynamic feedback badge */}
              <div className="order-tracking__rating-label">
                {(() => {
                  const currentScore = hoveredRating !== null ? hoveredRating : rating
                  switch (currentScore) {
                    case 5:
                      return 'Excellent Experience (5/5)'
                    case 4:
                      return 'Very Good (4/5)'
                    case 3:
                      return 'Satisfactory (3/5)'
                    case 2:
                      return 'Could Be Better (2/5)'
                    case 1:
                      return 'Poor Experience (1/5)'
                    default:
                      return 'Tap to Rate'
                  }
                })()}
              </div>

              {/* Optional comments */}
              <div className="order-tracking__rating-input-box">
                <textarea
                  className="order-tracking__rating-textarea"
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Optional: Tell us what you loved or how service can improve..."
                  maxLength={500}
                />
              </div>
            </div>

            <div className="order-tracking__confirm-items-box">
              <div className="order-tracking__confirm-items-title">
                Check off items received in good condition
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted, #6b6560)', marginBottom: 10 }}>
                All items are pre-checked. Uncheck any item with an issue — its funds will stay
                safely held in Upward Escrow for admin review.
              </div>
              <div
                className="order-tracking__confirm-items-list"
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                {subOrderToConfirm.items
                  .filter((it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING')
                  .map((item) => {
                    const isChecked = checkedItemUuids.has(item.uuid)
                    const itemAmountNgn = Math.round(
                      Number(item.escrowAmountKobo || item.totalPriceKobo || 0) / 100,
                    )
                    const selectedReason = flaggedReasons[item.uuid] || 'Missing item'
                    return (
                      <div
                        key={item.uuid}
                        style={{
                          border: isChecked
                            ? '1px solid rgba(16, 185, 129, 0.25)'
                            : '1px solid rgba(245, 158, 11, 0.45)',
                          background: isChecked
                            ? 'rgba(16, 185, 129, 0.04)'
                            : 'rgba(245, 158, 11, 0.06)',
                          borderRadius: 12,
                          padding: '10px 12px',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                setCheckedItemUuids((prev) => {
                                  const next = new Set(prev)
                                  if (next.has(item.uuid)) {
                                    next.delete(item.uuid)
                                    setFlaggedReasons((r) => ({
                                      ...r,
                                      [item.uuid]: r[item.uuid] || 'Missing item',
                                    }))
                                  } else {
                                    next.add(item.uuid)
                                  }
                                  return next
                                })
                              }}
                              style={{ width: 17, height: 17, accentColor: '#059669', flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: 'var(--text, #1a1714)',
                                }}
                              >
                                {item.title || item.snapshotData?.title || 'Order Item'}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted, #6b6560)' }}>
                                Qty: {item.quantity} · ₦{itemAmountNgn.toLocaleString('en-NG')}
                              </div>
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: isChecked ? '#059669' : '#b45309',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isChecked ? 'Received' : 'Hold in Escrow'}
                          </span>
                        </label>

                        {!isChecked && (
                          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {['Missing item', 'Damaged / spoiled', 'Wrong item', 'Quality issue'].map(
                                (reasonOpt) => (
                                  <button
                                    key={reasonOpt}
                                    type="button"
                                    onClick={() =>
                                      setFlaggedReasons((prev) => ({
                                        ...prev,
                                        [item.uuid]: reasonOpt,
                                      }))
                                    }
                                    style={{
                                      border:
                                        selectedReason === reasonOpt
                                          ? '1px solid #d97706'
                                          : '1px solid var(--border, #e5dfd6)',
                                      background:
                                        selectedReason === reasonOpt ? '#fef3c7' : '#ffffff',
                                      color:
                                        selectedReason === reasonOpt ? '#92400e' : 'var(--text, #1a1714)',
                                      borderRadius: 999,
                                      padding: '4px 10px',
                                      fontSize: 11,
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {reasonOpt}
                                  </button>
                                ),
                              )}
                            </div>
                            <input
                              type="text"
                              value={flaggedNotes[item.uuid] || ''}
                              onChange={(e) =>
                                setFlaggedNotes((prev) => ({
                                  ...prev,
                                  [item.uuid]: e.target.value,
                                }))
                              }
                              placeholder="Optional note for Upward review..."
                              maxLength={250}
                              style={{
                                width: '100%',
                                border: '1px solid var(--border, #e5dfd6)',
                                borderRadius: 8,
                                padding: '7px 10px',
                                fontSize: 12,
                                background: '#ffffff',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>

              {/* Live Settlement vs Escrow Hold Summary */}
              {(() => {
                const pending = subOrderToConfirm.items.filter(
                  (it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING',
                )
                const confirmed = pending.filter((it) => checkedItemUuids.has(it.uuid))
                const flagged = pending.filter((it) => !checkedItemUuids.has(it.uuid))
                const confirmedNgn = Math.round(
                  confirmed.reduce(
                    (s, it) => s + Number(it.escrowAmountKobo || it.totalPriceKobo || 0),
                    0,
                  ) / 100,
                )
                const flaggedNgn = Math.round(
                  flagged.reduce(
                    (s, it) => s + Number(it.escrowAmountKobo || it.totalPriceKobo || 0),
                    0,
                  ) / 100,
                )
                return (
                  <div
                    style={{
                      marginTop: 12,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg, #faf8f5)',
                      border: '1px solid var(--border, #ebe6df)',
                      fontSize: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>Confirming {confirmed.length} item(s)</span>
                      <span style={{ color: '#059669' }}>
                        ₦{confirmedNgn.toLocaleString('en-NG')}
                      </span>
                    </div>
                    {flagged.length > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: '#b45309' }}>
                        <span>Holding {flagged.length} item(s) in Escrow for review</span>
                        <span>₦{flaggedNgn.toLocaleString('en-NG')}</span>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            <div className="order-tracking__modal-actions">
              <button
                type="button"
                className="order-tracking__cancel-btn"
                onClick={() => setSubOrderToConfirm(null)}
                disabled={confirmReceipt.isPending}
              >
                Not Yet
              </button>
              <button
                type="button"
                className="order-tracking__submit-btn"
                onClick={executeConfirmReceipt}
                disabled={confirmReceipt.isPending}
              >
                {confirmReceipt.isPending ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Confirm Received</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* Decline Quote Reason Modal */}
      <BottomSheetModal
        isOpen={isDeclineModalOpen}
        onClose={() => !isDecliningQuote && setIsDeclineModalOpen(false)}
        title="Decline Quoted Price"
        subtitle="Let us know why so our team can revise your quote or close the request"
        maxWidth="460px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              'Price is too high',
              'Want to adjust scope',
              "Timing doesn't work",
              'No longer needed',
            ].map((preset) => {
              const active = declineReasonPreset === preset
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDeclineReasonPreset(preset)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: 999,
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1.5px solid var(--clay, #C2501F)' : '1px solid var(--border, #e5e0d8)',
                    background: active ? 'rgba(217, 119, 87, 0.12)' : 'var(--bg, #ffffff)',
                    color: active ? 'var(--clay, #C2501F)' : 'var(--text, #1a1714)',
                  }}
                >
                  {preset}
                </button>
              )
            })}
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-muted, #6b6560)',
                marginBottom: 6,
              }}
            >
              Additional note (optional)
            </label>
            <textarea
              className="order-tracking__rating-textarea"
              rows={2}
              value={declineReasonNote}
              onChange={(e) => setDeclineReasonNote(e.target.value)}
              placeholder="e.g. Looking for something closer to ₦45,000 or only the living room..."
              maxLength={300}
            />
          </div>

          <div className="order-tracking__modal-actions">
            <button
              type="button"
              className="order-tracking__cancel-btn"
              onClick={() => setIsDeclineModalOpen(false)}
              disabled={isDecliningQuote}
            >
              Keep Quote
            </button>
            <button
              type="button"
              className="order-tracking__submit-btn"
              onClick={handleDeclineQuote}
              disabled={isDecliningQuote}
              style={{ background: '#dc2626' }}
            >
              {isDecliningQuote ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Declining...</span>
                </>
              ) : (
                <span>Confirm Decline</span>
              )}
            </button>
          </div>
        </div>
      </BottomSheetModal>

      {/* Delete Abandoned Order Confirmation Modal */}
      <BottomSheetModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (!deleteOrder.isPending) setIsDeleteModalOpen(false)
        }}
        title="Delete Abandoned Order?"
        subtitle={order.orderNumber}
        maxWidth="440px"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(false)}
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
              onClick={() => void handleConfirmDeleteOrder()}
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
          This unpaid order will be permanently removed. Any reserved Upward Voucher credit linked
          to it will be returned to your Voucher Wallet immediately.
        </p>
      </BottomSheetModal>
    </div>
  )
}
