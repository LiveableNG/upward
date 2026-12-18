import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  COMMERCE_DELIVERY_ZONE_REPOSITORY,
  CommerceDeliveryZoneRepository,
} from '../../../domains/commerce/commerce-delivery-zone.repository'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import { MarketCycleResolver } from '../../../domains/commerce/market-cycle.resolver'
import {
  OFFERING_REPOSITORY,
  OfferingRepository,
} from '../../../domains/goals/offering.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { AddMarketListItemDto } from '../dto/market-list.dto'
import { GetMarketListUseCase, MarketListResponseDto } from './get-market-list.use-case'

@Injectable()
export class AddToMarketListUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(OFFERING_REPOSITORY)
    private readonly offeringRepo: OfferingRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly getMarketListUseCase: GetMarketListUseCase,
    @Optional()
    @Inject(COMMERCE_DELIVERY_ZONE_REPOSITORY)
    private readonly zoneRepo?: CommerceDeliveryZoneRepository,
  ) {}

  async execute(
    userIdentifier: number | string,
    dto: AddMarketListItemDto,
  ): Promise<MarketListResponseDto> {
    const userId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!userId) {
      throw new NotFoundException('User not found')
    }

    const offering = dto.offeringUuid
      ? await this.offeringRepo.findOfferingByUuid(dto.offeringUuid)
      : dto.offeringId
        ? await this.offeringRepo.findOfferingById(dto.offeringId)
        : null

    if (!offering || !offering.id) {
      throw new NotFoundException('Offering not found')
    }

    if (offering.status !== 'PUBLISHED') {
      throw new BadRequestException('This item is currently unavailable')
    }

    if (!offering.inStock) {
      throw new BadRequestException('This item is currently out of stock')
    }

    // Strict eligibility check: only Market List-enabled items (not PACKAGE / SERVICE / standard items)
    const isMarketListEligible =
      Boolean(offering.supportsMarketList) ||
      (offering.vendor?.fulfillmentMode === 'SCHEDULED_CYCLE' &&
        offering.type !== 'PACKAGE' &&
        offering.type !== 'SERVICE')

    if (!isMarketListEligible || offering.type === 'PACKAGE' || offering.type === 'SERVICE') {
      throw new BadRequestException(
        'This item cannot be added to your Market List. Please use direct checkout or request a quote.',
      )
    }

    if (!offering.price || offering.price <= 0) {
      throw new BadRequestException('This item does not have a valid fixed price')
    }

    if (!offering.vendorId || !offering.vendor) {
      throw new BadRequestException('This item is missing a verified partner vendor')
    }

    const qtyToAdd = Math.max(1, Math.floor(dto.quantity ?? 1))
    const now = new Date()
    const currentPriceKobo = BigInt(Math.round(Number(offering.price) * 100))

    let deliveryDaysOfMonth = offering.vendor.deliveryDaysOfMonth
    let scheduledDeliveryDates: string[] | undefined
    let cutoffHoursBeforeDelivery = offering.vendor.cutoffHoursBeforeDelivery
    if (dto.deliveryZoneTag && this.zoneRepo) {
      const zone = await this.zoneRepo.findByTag(dto.deliveryZoneTag.trim().toUpperCase())
      if (
        zone &&
        ((zone.scheduledDeliveryDates && zone.scheduledDeliveryDates.length > 0) ||
          (zone.deliveryDaysOfMonth && zone.deliveryDaysOfMonth.length > 0))
      ) {
        deliveryDaysOfMonth = zone.deliveryDaysOfMonth
        scheduledDeliveryDates = zone.scheduledDeliveryDates
        cutoffHoursBeforeDelivery = zone.cutoffHoursBeforeDelivery ?? 72
      }
    }

    const upcomingSlots = MarketCycleResolver.resolveUpcomingSlots({
      deliveryDaysOfMonth,
      scheduledDeliveryDates,
      cutoffHoursBeforeDelivery,
      now,
    })
    const chosenSlot =
      (dto.preferredCycleKey
        ? upcomingSlots.find((s) => s.cycleKey === dto.preferredCycleKey?.trim())
        : null) || upcomingSlots[0]

    const fallbackCycle = MarketCycleResolver.resolveActiveCycle({
      deliveryDaysOfMonth,
      scheduledDeliveryDates,
      cutoffHoursBeforeDelivery,
      now,
    })

    const activeCycle = chosenSlot
      ? {
          cycleKey: chosenSlot.cycleKey,
          deliveryAt: chosenSlot.deliveryAt,
          cutoffAt: chosenSlot.cutoffAt,
        }
      : fallbackCycle

    const existing = await this.marketListRepo.findByUserAndOffering(userId, offering.id)

    if (!existing || existing.cycleCutoffAt.getTime() <= now.getTime()) {
      // Fresh item (or expired cycle rollover on re-add)
      const prevPrice =
        existing && existing.lockedUnitPriceKobo !== currentPriceKobo
          ? existing.lockedUnitPriceKobo
          : null
      const direction =
        prevPrice !== null
          ? currentPriceKobo > prevPrice
            ? 'UP'
            : 'DOWN'
          : null
      const nextQty = existing ? existing.quantity + qtyToAdd : qtyToAdd

      await this.marketListRepo.upsertItem({
        userId,
        offeringId: offering.id,
        vendorId: offering.vendorId,
        quantity: nextQty,
        lockedQuantity: nextQty,
        lockedUnitPriceKobo: currentPriceKobo,
        previousUnitPriceKobo: prevPrice,
        priceChangeDirection: direction,
        priceChangedAt: prevPrice !== null ? now : null,
        cycleKey: activeCycle.cycleKey,
        cycleDeliveryAt: activeCycle.deliveryAt,
        cycleCutoffAt: activeCycle.cutoffAt,
        deliveryZoneTag: dto.deliveryZoneTag?.trim().toUpperCase() || null,
      })
    } else {
      // Item already exists in the current active cycle:
      // - If catalog price dropped -> lower locked price for all units & expand lockedQuantity
      // - If catalog price is unchanged -> expand lockedQuantity to match new quantity
      // - If catalog price increased -> KEEP original lockedQuantity at lockedUnitPriceKobo; extra units pay current catalog price!
      const newQuantity = existing.quantity + qtyToAdd

      if (currentPriceKobo < existing.lockedUnitPriceKobo) {
        await this.marketListRepo.updateItem(existing.id, {
          quantity: newQuantity,
          lockedQuantity: newQuantity,
          previousUnitPriceKobo: existing.lockedUnitPriceKobo,
          lockedUnitPriceKobo: currentPriceKobo,
          priceChangeDirection: 'DOWN',
          priceChangedAt: now,
        })
      } else if (currentPriceKobo === existing.lockedUnitPriceKobo) {
        await this.marketListRepo.updateItem(existing.id, {
          quantity: newQuantity,
          lockedQuantity: newQuantity,
        })
      } else {
        // Price rose: preserve original lockedQuantity only!
        await this.marketListRepo.updateItem(existing.id, {
          quantity: newQuantity,
          lockedQuantity: existing.lockedQuantity,
        })
      }
    }

    return this.getMarketListUseCase.execute(userId)
  }
}
