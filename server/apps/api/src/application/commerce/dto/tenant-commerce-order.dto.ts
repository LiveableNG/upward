import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator'
import { Type } from 'class-transformer'
import {
  CommerceOrderStatus,
  CommercePaymentStatus,
  CustomerFulfilmentStatus,
} from '../../../domains/commerce/commerce-order.repository'

export class GetTenantOrdersFilterDto {
  @IsEnum([
    'PENDING',
    'CONFIRMED',
    'PROCESSING',
    'COMPLETED',
    'CANCELLED',
    'PARTIALLY_REFUNDED',
    'REFUNDED',
  ])
  @IsOptional()
  status?: CommerceOrderStatus

  @IsInt()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  skip?: number

  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  @Type(() => Number)
  take?: number
}

export interface TenantFulfilmentEventDto {
  uuid: string
  status: CustomerFulfilmentStatus
  title: string
  description: string
  carrierName?: string | null
  trackingNumber?: string | null
  serviceDateTime?: Date | null
  createdAt: Date
}

export interface TenantOrderItemDto {
  uuid: string
  offeringId?: number | null
  offeringType: string
  quantity: number
  title?: string
  thumbnailUrl?: string | null
  imageUrl?: string | null
  unitPriceKobo: string
  totalPriceKobo: string
  escrowAmountKobo?: string
  confirmationStatus?: 'PENDING' | 'CONFIRMED' | 'DISPUTED' | 'REFUNDED'
  confirmedAt?: Date | null
  issueReason?: string | null
  issueNotes?: string | null
  voucherEligible?: boolean
  snapshotData: Record<string, any>
}

export interface TenantVendorSubOrderDto {
  uuid: string
  subOrderNumber: string
  customerStatus: CustomerFulfilmentStatus
  subtotalKobo: string
  deliveryFeeKobo: string
  allocatedDiscountKobo: string
  carrierName?: string | null
  trackingNumber?: string | null
  trackingUrl?: string | null
  serviceScheduledAt?: Date | null
  serviceWindowNotes?: string | null
  technicianName?: string | null
  technicianPhone?: string | null
  adminOperationalNotes?: string | null
  quoteNotes?: string | null
  quotedAt?: Date | null
  serviceRating?: number | null
  serviceReviewComment?: string | null
  reviewedAt?: Date | null
  deliveredAt?: Date | null
  tenantConfirmedAt?: Date | null
  coolingPeriodEndsAt?: Date | null
  vendorName?: string
  vendor: {
    id: number
    uuid: string
    name: string
    slug: string
    logoUrl?: string | null
    rating: number
  }
  items: TenantOrderItemDto[]
  fulfilmentEvents: TenantFulfilmentEventDto[]
  messages?: Array<{
    uuid: string
    senderType: string
    senderName?: string | null
    message: string
    createdAt: Date
  }>
}

export interface TenantOrderSummaryDto {
  id: number
  uuid: string
  orderNumber: string
  status: CommerceOrderStatus
  paymentStatus: CommercePaymentStatus
  currency: string
  itemsSubtotalKobo: string
  deliveryFeeKobo: string
  taxKobo: string
  discountKobo: string
  totalAmountKobo: string
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  subOrderCount: number
  subOrdersCount?: number
  itemsCount?: number
  totalQuantity?: number
  itemsPreview?: Array<{
    title: string
    thumbnailUrl?: string | null
    offeringType: string
    quantity: number
  }>
  primaryStatus?: CustomerFulfilmentStatus
  coolingPeriodEndsAt?: Date | null
  pendingConfirmationCount?: number
  disputedItemsCount?: number
  refundedItemsCount?: number
  confirmedItemsCount?: number
  createdAt: Date
  subOrders: Array<{
    uuid: string
    subOrderNumber: string
    customerStatus: CustomerFulfilmentStatus
    coolingPeriodEndsAt?: Date | null
    vendorName: string
    vendorSlug: string
    itemCount: number
  }>
}

export interface TenantOrderDetailDto {
  id: number
  uuid: string
  orderNumber: string
  status: CommerceOrderStatus
  paymentStatus: CommercePaymentStatus
  currency: string
  itemsSubtotalKobo: string
  deliveryFeeKobo: string
  taxKobo: string
  discountKobo: string
  totalAmountKobo: string
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  deliveryNotes?: string | null
  createdAt: Date
  subOrders: TenantVendorSubOrderDto[]
}
