export type CustomerFulfilmentStatus =
  | 'QUOTE_REQUESTED'
  | 'QUOTE_PROVIDED'
  | 'QUOTE_DECLINED'
  | 'ORDER_CONFIRMED'
  | 'PROCESSING'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'SERVICE_SCHEDULED'
  | 'TECHNICIAN_EN_ROUTE'
  | 'SERVICE_COMPLETED'
  | 'RECEIVED_CONFIRMED'
  | 'DISPUTED'
  | 'CANCELLED'

export type CommerceOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'

export type CommercePaymentStatus =
  | 'UNPAID'
  | 'INITIATED'
  | 'PAID'
  | 'FAILED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'REVERSED'

export type OrderItemConfirmationStatus = 'PENDING' | 'CONFIRMED' | 'DISPUTED' | 'REFUNDED'

export interface CommerceOrderItemDto {
  uuid: string
  offeringId?: number | null
  offeringType: 'PRODUCT' | 'SERVICE' | 'PACKAGE' | 'BUNDLE'
  quantity: number
  unitPriceKobo: string
  totalPriceKobo: string
  escrowAmountKobo?: string
  confirmationStatus?: OrderItemConfirmationStatus
  confirmedAt?: string | null
  issueReason?: string | null
  issueNotes?: string | null
  title: string
  thumbnailUrl?: string | null
  voucherEligible?: boolean
  snapshotData?: Record<string, any>
}

export interface CommerceFulfilmentEventDto {
  uuid: string
  status: CustomerFulfilmentStatus
  title: string
  description: string
  carrierName?: string | null
  trackingNumber?: string | null
  serviceDateTime?: string | null
  createdAt: string
}

export interface TenantSubOrderDetailDto {
  uuid: string
  subOrderNumber: string
  customerStatus: CustomerFulfilmentStatus
  vendorName: string
  vendorSlug: string
  vendor?: {
    id: number
    uuid: string
    name: string
    slug: string
    logoUrl?: string | null
    rating: number
  }
  subtotalKobo: string
  deliveryFeeKobo: string
  carrierName?: string | null
  trackingNumber?: string | null
  trackingUrl?: string | null
  serviceScheduledAt?: string | null
  serviceWindowNotes?: string | null
  technicianName?: string | null
  technicianPhone?: string | null
  quoteNotes?: string | null
  quotedAt?: string | null
  serviceRating?: number | null
  serviceReviewComment?: string | null
  reviewedAt?: string | null
  deliveredAt?: string | null
  tenantConfirmedAt?: string | null
  coolingPeriodEndsAt?: string | null
  adminOperationalNotes?: string | null
  items: CommerceOrderItemDto[]
  fulfilmentEvents: CommerceFulfilmentEventDto[]
  messages?: Array<{
    uuid: string
    senderType: 'TENANT' | 'ADMIN' | string
    senderName?: string | null
    message: string
    createdAt: string
  }>
}

export interface TenantOrderDetailDto {
  uuid: string
  orderNumber: string
  status: CommerceOrderStatus
  paymentStatus: CommercePaymentStatus
  currency: string
  totalAmountKobo: string
  itemsSubtotalKobo: string
  deliveryFeeKobo: string
  discountKobo: string
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  deliveryInstructions?: string | null
  deliveryNotes?: string | null
  paidAt?: string | null
  createdAt: string
  subOrders: TenantSubOrderDetailDto[]
}

export interface TenantOrderSummaryDto {
  uuid: string
  orderNumber: string
  status: CommerceOrderStatus
  paymentStatus: CommercePaymentStatus
  currency: string
  totalAmountKobo: string
  deliveryAddress: string
  itemsCount: number
  itemsPreview: Array<{
    title: string
    thumbnailUrl?: string | null
    offeringType: string
    quantity: number
  }>
  subOrdersCount: number
  primaryStatus: CustomerFulfilmentStatus
  coolingPeriodEndsAt?: string | null
  pendingConfirmationCount?: number
  disputedItemsCount?: number
  refundedItemsCount?: number
  confirmedItemsCount?: number
  createdAt: string
  paidAt?: string | null
}

export interface UserVoucherWalletDto {
  currency: string
  availableBalanceKobo: string
  availableBalanceNaira: number
  reservedBalanceKobo: string
  reservedBalanceNaira: number
  lifetimeEarnedKobo: string
  lifetimeEarnedNaira: number
  lifetimeRedeemedKobo: string
  lifetimeRedeemedNaira: number
}

export interface UserVoucherLedgerEntryDto {
  id: number
  uuid: string
  type:
    | 'CREDIT_SIGNUP_LINK'
    | 'CREDIT_GAMING_REWARD'
    | 'CREDIT_ADMIN_GRANT'
    | 'RESERVE_ORDER'
    | 'REDEEM_ORDER'
    | 'RELEASE_ORDER'
    | 'ADMIN_REVERSAL'
  amountKobo: string
  amountNaira: number
  balanceAfterKobo: string
  balanceAfterNaira: number
  reason?: string | null
  campaign?: {
    code: string
    name: string
    type: string
  } | null
  order?: {
    uuid: string
    orderNumber: string
  } | null
  createdAt: string
}

export interface UserOrderVoucherItemDto {
  uuid: string
  packCode: string
  slotNumber: number
  amountKobo: string
  amountNaira: number
  minOrderKobo: string
  minOrderNaira: number
  status: 'AVAILABLE' | 'RESERVED' | 'REDEEMED' | 'EXPIRED' | 'REVOKED'
  order?: {
    uuid: string
    orderNumber: string
  } | null
  reservedAt?: string | null
  redeemedAt?: string | null
  expiresAt?: string | null
  createdAt: string
}

export interface UserOrderVouchersSummaryDto {
  availableCount: number
  reservedCount: number
  redeemedCount: number
  totalCount: number
  ticketAmountKobo: string
  ticketAmountNaira: number
  minOrderKobo: string
  minOrderNaira: number
  items: UserOrderVoucherItemDto[]
}

export interface UserVoucherSummaryDto {
  wallet: UserVoucherWalletDto
  orderVouchers?: UserOrderVouchersSummaryDto
  ledger: UserVoucherLedgerEntryDto[]
}

export type MarketListPriceStatus =
  | 'UNCHANGED'
  | 'LOCKED_PROTECTED'
  | 'PRICE_DROPPED'
  | 'PRICE_UPDATED_AFTER_CUTOFF'

export interface MarketListItemDto {
  id: number
  uuid: string
  offeringId: number
  offeringUuid: string
  title: string
  subtitle?: string | null
  packSize?: string | null
  subcategory?: string | null
  imageUrl?: string | null
  currency: string
  quantity: number
  lockedQuantity: number
  overflowQuantity: number
  lockedUnitPriceKobo: string
  currentUnitPriceKobo: string
  previousUnitPriceKobo: string | null
  lineTotalKobo: string
  catalogLineTotalKobo: string
  savingsKobo: string
  priceStatus: MarketListPriceStatus
  priceChangeDirection: string | null
  priceChangedAt: string | null
  cycleKey: string
  cycleDeliveryAt: string
  cycleCutoffAt: string
  voucherEligible: boolean
  inStock: boolean
  deliveryAvailable: boolean
  deliveryCoverageType?: string
  deliveryZones?: string[]
  vendorId: number
  vendorName: string
  vendorSlug: string
  vendorDefaultCoverage?: string
  vendorDefaultZones?: string[]
  vendorDeliveryDaysOfMonth?: number[]
  vendorCutoffHours?: number
  vendorDeliveryScheduleNote?: string | null
}

export interface MarketListCycleDto {
  cycleKey: string
  deliveryAt: string
  cutoffAt: string
  nextCycleKey: string
  nextDeliveryAt: string
  cutoffHoursBeforeDelivery: number
  deliveryDaysOfMonth: number[]
  scheduleNote: string | null
}

export interface MarketListResponseDto {
  items: MarketListItemDto[]
  totalCount: number
  subtotalKobo: string
  catalogSubtotalKobo: string
  totalSavingsKobo: string
  voucherEligibleSubtotalKobo: string
  availableVoucherKobo: string
  hasPriceIncreasesAfterCutoff: boolean
  hasPriceDrops: boolean
  hasLockedSavings: boolean
  activeCycle: MarketListCycleDto | null
}

export interface CommerceWalletLedgerEntryDto {
  uuid: string
  type:
    | 'FUND_PAYSTACK'
    | 'ESCROW_LOCK_FROM_WALLET'
    | 'ESCROW_LOCK_FROM_PAYSTACK'
    | 'ESCROW_RELEASE_TO_VENDOR'
    | 'ESCROW_REFUND_TO_WALLET'
    | 'ADMIN_ADJUSTMENT'
    | string
  amountKobo: string
  availableAfterKobo: string
  escrowAfterKobo: string
  reference?: string | null
  narration: string
  orderId?: number | null
  subOrderId?: number | null
  orderItemId?: number | null
  createdAt: string
}

export interface CommerceWalletSummaryDto {
  uuid: string
  currency: string
  availableBalanceKobo: string
  escrowBalanceKobo: string
  totalBalanceKobo: string
  lifetimeFundedKobo: string
  lifetimeSpentKobo: string
  activeEscrowOrdersCount: number
  isSpendOnly: boolean
  ledger: CommerceWalletLedgerEntryDto[]
}
