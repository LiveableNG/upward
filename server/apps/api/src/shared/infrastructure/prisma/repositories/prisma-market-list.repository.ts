import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import {
  MarketListItemRecord,
  MarketListRepository,
  UpsertMarketListItemInput,
} from '../../../../domains/commerce/market-list.repository'

const ITEM_INCLUDE = {
  offering: {
    include: {
      media: { orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }] },
      vendor: true,
    },
  },
  vendor: true,
}

@Injectable()
export class PrismaMarketListRepository implements MarketListRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapRecord(r: any): MarketListItemRecord {
    return {
      id: r.id,
      uuid: r.uuid,
      userId: r.userId,
      offeringId: r.offeringId,
      vendorId: r.vendorId,
      quantity: r.quantity,
      lockedQuantity: r.lockedQuantity,
      lockedUnitPriceKobo: BigInt(r.lockedUnitPriceKobo),
      previousUnitPriceKobo:
        r.previousUnitPriceKobo != null ? BigInt(r.previousUnitPriceKobo) : null,
      priceChangeDirection: r.priceChangeDirection ?? null,
      priceChangedAt: r.priceChangedAt ?? null,
      cycleKey: r.cycleKey,
      cycleDeliveryAt: r.cycleDeliveryAt,
      cycleCutoffAt: r.cycleCutoffAt,
      deliveryZoneTag: r.deliveryZoneTag ?? null,
      lastReminderSentAt: r.lastReminderSentAt ?? null,
      lastReminderTier: r.lastReminderTier ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      offering: r.offering,
      vendor: r.vendor,
      user: r.user,
    }
  }

  async findByUserId(userId: number): Promise<MarketListItemRecord[]> {
    const rows = await this.prisma.upward_market_list_item.findMany({
      where: { userId },
      include: ITEM_INCLUDE,
      orderBy: [{ createdAt: 'asc' }],
    })
    return rows.map((r) => this.mapRecord(r))
  }

  async findByUserAndOffering(
    userId: number,
    offeringId: number,
  ): Promise<MarketListItemRecord | null> {
    const row = await this.prisma.upward_market_list_item.findUnique({
      where: { userId_offeringId: { userId, offeringId } },
      include: ITEM_INCLUDE,
    })
    return row ? this.mapRecord(row) : null
  }

  async findByOfferingId(offeringId: number): Promise<MarketListItemRecord[]> {
    const rows = await this.prisma.upward_market_list_item.findMany({
      where: { offeringId },
      include: {
        ...ITEM_INCLUDE,
        user: {
          select: {
            id: true,
            uuid: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
      },
    })
    return rows.map((r) => this.mapRecord(r))
  }

  async findAllExpired(now: Date): Promise<MarketListItemRecord[]> {
    const rows = await this.prisma.upward_market_list_item.findMany({
      where: { cycleCutoffAt: { lte: now } },
      include: {
        ...ITEM_INCLUDE,
        user: {
          select: {
            id: true,
            uuid: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
      },
    })
    return rows.map((r) => this.mapRecord(r))
  }

  async findAllActive(): Promise<MarketListItemRecord[]> {
    const rows = await this.prisma.upward_market_list_item.findMany({
      include: {
        ...ITEM_INCLUDE,
        user: {
          select: {
            id: true,
            uuid: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }],
    })
    return rows.map((r) => this.mapRecord(r))
  }

  async upsertItem(input: UpsertMarketListItemInput): Promise<MarketListItemRecord> {
    const row = await this.prisma.upward_market_list_item.upsert({
      where: {
        userId_offeringId: {
          userId: input.userId,
          offeringId: input.offeringId,
        },
      },
      create: {
        userId: input.userId,
        offeringId: input.offeringId,
        vendorId: input.vendorId,
        quantity: input.quantity,
        lockedQuantity: input.lockedQuantity,
        lockedUnitPriceKobo: input.lockedUnitPriceKobo,
        previousUnitPriceKobo: input.previousUnitPriceKobo ?? null,
        priceChangeDirection: input.priceChangeDirection ?? null,
        priceChangedAt: input.priceChangedAt ?? null,
        cycleKey: input.cycleKey,
        cycleDeliveryAt: input.cycleDeliveryAt,
        cycleCutoffAt: input.cycleCutoffAt,
        deliveryZoneTag: input.deliveryZoneTag ?? null,
      },
      update: {
        quantity: input.quantity,
        lockedQuantity: input.lockedQuantity,
        lockedUnitPriceKobo: input.lockedUnitPriceKobo,
        previousUnitPriceKobo: input.previousUnitPriceKobo ?? null,
        priceChangeDirection: input.priceChangeDirection ?? null,
        priceChangedAt: input.priceChangedAt ?? null,
        cycleKey: input.cycleKey,
        cycleDeliveryAt: input.cycleDeliveryAt,
        cycleCutoffAt: input.cycleCutoffAt,
        ...(input.deliveryZoneTag !== undefined ? { deliveryZoneTag: input.deliveryZoneTag } : {}),
      },
      include: ITEM_INCLUDE,
    })
    return this.mapRecord(row)
  }

  async updateItem(
    id: number,
    data: Partial<{
      quantity: number
      lockedQuantity: number
      lockedUnitPriceKobo: bigint
      previousUnitPriceKobo: bigint | null
      priceChangeDirection: string | null
      priceChangedAt: Date | null
      cycleKey: string
      cycleDeliveryAt: Date
      cycleCutoffAt: Date
      deliveryZoneTag: string | null
      lastReminderSentAt: Date | null
      lastReminderTier: string | null
    }>,
  ): Promise<MarketListItemRecord> {
    const row = await this.prisma.upward_market_list_item.update({
      where: { id },
      data,
      include: ITEM_INCLUDE,
    })
    return this.mapRecord(row)
  }

  async removeByUserAndOffering(userId: number, offeringId: number): Promise<void> {
    await this.prisma.upward_market_list_item.deleteMany({
      where: { userId, offeringId },
    })
  }

  async clearByUserId(userId: number): Promise<void> {
    await this.prisma.upward_market_list_item.deleteMany({
      where: { userId },
    })
  }
}
