export type VoucherCampaignType = 'SIGNUP_LINK' | 'GAMING_REWARD' | 'ADMIN_GRANT' | 'PROMO'

export type VoucherLedgerEntryType =
  | 'CREDIT_SIGNUP_LINK'
  | 'CREDIT_GAMING_REWARD'
  | 'CREDIT_ADMIN_GRANT'
  | 'RESERVE_ORDER'
  | 'REDEEM_ORDER'
  | 'RELEASE_ORDER'
  | 'ADMIN_REVERSAL'

export type UserVoucherStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'REDEEMED'
  | 'EXPIRED'
  | 'REVOKED'

export interface UserOrderVoucher {
  id: number
  uuid: string
  userId: number
  campaignId?: number | null
  packCode: string
  slotNumber: number
  amountKobo: bigint
  minOrderKobo: bigint
  status: UserVoucherStatus
  orderId?: number | null
  idempotencyKey: string
  reservedAt?: Date | null
  redeemedAt?: Date | null
  expiresAt?: Date | null
  metadata?: any
  createdAt: Date
  updatedAt: Date
  order?: {
    id: number
    uuid: string
    orderNumber: string
  } | null
}

export interface VoucherCampaign {
  id: number
  uuid: string
  code: string
  name: string
  description?: string | null
  type: VoucherCampaignType
  defaultAmountKobo: bigint
  maxBudgetKobo?: bigint | null
  spentKobo: bigint
  isActive: boolean
  startsAt?: Date | null
  expiresAt?: Date | null
  emailTemplateKey?: string | null
  metadata?: any
  createdAt: Date
  updatedAt: Date
}

export interface VoucherWallet {
  id: number
  uuid: string
  userId: number
  currency: string
  availableBalanceKobo: bigint
  reservedBalanceKobo: bigint
  lifetimeEarnedKobo: bigint
  lifetimeRedeemedKobo: bigint
  version: number
  createdAt: Date
  updatedAt: Date
}

export interface VoucherLedgerEntry {
  id: number
  uuid: string
  walletId: number
  userId: number
  type: VoucherLedgerEntryType
  amountKobo: bigint
  balanceAfterKobo: bigint
  idempotencyKey: string
  campaignId?: number | null
  orderId?: number | null
  grantedByAdminId?: string | null
  reason?: string | null
  metadata?: any
  createdAt: Date
  campaign?: {
    id: number
    code: string
    name: string
    type: VoucherCampaignType
  } | null
  grantedByAdmin?: {
    id: string
    email: string
  } | null
  order?: {
    id: number
    uuid: string
    orderNumber: string
  } | null
}

export interface CreditVoucherParams {
  userId: number
  amountKobo: bigint
  type: 'CREDIT_SIGNUP_LINK' | 'CREDIT_GAMING_REWARD' | 'CREDIT_ADMIN_GRANT'
  idempotencyKey: string
  campaignId?: number | null
  grantedByAdminId?: string | null
  reason?: string | null
  metadata?: Record<string, any> | null
}

export interface CreditVoucherResult {
  wallet: VoucherWallet
  entry: VoucherLedgerEntry
  alreadyApplied: boolean
}

export interface ReserveVoucherResult {
  reservedKobo: bigint
  wallet: VoucherWallet
  entry: VoucherLedgerEntry | null
  alreadyReserved: boolean
}

export interface VoucherRepository {
  findCampaignByCode(code: string): Promise<VoucherCampaign | null>
  listCampaigns(): Promise<VoucherCampaign[]>
  getWalletByUserId(userId: number): Promise<VoucherWallet | null>
  getAvailableBalanceKobo(userId: number): Promise<bigint>
  listLedgerByUserId(userId: number, limit?: number): Promise<VoucherLedgerEntry[]>
  creditVoucher(params: CreditVoucherParams): Promise<CreditVoucherResult>
  reserveVoucherForOrder(params: {
    userId: number
    orderId: number
    maxAmountKobo: bigint
    idempotencyKey: string
    reason?: string
  }): Promise<ReserveVoucherResult>
  redeemReservedVoucherForOrder(orderId: number): Promise<{ redeemedKobo: bigint; alreadyRedeemed: boolean }>
  releaseReservedVoucherForOrder(orderId: number, reason: string): Promise<{ releasedKobo: bigint; alreadyReleased: boolean }>
  refundRedeemedVoucherForOrder(orderId: number, reason: string): Promise<{ refundedKobo: bigint; alreadyRefunded: boolean }>
  reverseVoucher(params: {
    userId: number
    amountKobo: bigint
    idempotencyKey: string
    grantedByAdminId: string
    reason: string
  }): Promise<CreditVoucherResult>

  // Discrete single-order voucher tickets (universal 4 × ₦5,000 = ₦20,000 pack)
  ensureDefaultOrderVoucherPack(userId: number): Promise<void>
  listUserOrderVouchers(userId: number): Promise<UserOrderVoucher[]>
  findNextEligibleOrderVoucher(
    userId: number,
    eligibleSubtotalKobo: bigint,
  ): Promise<UserOrderVoucher | null>
  issueOrderVoucherPack(params: {
    userId: number
    packCode: string
    count: number
    amountKobo: bigint
    minOrderKobo: bigint
    metadata?: Record<string, any>
  }): Promise<{ issued: UserOrderVoucher[]; alreadyIssued: boolean }>
  reserveOrderVoucherForOrder(params: {
    userId: number
    orderId: number
    eligibleSubtotalKobo: bigint
  }): Promise<{
    reservedKobo: bigint
    voucher: UserOrderVoucher | null
    alreadyReserved: boolean
  }>
  redeemReservedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ redeemedKobo: bigint; alreadyRedeemed: boolean }>
  releaseReservedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ releasedKobo: bigint; alreadyReleased: boolean }>
  refundRedeemedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ refundedKobo: bigint; alreadyRefunded: boolean }>
}

export const UNIVERSAL_ORDER_VOUCHER_PACK_CODE = 'UNIVERSAL_4X5K'
export const LEGACY_FIRST_TOPUP_PACK_CODE = 'FIRST_TOPUP_3X5K'
export const UNIVERSAL_ORDER_VOUCHER_COUNT = 4
export const UNIVERSAL_ORDER_VOUCHER_AMOUNT_KOBO = 500_000n // ₦5,000
export const UNIVERSAL_ORDER_VOUCHER_MIN_ORDER_KOBO = 1_000_000n // ₦10,000

export const VOUCHER_REPOSITORY = Symbol('VOUCHER_REPOSITORY')
