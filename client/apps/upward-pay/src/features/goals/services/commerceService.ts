import { request, requestBlob } from '@/lib/api-client'
import type {
  CommerceWalletSummaryDto,
  TenantOrderDetailDto,
  TenantOrderSummaryDto,
  UserVoucherSummaryDto,
} from '../types/commerce.types'

export async function fetchUserVoucherSummary(): Promise<UserVoucherSummaryDto> {
  const res = await request<{ data: UserVoucherSummaryDto }>('/user/vouchers', {
    method: 'GET',
  })
  return res.data
}


export async function fetchTenantOrders(
  filter: { status?: string; skip?: number; take?: number } = {},
): Promise<{ orders: TenantOrderSummaryDto[]; total: number }> {
  const params = new URLSearchParams()
  if (filter.status) params.set('status', filter.status)
  if (filter.skip !== undefined) params.set('skip', String(filter.skip))
  if (filter.take !== undefined) params.set('take', String(filter.take))

  const qs = params.toString()
  const res = await request<{ data: any }>(
    `/user/commerce/orders${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
  )
  const rawList: any[] = res.data?.orders || res.data?.items || []
  const total: number = res.data?.total ?? rawList.length

  const orders: TenantOrderSummaryDto[] = rawList.map((ord: any) => {
    const subOrders = ord.subOrders || []
    const itemsPreview = ord.itemsPreview || []
    const itemsCount = ord.itemsCount ?? (itemsPreview.length || 1)
    const primaryStatus =
      ord.primaryStatus ||
      (subOrders[0]?.customerStatus ?? (ord.status === 'COMPLETED' ? 'DELIVERED' : 'ORDER_CONFIRMED'))

    return {
      ...ord,
      itemsPreview,
      itemsCount,
      primaryStatus,
      subOrdersCount: ord.subOrdersCount ?? ord.subOrderCount ?? subOrders.length,
    }
  })

  return { orders, total }
}

export async function fetchTenantOrderDetail(
  orderUuid: string,
): Promise<TenantOrderDetailDto> {
  const res = await request<{ data: TenantOrderDetailDto }>(
    `/user/commerce/orders/${orderUuid}`,
    { method: 'GET' },
  )
  return res.data
}

export async function downloadCommerceReceiptPdf(
  orderUuid: string,
  receiptFileName = 'Upward-Receipt.pdf',
): Promise<void> {
  const blob = await requestBlob(`/user/commerce/orders/${orderUuid}/receipt`, {
    method: 'GET',
  })

  if (typeof window !== 'undefined') {
    try {
      const { Capacitor } = await import('@capacitor/core')

      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem')
        const { Share } = await import('@capacitor/share')

        const reader = new FileReader()
        const base64Data = await new Promise<string>((resolve, reject) => {
          reader.onloadend = () => {
            const result = reader.result as string
            if (result) {
              resolve(result.split(',')[1]) // Extract pure base64
            } else {
              reject(new Error('Failed to convert blob to base64'))
            }
          }
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })

        const cleanFileName = receiptFileName.replace(/\//g, '-')
        const writeResult = await Filesystem.writeFile({
          path: cleanFileName,
          data: base64Data,
          directory: Directory.Cache,
        })

        await Share.share({
          title: cleanFileName,
          text: `Your Upward order receipt: ${cleanFileName}`,
          url: writeResult.uri,
        })

        return
      }
    } catch (err) {
      console.error('[downloadCommerceReceiptPdf] Native download/share failed, falling back to browser download:', err)
    }
  }

  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.style.display = 'none'
  a.href = url
  a.download = receiptFileName
  document.body.appendChild(a)
  a.click()
  window.URL.revokeObjectURL(url)
  document.body.removeChild(a)
}

export async function createCommerceDispute(data: {
  subOrderUuid: string
  reason: string
  explanation: string
  evidenceUrls?: string[]
}): Promise<{ message: string; dispute: any }> {
  const res = await request<{ data: { message: string; dispute: any } }>(
    `/user/commerce/orders/disputes`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
  return res.data
}

export async function createCommerceInquiry(data: {
  offeringUuid: string
  category: string
  message: string
}): Promise<{ message: string; inquiry: any }> {
  const res = await request<{ data: { message: string; inquiry: any } }>(
    `/user/commerce/orders/inquiries`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
  return res.data
}

export interface FlaggedOrderItemInput {
  itemUuid: string
  reason: string
  notes?: string
}

export interface ConfirmSubOrderReceiptInput {
  subOrderUuid: string
  rating?: number
  feedback?: string
  confirmedItemUuids?: string[]
  flaggedItems?: FlaggedOrderItemInput[]
}

export async function confirmSubOrderReceipt(
  input: string | ConfirmSubOrderReceiptInput,
): Promise<{
  message: string
  subOrder?: any
  confirmedCount?: number
  flaggedCount?: number
  settledAmountKobo?: string
  heldInEscrowKobo?: string
}> {
  const uuid = typeof input === 'string' ? input : input.subOrderUuid
  const payload =
    typeof input === 'string'
      ? {}
      : {
          rating: input.rating,
          feedback: input.feedback,
          confirmedItemUuids: input.confirmedItemUuids,
          flaggedItems: input.flaggedItems,
        }
  const res = await request<{ data: any }>(
    `/user/commerce/sub-orders/${uuid}/confirm-receipt`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export interface PreviewCommerceOrderInput {
  items: Array<{ offeringUuid?: string; offeringId?: number; quantity: number }>
  deliveryAddress?: string
  deliveryZoneTag?: string
  discountKobo?: string
  applyVoucher?: boolean
  applyOrderVoucher?: boolean
  idempotencyKey?: string
}

export interface PreviewCommerceOrderResult {
  currency: string
  itemsSubtotalKobo: string
  deliveryFeeKobo: string
  taxKobo: string
  discountKobo: string
  totalAmountKobo: string
  availableVoucherKobo?: string
  voucherEligibleSubtotalKobo?: string
  appliedVoucherKobo?: string
  availableOrderVoucherCount?: number
  eligibleOrderVoucherAmountKobo?: string
  orderVoucherMinOrderKobo?: string
  appliedOrderVoucherKobo?: string
  appliedWalletVoucherKobo?: string
  deliveryEligible?: boolean
  deliveryMessage?: string
  subOrders: Array<{
    vendorId: number
    vendorName: string
    subtotalKobo: string
    deliveryFeeKobo: string
    items: Array<{
      title: string
      quantity: number
      unitPriceKobo: string
      totalPriceKobo: string
    }>
  }>
}

export async function previewCommerceOrder(
  data: PreviewCommerceOrderInput,
): Promise<PreviewCommerceOrderResult> {
  const res = await request<{ data: PreviewCommerceOrderResult }>(
    `/user/commerce/orders/preview`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
  return res.data
}

export interface CreateCommerceOrderInput {
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  deliveryZoneTag?: string
  deliveryNotes?: string
  items: Array<{ offeringUuid?: string; offeringId?: number; quantity: number }>
  discountKobo?: string
  applyVoucher?: boolean
  applyOrderVoucher?: boolean
  idempotencyKey?: string
}

export interface CreateCommerceOrderResult {
  message: string
  order: TenantOrderDetailDto
  paymentRequired: boolean
}

export async function createCommerceOrder(
  data: CreateCommerceOrderInput,
): Promise<CreateCommerceOrderResult> {
  const res = await request<{ data: CreateCommerceOrderResult }>(
    `/user/commerce/orders`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  )
  return res.data
}

export interface InitializeCommercePaymentResult {
  authorizationUrl: string
  accessCode?: string
  reference: string
  orderNumber: string
  amountKobo: string
  currency: string
  paidWithVoucher?: boolean
  discountKobo?: string
}

export async function initializeCommercePayment(
  orderUuid: string,
  options?: { applyVoucher?: boolean; applyOrderVoucher?: boolean },
): Promise<InitializeCommercePaymentResult> {
  const payload: Record<string, boolean> = {}
  if (options?.applyVoucher !== undefined) payload.applyVoucher = options.applyVoucher
  if (options?.applyOrderVoucher !== undefined) payload.applyOrderVoucher = options.applyOrderVoucher
  const res = await request<{ data: InitializeCommercePaymentResult }>(
    `/user/commerce/orders/${orderUuid}/pay`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export interface VerifyCommercePaymentResult {
  success: boolean
  orderNumber?: string
  status?: string
  paymentStatus?: string
  alreadyPaid?: boolean
}

export async function verifyCommercePayment(
  orderUuid: string,
  reference: string,
): Promise<VerifyCommercePaymentResult> {
  const res = await request<{ data: VerifyCommercePaymentResult }>(
    `/user/commerce/orders/${orderUuid}/verify-payment`,
    {
      method: 'POST',
      body: JSON.stringify({ reference }),
    },
  )
  return res.data
}

export interface CreateServiceQuoteOrderInput {
  offeringUuid?: string
  offeringId?: number
  requestDetails: string
  recipientName?: string
  recipientPhone?: string
  deliveryAddress?: string
  deliveryZoneTag?: string
}

export async function createServiceQuoteOrder(input: CreateServiceQuoteOrderInput): Promise<{
  order: {
    uuid: string
    orderNumber: string
    status: string
    paymentStatus: string
    totalAmountKobo: string
  }
  message: string
}> {
  const res = await request<{ data: any }>('/user/commerce/orders/quote', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return res.data
}

export async function postCommerceOrderMessage(
  subOrderUuid: string,
  message: string,
): Promise<{
  message: {
    uuid: string
    senderType: string
    senderName?: string | null
    message: string
    createdAt: string
  }
}> {
  const res = await request<{ data: any }>(
    `/user/commerce/orders/sub-orders/${subOrderUuid}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ message }),
    },
  )
  return res.data
}

export async function declineServiceQuote(
  orderUuid: string,
  reason?: string,
): Promise<{ success: boolean; message: string }> {
  const res = await request<{ data: { success: boolean; message: string } }>(
    `/user/commerce/orders/${orderUuid}/decline-quote`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  )
  return res.data
}

// ── MARKET LIST API ──

export async function fetchMarketList(): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    '/user/market-list',
    { method: 'GET' },
  )
  return res.data
}

export async function addMarketListItem(payload: {
  offeringId?: number
  offeringUuid?: string
  quantity?: number
  deliveryZoneTag?: string
  preferredCycleKey?: string
}): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    '/user/market-list/items',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export async function updateMarketListSchedule(payload: {
  deliveryZoneTag?: string
  preferredCycleKey: string
}): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    '/user/market-list/schedule',
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  )
  return res.data
}

export async function updateMarketListItem(
  offeringId: number,
  quantity: number,
): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    `/user/market-list/items/${offeringId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    },
  )
  return res.data
}

export async function removeMarketListItem(
  offeringId: number,
): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    `/user/market-list/items/${offeringId}`,
    {
      method: 'DELETE',
    },
  )
  return res.data
}

export async function clearMarketList(): Promise<import('../types/commerce.types').MarketListResponseDto> {
  const res = await request<{ data: import('../types/commerce.types').MarketListResponseDto }>(
    '/user/market-list',
    {
      method: 'DELETE',
    },
  )
  return res.data
}

export async function checkoutMarketList(payload: {
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  deliveryZoneTag?: string
  preferredCycleKey?: string
  deliveryNotes?: string
  applyVoucher?: boolean
  applyOrderVoucher?: boolean
  idempotencyKey?: string
}): Promise<{
  message: string
  order: TenantOrderDetailDto
  paymentRequired: boolean
}> {
  const res = await request<{
    data: {
      message: string
      order: TenantOrderDetailDto
      paymentRequired: boolean
    }
  }>('/user/market-list/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.data
}

export async function fetchCommerceWallet(): Promise<CommerceWalletSummaryDto> {
  const res = await request<{ data: CommerceWalletSummaryDto }>('/user/commerce/wallet', {
    method: 'GET',
  })
  return res.data
}

export async function initializeCommerceWalletFunding(payload: {
  amountKobo: number
  orderUuid?: string
  voucherCode?: string
}): Promise<{
  reference: string
  authorizationUrl: string
  accessCode: string
  amountKobo: string
  amountNaira: number
  currency: string
  email: string
  orderUuid: string | null
}> {
  const res = await request<{ data: any }>('/user/commerce/wallet/fund/initialize', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.data
}

export async function verifyCommerceWalletFunding(payload: {
  reference: string
  orderUuid?: string
  voucherCode?: string
}): Promise<{
  success: boolean
  alreadyProcessed: boolean
  creditedAmountKobo: string
  availableBalanceKobo: string
  escrowBalanceKobo: string
  voucherPackAwarded?: boolean
  orderPayment?: {
    success: boolean
    orderUuid: string
    orderNumber: string
    status: string
    paymentStatus: string
  } | null
}> {
  const res = await request<{ data: any }>('/user/commerce/wallet/fund/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res.data
}

export async function payCommerceOrderWithWallet(orderUuid: string): Promise<{
  success: boolean
  alreadyPaid: boolean
  orderUuid: string
  orderNumber: string
  status: string
  paymentStatus: string
  availableBalanceKobo: string
  escrowBalanceKobo: string
}> {
  const res = await request<{ data: any }>(`/user/commerce/orders/${orderUuid}/pay-wallet`, {
    method: 'POST',
    body: JSON.stringify({}),
  })
  return res.data
}

export async function deleteAbandonedCommerceOrder(orderUuid: string): Promise<{
  deleted: boolean
  orderUuid: string
  orderNumber: string
  voucherRestoredKobo: string
}> {
  const res = await request<{
    data: {
      deleted: boolean
      orderUuid: string
      orderNumber: string
      voucherRestoredKobo: string
    }
  }>(`/user/commerce/orders/${orderUuid}`, {
    method: 'DELETE',
  })
  return res.data
}
