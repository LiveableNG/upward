import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import {
  MARKET_LIST_REPOSITORY,
  MarketListItemRecord,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import {
  MarketCycleResolver,
  MarketListItemPriceStatus,
} from '../../../domains/commerce/market-cycle.resolver'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'

export interface MarketListItemView {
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
  priceStatus: MarketListItemPriceStatus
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

export interface MarketListResponseDto {
  items: MarketListItemView[]
  totalCount: number
  subtotalKobo: string
  catalogSubtotalKobo: string
  totalSavingsKobo: string
  voucherEligibleSubtotalKobo: string
  availableVoucherKobo: string
  hasPriceIncreasesAfterCutoff: boolean
  hasPriceDrops: boolean
  hasLockedSavings: boolean
  activeCycle: {
    cycleKey: string
    deliveryAt: string
    cutoffAt: string
    nextCycleKey: string
    nextDeliveryAt: string
    cutoffHoursBeforeDelivery: number
    deliveryDaysOfMonth: number[]
    scheduleNote: string | null
  } | null
}

@Injectable()
export class GetMarketListUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
  ) {}

  async execute(userIdentifier: number | string): Promise<MarketListResponseDto> {
    const userId = await this.resolveUserId(userIdentifier)
    const now = new Date()
    const rawItems = await this.marketListRepo.findByUserId(userId)

    const views: MarketListItemView[] = []
    let totalCount = 0
    let subtotalKobo = 0n
    let catalogSubtotalKobo = 0n
    let totalSavingsKobo = 0n
    let voucherEligibleSubtotalKobo = 0n
    let hasPriceIncreasesAfterCutoff = false
    let hasPriceDrops = false
    let hasLockedSavings = false

    let primaryCycle: MarketListResponseDto['activeCycle'] = null

    for (let item of rawItems) {
      const offering = item.offering
      if (!offering || offering.status !== 'PUBLISHED' || offering.price == null || offering.price <= 0) {
        continue
      }

      const vendor = item.vendor || offering.vendor
      const currentCatalogUnitPriceKobo = BigInt(Math.round(Number(offering.price) * 100))

      // Lazy rollover if item's cycle cutoff has passed
      if (item.cycleCutoffAt.getTime() <= now.getTime()) {
        const nextCycle = MarketCycleResolver.resolveActiveCycle({
          deliveryDaysOfMonth: vendor?.deliveryDaysOfMonth,
          cutoffHoursBeforeDelivery: vendor?.cutoffHoursBeforeDelivery,
          now,
        })

        const priceChanged = currentCatalogUnitPriceKobo !== item.lockedUnitPriceKobo
        const direction = priceChanged
          ? currentCatalogUnitPriceKobo > item.lockedUnitPriceKobo
            ? 'UP'
            : 'DOWN'
          : null

        item = await this.marketListRepo.updateItem(item.id, {
          lockedQuantity: item.quantity,
          previousUnitPriceKobo: priceChanged ? item.lockedUnitPriceKobo : item.previousUnitPriceKobo ?? null,
          lockedUnitPriceKobo: currentCatalogUnitPriceKobo,
          priceChangeDirection: priceChanged ? direction : null,
          priceChangedAt: priceChanged ? now : null,
          cycleKey: nextCycle.cycleKey,
          cycleDeliveryAt: nextCycle.deliveryAt,
          cycleCutoffAt: nextCycle.cutoffAt,
          lastReminderTier: null,
        })
      }

      // Compute pricing within the active cycle
      const pricing = MarketCycleResolver.calculateItemPricing({
        quantity: item.quantity,
        lockedQuantity: item.lockedQuantity,
        lockedUnitPriceKobo: item.lockedUnitPriceKobo,
        currentCatalogUnitPriceKobo,
        previousUnitPriceKobo: item.previousUnitPriceKobo,
        priceChangeDirection: item.priceChangeDirection,
        cycleCutoffAt: item.cycleCutoffAt,
        now,
      })

      // If catalog price dropped below locked price during active cycle, persist the drop so user keeps it!
      if (pricing.shouldDropLockedPriceToKobo !== null) {
        item = await this.marketListRepo.updateItem(item.id, {
          previousUnitPriceKobo: item.lockedUnitPriceKobo,
          lockedUnitPriceKobo: pricing.shouldDropLockedPriceToKobo,
          lockedQuantity: item.quantity,
          priceChangeDirection: 'DOWN',
          priceChangedAt: now,
        })
      }

      if (pricing.priceStatus === 'PRICE_UPDATED_AFTER_CUTOFF') {
        hasPriceIncreasesAfterCutoff = true
      } else if (pricing.priceStatus === 'PRICE_DROPPED') {
        hasPriceDrops = true
      } else if (pricing.priceStatus === 'LOCKED_PROTECTED') {
        hasLockedSavings = true
      }

      totalCount += item.quantity
      subtotalKobo += pricing.lineTotalKobo
      catalogSubtotalKobo += pricing.catalogLineTotalKobo
      totalSavingsKobo += pricing.savingsKobo
      if (offering.voucherEligible) {
        voucherEligibleSubtotalKobo += pricing.lineTotalKobo
      }

      if (!primaryCycle) {
        const resolved = MarketCycleResolver.resolveActiveCycle({
          deliveryDaysOfMonth: vendor?.deliveryDaysOfMonth,
          cutoffHoursBeforeDelivery: vendor?.cutoffHoursBeforeDelivery,
          now,
        })
        primaryCycle = {
          cycleKey: item.cycleKey,
          deliveryAt: item.cycleDeliveryAt.toISOString(),
          cutoffAt: item.cycleCutoffAt.toISOString(),
          nextCycleKey: resolved.nextCycleKey,
          nextDeliveryAt: resolved.nextDeliveryAt.toISOString(),
          cutoffHoursBeforeDelivery: resolved.cutoffHoursBeforeDelivery,
          deliveryDaysOfMonth: resolved.deliveryDaysOfMonth,
          scheduleNote: vendor?.deliveryScheduleNote ?? null,
        }
      }

      const primaryImg =
        offering.media?.find((m: any) => m.isPrimary)?.mediaUrl ||
        offering.media?.[0]?.mediaUrl ||
        offering.promoCoverImage ||
        null

      views.push({
        id: item.id,
        uuid: item.uuid,
        offeringId: item.offeringId,
        offeringUuid: offering.uuid,
        title: offering.title,
        subtitle: offering.subtitle ?? null,
        packSize: offering.packSize ?? null,
        subcategory: offering.subcategory ?? null,
        imageUrl: primaryImg,
        currency: offering.currency || 'NGN',
        quantity: item.quantity,
        lockedQuantity: pricing.effectiveLockedQuantity,
        overflowQuantity: pricing.overflowQuantity,
        lockedUnitPriceKobo: pricing.effectiveLockedUnitPriceKobo.toString(),
        currentUnitPriceKobo: currentCatalogUnitPriceKobo.toString(),
        previousUnitPriceKobo: item.previousUnitPriceKobo ? item.previousUnitPriceKobo.toString() : null,
        lineTotalKobo: pricing.lineTotalKobo.toString(),
        catalogLineTotalKobo: pricing.catalogLineTotalKobo.toString(),
        savingsKobo: pricing.savingsKobo.toString(),
        priceStatus: pricing.priceStatus,
        priceChangeDirection: item.priceChangeDirection ?? null,
        priceChangedAt: item.priceChangedAt ? item.priceChangedAt.toISOString() : null,
        cycleKey: item.cycleKey,
        cycleDeliveryAt: item.cycleDeliveryAt.toISOString(),
        cycleCutoffAt: item.cycleCutoffAt.toISOString(),
        voucherEligible: Boolean(offering.voucherEligible),
        inStock: Boolean(offering.inStock),
        deliveryAvailable: Boolean(offering.deliveryAvailable),
        deliveryCoverageType: offering.deliveryCoverageType,
        deliveryZones: offering.deliveryZones || [],
        vendorId: item.vendorId,
        vendorName: vendor?.name || 'Upward Partner',
        vendorSlug: vendor?.slug || '',
        vendorDefaultCoverage: vendor?.defaultDeliveryCoverage,
        vendorDefaultZones: vendor?.defaultDeliveryZones || [],
        vendorDeliveryDaysOfMonth: vendor?.deliveryDaysOfMonth || [17, 30],
        vendorCutoffHours: vendor?.cutoffHoursBeforeDelivery ?? 72,
        vendorDeliveryScheduleNote: vendor?.deliveryScheduleNote ?? null,
      })
    }

    let availableVoucherKobo = 0n
    if (this.voucherRepo) {
      availableVoucherKobo = await this.voucherRepo.getAvailableBalanceKobo(userId)
    }

    return {
      items: views,
      totalCount,
      subtotalKobo: subtotalKobo.toString(),
      catalogSubtotalKobo: catalogSubtotalKobo.toString(),
      totalSavingsKobo: totalSavingsKobo.toString(),
      voucherEligibleSubtotalKobo: voucherEligibleSubtotalKobo.toString(),
      availableVoucherKobo: availableVoucherKobo.toString(),
      hasPriceIncreasesAfterCutoff,
      hasPriceDrops,
      hasLockedSavings,
      activeCycle: primaryCycle,
    }
  }

  private async resolveUserId(userIdentifier: number | string): Promise<number> {
    if (typeof userIdentifier === 'number') return userIdentifier
    const user = await this.userRepo.findByUuid(userIdentifier)
    if (!user?.id) throw new NotFoundException('User not found')
    return user.id
  }
}
