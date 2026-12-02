export type CommerceWalletLedgerType =
  | 'FUND_PAYSTACK'
  | 'ESCROW_LOCK_FROM_WALLET'
  | 'ESCROW_LOCK_FROM_PAYSTACK'
  | 'ESCROW_RELEASE_TO_VENDOR'
  | 'ESCROW_REFUND_TO_WALLET'
  | 'ADMIN_ADJUSTMENT'

export interface CommerceWalletRecord {
  id: number
  uuid: string
  userId: number
  currency: string
  availableBalanceKobo: bigint
  escrowBalanceKobo: bigint
  lifetimeFundedKobo: bigint
  lifetimeSpentKobo: bigint
  createdAt: Date
  updatedAt: Date
}

export interface CommerceWalletLedgerRecord {
  id: number
  uuid: string
  walletId: number
  userId: number
  orderId?: number | null
  subOrderId?: number | null
  orderItemId?: number | null
  type: CommerceWalletLedgerType
  amountKobo: bigint
  availableAfterKobo: bigint
  escrowAfterKobo: bigint
  reference?: string | null
  narration: string
  metadata?: Record<string, any> | null
  createdAt: Date
}

export interface CommerceWalletRepository {
  getOrCreateWallet(userId: number): Promise<CommerceWalletRecord>
  getWalletWithLedger(
    userId: number,
    take?: number,
  ): Promise<{ wallet: CommerceWalletRecord; ledger: CommerceWalletLedgerRecord[] }>
  creditWalletFromPaystack(params: {
    userId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }>
  lockEscrowFromWallet(params: {
    userId: number
    orderId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }>
  lockEscrowFromDirectPaystack(params: {
    userId: number
    orderId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }>
  releaseEscrowToVendor(params: {
    userId: number
    orderId: number
    subOrderId?: number
    orderItemId?: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }>
  refundEscrowToWallet(params: {
    userId: number
    orderId: number
    subOrderId?: number
    orderItemId?: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }>
}

export const COMMERCE_WALLET_REPOSITORY = Symbol('COMMERCE_WALLET_REPOSITORY')
