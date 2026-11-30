import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import { MarketCycleResolver } from '../../../domains/commerce/market-cycle.resolver'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { GetMarketListUseCase, MarketListResponseDto } from './get-market-list.use-case'

@Injectable()
export class UpdateMarketListItemUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly getMarketListUseCase: GetMarketListUseCase,
  ) {}

  async execute(
    userIdentifier: number | string,
    offeringId: number,
    quantity: number,
  ): Promise<MarketListResponseDto> {
    const userId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!userId) throw new NotFoundException('User not found')

    if (quantity <= 0) {
      await this.marketListRepo.removeByUserAndOffering(userId, offeringId)
      return this.getMarketListUseCase.execute(userId)
    }

    const existing = await this.marketListRepo.findByUserAndOffering(userId, offeringId)
    if (!existing) {
      throw new NotFoundException('Item not found in your Market List')
    }

    const now = new Date()
    const currentPriceKobo = existing.offering?.price
      ? BigInt(Math.round(Number(existing.offering.price) * 100))
      : existing.lockedUnitPriceKobo

    // If cycle already expired, roll over first
    if (existing.cycleCutoffAt.getTime() <= now.getTime()) {
      const nextCycle = MarketCycleResolver.resolveActiveCycle({
        deliveryDaysOfMonth: existing.vendor?.deliveryDaysOfMonth,
        cutoffHoursBeforeDelivery: existing.vendor?.cutoffHoursBeforeDelivery,
        now,
      })
      await this.marketListRepo.updateItem(existing.id, {
        quantity,
        lockedQuantity: quantity,
        previousUnitPriceKobo:
          currentPriceKobo !== existing.lockedUnitPriceKobo ? existing.lockedUnitPriceKobo : null,
        lockedUnitPriceKobo: currentPriceKobo,
        priceChangeDirection:
          currentPriceKobo > existing.lockedUnitPriceKobo
            ? 'UP'
            : currentPriceKobo < existing.lockedUnitPriceKobo
              ? 'DOWN'
              : null,
        priceChangedAt: currentPriceKobo !== existing.lockedUnitPriceKobo ? now : null,
        cycleKey: nextCycle.cycleKey,
        cycleDeliveryAt: nextCycle.deliveryAt,
        cycleCutoffAt: nextCycle.cutoffAt,
      })
    } else if (currentPriceKobo < existing.lockedUnitPriceKobo) {
      // Price dropped: lower locked price for all units
      await this.marketListRepo.updateItem(existing.id, {
        quantity,
        lockedQuantity: quantity,
        previousUnitPriceKobo: existing.lockedUnitPriceKobo,
        lockedUnitPriceKobo: currentPriceKobo,
        priceChangeDirection: 'DOWN',
        priceChangedAt: now,
      })
    } else if (currentPriceKobo === existing.lockedUnitPriceKobo) {
      // Unchanged price: lock full new quantity
      await this.marketListRepo.updateItem(existing.id, {
        quantity,
        lockedQuantity: quantity,
      })
    } else {
      // Price increased: keep lockedQuantity capped at original lockedQuantity (and <= new quantity)
      const nextLockedQty = Math.min(existing.lockedQuantity, quantity)
      await this.marketListRepo.updateItem(existing.id, {
        quantity,
        lockedQuantity: nextLockedQty,
      })
    }

    return this.getMarketListUseCase.execute(userId)
  }
}
