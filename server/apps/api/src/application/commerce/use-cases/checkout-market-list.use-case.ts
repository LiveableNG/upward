import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { randomBytes } from 'crypto'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrder,
  CommerceOrderRepository,
  CreateOrderData,
} from '../../../domains/commerce/commerce-order.repository'
import {
  COMMERCE_DELIVERY_ZONE_REPOSITORY,
  CommerceDeliveryZoneRepository,
} from '../../../domains/commerce/commerce-delivery-zone.repository'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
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
import { MarketCycleResolver, UpcomingDeliverySlot } from '../../../domains/commerce/market-cycle.resolver'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { CheckoutMarketListDto } from '../dto/market-list.dto'
import { GetMarketListUseCase } from './get-market-list.use-case'
import { CreateCommerceOrderResponse } from './create-commerce-order.use-case'
import { CancelExpiredCommerceOrdersUseCase } from './cancel-expired-commerce-orders.use-case'

@Injectable()
export class CheckoutMarketListUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Inject(OFFERING_REPOSITORY)
    private readonly offeringRepo: OfferingRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    @Inject(COMMERCE_DELIVERY_ZONE_REPOSITORY)
    private readonly zoneRepo: CommerceDeliveryZoneRepository,
    private readonly getMarketListUseCase: GetMarketListUseCase,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly cancelExpiredUseCase?: CancelExpiredCommerceOrdersUseCase,
  ) {}

  async execute(
    userIdentifier: number | string,
    dto: CheckoutMarketListDto,
  ): Promise<CreateCommerceOrderResponse> {
    const resolvedUserId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!resolvedUserId) {
      throw new NotFoundException('User not found')
    }

    // 1. Idempotency Check
    const idempotencyKey = dto.idempotencyKey ? dto.idempotencyKey.trim() : null
    if (idempotencyKey) {
      const existingOrder = await this.orderRepo.findOrderByIdempotencyKey(idempotencyKey)
      if (existingOrder && existingOrder.status !== 'CANCELLED') {
        if (existingOrder.userId !== resolvedUserId) {
          throw new ConflictException('Idempotency key is already in use by another account')
        }
        return {
          message: 'Order already created (idempotent response). Awaiting payment.',
          order: this.mapToTenantOrderDetail(existingOrder),
          paymentRequired:
            existingOrder.paymentStatus === 'UNPAID' ||
            existingOrder.paymentStatus === 'INITIATED',
        }
      }
    }

    // 2. Load authoritative Market List (automatically performs any post-cutoff rollovers & price-drop updates)
    const marketList = await this.getMarketListUseCase.execute(resolvedUserId)
    if (!marketList.items || marketList.items.length === 0) {
      throw new BadRequestException('Your Market List is empty')
    }

    // 2b. Supersede any stale unpaid Market List orders for this user so retries/reboots never leave duplicates
    if (this.prisma && this.cancelExpiredUseCase) {
      const staleUnpaid = await this.prisma.upward_commerce_order.findMany({
        where: {
          userId: resolvedUserId,
          status: 'PENDING',
          paymentStatus: { in: ['UNPAID', 'INITIATED'] },
          orderNumber: { startsWith: 'UPW-MKT-' },
        },
        select: { id: true },
      })
      for (const stale of staleUnpaid) {
        await this.cancelExpiredUseCase
          .execute(stale.id, 'Superseded by a newer Market List checkout attempt')
          .catch(() => {})
      }
    }

    // 3. Validate delivery zone, resolve delivery fee, and resolve per-estate delivery cycle
    let zoneDeliveryFeeKobo = 0n
    let resolvedEstateSlot: UpcomingDeliverySlot | null = null
    if (dto.deliveryZoneTag) {
      const zone = await this.zoneRepo.findByTag(dto.deliveryZoneTag.trim().toUpperCase())
      if (zone) {
        if (!zone.isDelivering) {
          throw new BadRequestException(
            zone.pauseReason || `Delivery is temporarily suspended in ${zone.name}`,
          )
        }
        zoneDeliveryFeeKobo = zone.deliveryFeeKobo
        if (
          (zone.scheduledDeliveryDates && zone.scheduledDeliveryDates.length > 0) ||
          (zone.deliveryDaysOfMonth && zone.deliveryDaysOfMonth.length > 0)
        ) {
          const slots = MarketCycleResolver.resolveUpcomingSlots({
            deliveryDaysOfMonth: zone.deliveryDaysOfMonth,
            scheduledDeliveryDates: zone.scheduledDeliveryDates,
            cutoffHoursBeforeDelivery: zone.cutoffHoursBeforeDelivery ?? 72,
          })
          const preferred = dto.preferredCycleKey?.trim()
          resolvedEstateSlot =
            (preferred ? slots.find((s) => s.cycleKey === preferred) : null) ?? slots[0] ?? null
        }
      }
    }

    const priceableItems: PriceableItemInput[] = []
    let voucherEligibleSubtotalKobo = 0n

    for (const [i, listItem] of marketList.items.entries()) {
      const offering = await this.offeringRepo.findOfferingById(listItem.offeringId)
      if (!offering || !offering.id) {
        throw new NotFoundException(`Offering '${listItem.title}' is no longer available`)
      }

      const lineTotalKobo = BigInt(listItem.lineTotalKobo)
      const lockedUnitKobo = BigInt(listItem.lockedUnitPriceKobo)
      if (offering.voucherEligible && lineTotalKobo > 0n) {
        voucherEligibleSubtotalKobo += lineTotalKobo
      }

      const priceableOffering: PriceableOffering = {
        id: offering.id,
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
        imageUrl: listItem.imageUrl ?? null,
        media: offering.media?.map((m) => ({ mediaUrl: m.mediaUrl!, isPrimary: m.isPrimary })),
        vendor: offering.vendor,
      }

      const deliveryValidation = DeliveryZoneResolver.validateOfferingDelivery(
        priceableOffering,
        dto.deliveryAddress,
        dto.deliveryZoneTag,
      )
      if (!deliveryValidation.isDeliverable) {
        throw new BadRequestException(deliveryValidation.reason)
      }

      priceableItems.push({
        offering: priceableOffering,
        quantity: listItem.quantity,
        deliveryFeeKobo: i > 0 ? 0n : zoneDeliveryFeeKobo,
        overrideUnitPriceKobo: lockedUnitKobo,
        overrideTotalPriceKobo: lineTotalKobo,
        priceLockMetadata: {
          cycleKey: resolvedEstateSlot?.cycleKey || listItem.cycleKey,
          cycleDeliveryAt: resolvedEstateSlot
            ? resolvedEstateSlot.deliveryAt.toISOString()
            : listItem.cycleDeliveryAt,
          lockedQuantity: listItem.lockedQuantity,
          overflowQuantity: listItem.overflowQuantity,
          lockedUnitPriceKobo: listItem.lockedUnitPriceKobo,
          currentUnitPriceKobo: listItem.currentUnitPriceKobo,
          savingsKobo: listItem.savingsKobo,
          packSize: listItem.packSize ?? null,
        },
      })
    }

    // 4. Authoritative opt-in voucher calculation (stackable: 1 × ₦5k order ticket + pooled Voucher Wallet)
    let orderVoucherDiscountKobo = 0n
    let walletVoucherDiscountKobo = 0n
    if (voucherEligibleSubtotalKobo > 0n && this.voucherRepo) {
      if (dto.applyOrderVoucher === true) {
        const eligibleTicket = await this.voucherRepo.findNextEligibleOrderVoucher(
          resolvedUserId,
          voucherEligibleSubtotalKobo,
        )
        if (eligibleTicket) {
          orderVoucherDiscountKobo =
            eligibleTicket.amountKobo > voucherEligibleSubtotalKobo
              ? voucherEligibleSubtotalKobo
              : eligibleTicket.amountKobo
        }
      }

      const remainingEligibleForWallet =
        voucherEligibleSubtotalKobo > orderVoucherDiscountKobo
          ? voucherEligibleSubtotalKobo - orderVoucherDiscountKobo
          : 0n

      if (dto.applyVoucher === true && remainingEligibleForWallet > 0n) {
        const availableVoucherKobo = await this.voucherRepo.getAvailableBalanceKobo(resolvedUserId)
        if (availableVoucherKobo > 0n) {
          walletVoucherDiscountKobo =
            availableVoucherKobo >= remainingEligibleForWallet
              ? remainingEligibleForWallet
              : availableVoucherKobo
        }
      }
    }
    const discountKobo = orderVoucherDiscountKobo + walletVoucherDiscountKobo

    const pricing = CommercePricingEngine.calculateOrderPricing({
      items: priceableItems,
      totalDiscountKobo: discountKobo,
    })

    // 5. Generate orderNumber
    const now = new Date()
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
    const randomHex = randomBytes(3).toString('hex').toUpperCase()
    const orderNumber = `UPW-MKT-${yearMonth}-${randomHex}`

    const scheduledDeliveryAt = marketList.activeCycle
      ? new Date(marketList.activeCycle.deliveryAt)
      : undefined
    const deliveryCycleKey = marketList.activeCycle?.cycleKey

    const createOrderData: CreateOrderData = {
      userId: resolvedUserId,
      orderNumber,
      currency: pricing.currency,
      itemsSubtotalKobo: pricing.itemsSubtotalKobo,
      deliveryFeeKobo: pricing.deliveryFeeKobo,
      taxKobo: pricing.taxKobo,
      discountKobo: pricing.discountKobo,
      totalAmountKobo: pricing.totalAmountKobo,
      idempotencyKey: idempotencyKey || undefined,
      recipientName: dto.recipientName.trim(),
      recipientPhone: dto.recipientPhone.trim(),
      deliveryAddress: dto.deliveryAddress.trim(),
      deliveryNotes: dto.deliveryNotes?.trim(),
      deliveryZoneTag: dto.deliveryZoneTag?.trim(),
      scheduledDeliveryAt,
      deliveryCycleKey,
      subOrders: pricing.subOrders.map((sub, idx) => ({
        vendorId: sub.vendorId,
        subOrderNumber: `${orderNumber}-V${idx + 1}`,
        subtotalKobo: sub.subtotalKobo,
        deliveryFeeKobo: sub.deliveryFeeKobo,
        allocatedDiscountKobo: sub.allocatedDiscountKobo,
        platformFeeKobo: sub.platformFeeKobo,
        vendorPayoutKobo: sub.vendorPayoutKobo,
        items: sub.items.map((it) => ({
          offeringId: it.offeringId,
          offeringType: it.offeringType,
          quantity: it.quantity,
          unitPriceKobo: it.unitPriceKobo,
          totalPriceKobo: it.totalPriceKobo,
          snapshotData: it.snapshotData,
        })),
      })),
    }

    const order: CommerceOrder = await this.orderRepo.createOrder(createOrderData)

    // 6. Reserve discrete ₦5k order ticket and/or pooled voucher wallet balance if applied
    if (pricing.discountKobo > 0n && this.voucherRepo && order.id) {
      let reservedOrderVoucherKobo = 0n
      if (orderVoucherDiscountKobo > 0n) {
        const ticketRes = await this.voucherRepo.reserveOrderVoucherForOrder({
          userId: resolvedUserId,
          orderId: order.id,
          eligibleSubtotalKobo: voucherEligibleSubtotalKobo,
        })
        reservedOrderVoucherKobo = ticketRes.reservedKobo
      }

      let reservedWalletVoucherKobo = 0n
      if (walletVoucherDiscountKobo > 0n) {
        const walletRes = await this.voucherRepo.reserveVoucherForOrder({
          userId: resolvedUserId,
          orderId: order.id,
          maxAmountKobo: walletVoucherDiscountKobo,
          idempotencyKey: `ORDER_RESERVE:${order.id}`,
          reason: `Voucher applied to Market List order #${order.orderNumber}`,
        })
        reservedWalletVoucherKobo = walletRes.reservedKobo
      }

      const totalReservedKobo = reservedOrderVoucherKobo + reservedWalletVoucherKobo
      if (totalReservedKobo < pricing.discountKobo) {
        if (reservedOrderVoucherKobo > 0n) {
          await this.voucherRepo.releaseReservedOrderVoucherForOrder(order.id)
        }
        if (reservedWalletVoucherKobo > 0n) {
          await this.voucherRepo.releaseReservedVoucherForOrder(
            order.id,
            'Released due to concurrent voucher balance change during checkout',
          )
        }
        await this.orderRepo.releaseInventory(
          order.id,
          'Cancelled due to concurrent voucher balance change',
        )
        await this.orderRepo.updateOrderStatus(order.id, 'CANCELLED')
        throw new ConflictException(
          'Your voucher balance changed while placing this order. Please refresh and try again.',
        )
      }

      // 100% voucher-covered order: confirm immediately AND clear Market List
      if (pricing.totalAmountKobo === 0n) {
        const voucherRef = `VOUCHER_${order.orderNumber}`
        await this.orderRepo.confirmOrderPayment({
          orderId: order.id,
          paymentReference: voucherRef,
          channel: 'voucher',
          paidAt: new Date(),
        })
        if (reservedOrderVoucherKobo > 0n) {
          await this.voucherRepo.redeemReservedOrderVoucherForOrder(order.id)
        }
        if (reservedWalletVoucherKobo > 0n) {
          await this.voucherRepo.redeemReservedVoucherForOrder(order.id)
        }
        await this.marketListRepo.clearByUserId(resolvedUserId)
        const confirmedOrder = (await this.orderRepo.findOrderById(order.id)) || order
        return {
          message: 'Market List order confirmed and paid in full using your Upward voucher.',
          order: this.mapToTenantOrderDetail(confirmedOrder),
          paymentRequired: false,
        }
      }
    }

    // Note: For Paystack orders, Market List is cleared in ConfirmCommercePaymentUseCase once payment is verified!
    return {
      message: 'Market List order created. Complete payment to lock your delivery slot.',
      order: this.mapToTenantOrderDetail(order),
      paymentRequired: true,
    }
  }

  private mapToTenantOrderDetail(order: CommerceOrder): any {
    return {
      id: order.id!,
      uuid: order.uuid,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      currency: order.currency,
      itemsSubtotalKobo: order.itemsSubtotalKobo.toString(),
      deliveryFeeKobo: order.deliveryFeeKobo.toString(),
      taxKobo: order.taxKobo.toString(),
      discountKobo: order.discountKobo.toString(),
      totalAmountKobo: order.totalAmountKobo.toString(),
      recipientName: order.recipientName,
      recipientPhone: order.recipientPhone,
      deliveryAddress: order.deliveryAddress,
      deliveryNotes: order.deliveryNotes,
      scheduledDeliveryAt: order.scheduledDeliveryAt,
      deliveryCycleKey: order.deliveryCycleKey,
      createdAt: order.createdAt || new Date(),
      subOrders: (order.subOrders || []).map((sub) => ({
        uuid: sub.uuid,
        subOrderNumber: sub.subOrderNumber,
        customerStatus: sub.customerStatus,
        subtotalKobo: sub.subtotalKobo.toString(),
        deliveryFeeKobo: sub.deliveryFeeKobo.toString(),
        allocatedDiscountKobo: sub.allocatedDiscountKobo.toString(),
        vendor: {
          id: sub.vendor?.id || sub.vendorId,
          uuid: sub.vendor?.uuid || '',
          name: sub.vendor?.name || 'Vendor',
          slug: sub.vendor?.slug || '',
          logoUrl: sub.vendor?.logoUrl,
          rating: sub.vendor?.rating ?? 5.0,
        },
        items: (sub.items || []).map((it) => ({
          uuid: it.uuid,
          offeringId: it.offeringId,
          offeringType: it.offeringType,
          quantity: it.quantity,
          unitPriceKobo: it.unitPriceKobo.toString(),
          totalPriceKobo: it.totalPriceKobo.toString(),
          snapshotData: it.snapshotData,
        })),
        fulfilmentEvents: (sub.fulfilmentEvents || [])
          .filter((ev) => ev.isCustomerVisible)
          .map((ev) => ({
            uuid: ev.uuid,
            status: ev.status,
            title: ev.title,
            description: ev.description,
            createdAt: ev.createdAt || new Date(),
          })),
      })),
    }
  }
}
