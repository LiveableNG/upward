import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator'

export class FundCommerceWalletDto {
  @IsInt()
  @Min(10000) // Minimum ₦100 (10,000 kobo)
  amountKobo!: number

  @IsOptional()
  @IsString()
  orderUuid?: string

  @IsOptional()
  @IsString()
  voucherCode?: string
}

export class VerifyCommerceWalletFundingDto {
  @IsString()
  @IsNotEmpty()
  reference!: string

  @IsOptional()
  @IsString()
  orderUuid?: string

  @IsOptional()
  @IsString()
  voucherCode?: string
}

export class PayOrderWithWalletDto {
  @IsOptional()
  @IsString()
  voucherCode?: string
}

export enum AdminEscrowResolutionAction {
  REFUND_TO_WALLET = 'REFUND_TO_WALLET',
  SETTLE_TO_UPWARD = 'SETTLE_TO_UPWARD',
}

export class AdminResolveEscrowItemDto {
  @IsEnum(AdminEscrowResolutionAction)
  action!: AdminEscrowResolutionAction

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string
}

export interface CommerceWalletLedgerEntryDto {
  uuid: string
  type: string
  amountKobo: string
  availableAfterKobo: string
  escrowAfterKobo: string
  reference?: string | null
  narration: string
  orderId?: number | null
  subOrderId?: number | null
  orderItemId?: number | null
  createdAt: Date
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
