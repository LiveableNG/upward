export interface MarketListItemRecord {
  id: number
  uuid: string
  userId: number
  offeringId: number
  vendorId: number
  quantity: number
  lockedQuantity: number
  lockedUnitPriceKobo: bigint
  previousUnitPriceKobo?: bigint | null
  priceChangeDirection?: string | null
  priceChangedAt?: Date | null
  cycleKey: string
  cycleDeliveryAt: Date
  cycleCutoffAt: Date
  deliveryZoneTag?: string | null
  lastReminderSentAt?: Date | null
  lastReminderTier?: string | null
  createdAt: Date
  updatedAt: Date
  offering?: any
  vendor?: any
  user?: any
}

export interface UpsertMarketListItemInput {
  userId: number
  offeringId: number
  vendorId: number
  quantity: number
  lockedQuantity: number
  lockedUnitPriceKobo: bigint
  previousUnitPriceKobo?: bigint | null
  priceChangeDirection?: string | null
  priceChangedAt?: Date | null
  cycleKey: string
  cycleDeliveryAt: Date
  cycleCutoffAt: Date
  deliveryZoneTag?: string | null
}

export interface MarketListRepository {
  findByUserId(userId: number): Promise<MarketListItemRecord[]>
  findByUserAndOffering(userId: number, offeringId: number): Promise<MarketListItemRecord | null>
  findByOfferingId(offeringId: number): Promise<MarketListItemRecord[]>
  findAllExpired(now: Date): Promise<MarketListItemRecord[]>
  findAllActive(): Promise<MarketListItemRecord[]>
  upsertItem(input: UpsertMarketListItemInput): Promise<MarketListItemRecord>
  updateItem(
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
  ): Promise<MarketListItemRecord>
  removeByUserAndOffering(userId: number, offeringId: number): Promise<void>
  clearByUserId(userId: number): Promise<void>
}

export const MARKET_LIST_REPOSITORY = Symbol('MARKET_LIST_REPOSITORY')
