import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import {
  OFFERING_REPOSITORY,
  OfferingRepository,
} from '../../../domains/goals/offering.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import {
  CommercePricingEngine,
  PriceableItemInput,
  PriceableOffering,
} from '../../../domains/commerce/commerce-pricing.engine'
import { DeliveryZoneResolver } from '../../../domains/commerce/delivery-zone.resolver'
import { PreviewCommerceOrderDto } from '../dto/preview-commerce-order.dto'

export interface PreviewCommerceOrderResponse {
  currency: string
  itemsSubtotalKobo: string
  deliveryFeeKobo: string
  taxKobo: string
  discountKobo: string
  totalAmountKobo: string
  availableVoucherKobo: string
  voucherEligibleSubtotalKobo: string
  appliedVoucherKobo: string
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
    vendorSlug: string
    subtotalKobo: string
    deliveryFeeKobo: string
    allocatedDiscountKobo: string
    itemCount: number
    items: Array<{
      offeringId: number
      title: string
      type: string
      quantity: number
      unitPriceKobo: string
      totalPriceKobo: string
      leadTimeDays: number | null
      deliveryAvailable: boolean
    }>
  }>
}

@Injectable()
export class PreviewCommerceOrderUseCase {
  constructor(
    @Inject(OFFERING_REPOSITORY)
    private readonly offeringRepo: OfferingRepository,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly userRepo?: UserRepository,
  ) {}

  async execute(dto: PreviewCommerceOrderDto, userUuid?: string): Promise<PreviewCommerceOrderResponse> {
    const priceableItems: PriceableItemInput[] = []
    let voucherEligibleSubtotalKobo = 0n

    for (const item of dto.items) {
      const offering = item.offeringUuid
        ? await this.offeringRepo.findOfferingByUuid(item.offeringUuid)
        : item.offeringId
        ? await this.offeringRepo.findOfferingById(item.offeringId)
        : null

      if (!offering) {
        throw new NotFoundException(
          `Offering '${item.offeringUuid || item.offeringId}' not found`,
        )
      }

      if (offering.voucherEligible && offering.price && offering.price > 0) {
        voucherEligibleSubtotalKobo +=
          BigInt(Math.round(offering.price * 100)) * BigInt(item.quantity || 1)
      }

      const priceableOffering: PriceableOffering = {
        id: offering.id!,
        uuid: offering.uuid,
        vendorId: offering.vendorId,
        type: offering.type,
        pricingModel: offering.pricingModel,
        title: offering.title,
        subtitle: offering.subtitle,
        description: offering.description,
        currency: offering.currency,
        price: offering.price,
        inStock: offering.inStock,
        stockCount: offering.stockCount,
        deliveryAvailable: offering.deliveryAvailable,
        deliveryCoverageType: offering.deliveryCoverageType,
        deliveryZones: offering.deliveryZones,
        leadTimeDays: offering.leadTimeDays,
        status: offering.status,
        voucherEligible: Boolean(offering.voucherEligible),
        vendor: offering.vendor,
        packageItems: offering.packageItems?.map((pi) => ({
          componentId: pi.componentId,
          componentUuid: pi.component?.uuid,
          componentTitle: pi.component?.title || `Component ${pi.componentId}`,
          quantity: pi.quantity,
          overridePrice: pi.overridePrice,
          vendorId: pi.component?.vendorId,
        })),
      }

      priceableItems.push({
        offering: priceableOffering,
        quantity: item.quantity,
      })
    }

    // Evaluate deliverability if deliveryAddress is supplied
    let deliveryEligible = true
    let deliveryMessage: string | undefined = undefined

    if (dto.deliveryAddress || dto.deliveryZoneTag) {
      for (const item of priceableItems) {
        const check = DeliveryZoneResolver.validateOfferingDelivery(
          item.offering,
          dto.deliveryAddress || '',
          dto.deliveryZoneTag,
        )
        if (!check.isDeliverable) {
          deliveryEligible = false
          deliveryMessage = check.reason
          break
        }
      }
    }

    // Compute authoritative server-side voucher balance & discrete ₦5k order vouchers
    let availableVoucherKobo = 0n
    let availableOrderVoucherCount = 0
    let eligibleOrderVoucherAmountKobo = 0n
    let orderVoucherMinOrderKobo = 1_000_000n

    if (userUuid && this.voucherRepo && this.userRepo) {
      const user = await this.userRepo.findByUuid(userUuid)
      if (user?.id) {
        const [walletBalance, userOrderVouchers] = await Promise.all([
          this.voucherRepo.getAvailableBalanceKobo(user.id),
          this.voucherRepo.listUserOrderVouchers(user.id),
        ])
        availableVoucherKobo = walletBalance
        const now = new Date()
        const availableTickets = userOrderVouchers.filter(
          (v) => v.status === 'AVAILABLE' && (!v.expiresAt || v.expiresAt > now),
        )
        availableOrderVoucherCount = availableTickets.length
        if (availableTickets[0]) {
          orderVoucherMinOrderKobo = availableTickets[0].minOrderKobo
        }
        const eligibleTicket = availableTickets.find(
          (v) => voucherEligibleSubtotalKobo >= v.minOrderKobo,
        )
        if (eligibleTicket) {
          eligibleOrderVoucherAmountKobo =
            eligibleTicket.amountKobo > voucherEligibleSubtotalKobo
              ? voucherEligibleSubtotalKobo
              : eligibleTicket.amountKobo
        }
      }
    }

    // Stackable: discrete ₦5k order voucher (max 1 per order) + pooled Voucher Wallet balance
    const appliedOrderVoucherKobo =
      dto.applyOrderVoucher === true && eligibleOrderVoucherAmountKobo > 0n
        ? eligibleOrderVoucherAmountKobo
        : 0n
    const remainingEligibleForWallet =
      voucherEligibleSubtotalKobo > appliedOrderVoucherKobo
        ? voucherEligibleSubtotalKobo - appliedOrderVoucherKobo
        : 0n
    const appliedWalletVoucherKobo =
      dto.applyVoucher === true && remainingEligibleForWallet > 0n && availableVoucherKobo > 0n
        ? availableVoucherKobo >= remainingEligibleForWallet
          ? remainingEligibleForWallet
          : availableVoucherKobo
        : 0n
    const discountKobo = appliedOrderVoucherKobo + appliedWalletVoucherKobo

    // Calculate using the shared deterministic pricing engine
    const pricing = CommercePricingEngine.calculateOrderPricing({
      items: priceableItems,
      totalDiscountKobo: discountKobo,
    })

    return {
      currency: pricing.currency,
      itemsSubtotalKobo: pricing.itemsSubtotalKobo.toString(),
      deliveryFeeKobo: pricing.deliveryFeeKobo.toString(),
      taxKobo: pricing.taxKobo.toString(),
      discountKobo: pricing.discountKobo.toString(),
      totalAmountKobo: pricing.totalAmountKobo.toString(),
      availableVoucherKobo: availableVoucherKobo.toString(),
      voucherEligibleSubtotalKobo: voucherEligibleSubtotalKobo.toString(),
      appliedVoucherKobo: pricing.discountKobo.toString(),
      availableOrderVoucherCount,
      eligibleOrderVoucherAmountKobo: eligibleOrderVoucherAmountKobo.toString(),
      orderVoucherMinOrderKobo: orderVoucherMinOrderKobo.toString(),
      appliedOrderVoucherKobo: appliedOrderVoucherKobo.toString(),
      appliedWalletVoucherKobo: appliedWalletVoucherKobo.toString(),
      deliveryEligible,
      deliveryMessage,
      subOrders: pricing.subOrders.map((sub) => ({
        vendorId: sub.vendorId,
        vendorName: sub.vendor.name,
        vendorSlug: sub.vendor.slug,
        subtotalKobo: sub.subtotalKobo.toString(),
        deliveryFeeKobo: sub.deliveryFeeKobo.toString(),
        allocatedDiscountKobo: sub.allocatedDiscountKobo.toString(),
        itemCount: sub.items.length,
        items: sub.items.map((it) => ({
          offeringId: it.offeringId,
          title: it.snapshotData.title,
          type: it.offeringType,
          quantity: it.quantity,
          unitPriceKobo: it.unitPriceKobo.toString(),
          totalPriceKobo: it.totalPriceKobo.toString(),
          leadTimeDays: it.snapshotData.leadTimeDays,
          deliveryAvailable: it.snapshotData.deliveryAvailable,
        })),
      })),
    }
  }
}
