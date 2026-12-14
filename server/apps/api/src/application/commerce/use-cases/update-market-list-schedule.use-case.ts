import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import {
  COMMERCE_DELIVERY_ZONE_REPOSITORY,
  CommerceDeliveryZoneRepository,
} from '../../../domains/commerce/commerce-delivery-zone.repository'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import { MarketCycleResolver } from '../../../domains/commerce/market-cycle.resolver'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { UpdateMarketListScheduleDto } from '../dto/market-list.dto'
import { GetMarketListUseCase, MarketListResponseDto } from './get-market-list.use-case'

@Injectable()
export class UpdateMarketListScheduleUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly prisma: PrismaService,
    private readonly getMarketListUseCase: GetMarketListUseCase,
    @Optional()
    @Inject(COMMERCE_DELIVERY_ZONE_REPOSITORY)
    private readonly zoneRepo?: CommerceDeliveryZoneRepository,
  ) {}

  async execute(
    userIdentifier: number | string,
    dto: UpdateMarketListScheduleDto,
  ): Promise<MarketListResponseDto> {
    const userId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!userId) {
      throw new NotFoundException('User not found')
    }

    const items = await this.marketListRepo.findByUserId(userId)
    if (items.length === 0) {
      return this.getMarketListUseCase.execute(userId)
    }

    let deliveryDaysOfMonth: number[] | undefined
    let scheduledDeliveryDates: string[] | undefined
    let cutoffHoursBeforeDelivery: number | undefined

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

    if (!deliveryDaysOfMonth && !scheduledDeliveryDates) {
      const firstVendor = items[0]?.vendor || items[0]?.offering?.vendor
      deliveryDaysOfMonth = firstVendor?.deliveryDaysOfMonth
      cutoffHoursBeforeDelivery = firstVendor?.cutoffHoursBeforeDelivery ?? 72
    }

    const slots = MarketCycleResolver.resolveUpcomingSlots({
      deliveryDaysOfMonth,
      scheduledDeliveryDates,
      cutoffHoursBeforeDelivery,
    })

    const targetSlot =
      slots.find((s) => s.cycleKey === dto.preferredCycleKey.trim()) || slots[0]

    if (targetSlot) {
      const normalizedZoneTag = dto.deliveryZoneTag?.trim().toUpperCase()
      await this.prisma.upward_market_list_item.updateMany({
        where: { userId },
        data: {
          cycleKey: targetSlot.cycleKey,
          cycleDeliveryAt: targetSlot.deliveryAt,
          cycleCutoffAt: targetSlot.cutoffAt,
          ...(normalizedZoneTag ? { deliveryZoneTag: normalizedZoneTag } : {}),
          // Reset reminder tracking so the user receives timely reminders for the newly chosen date
          lastReminderTier: null,
          lastReminderSentAt: null,
        },
      })
    }

    return this.getMarketListUseCase.execute(userId)
  }
}
