import { MarketCycleResolver } from './market-cycle.resolver'

describe('MarketCycleResolver', () => {
  it('resolves the 17th & 30th cycles with a 72-hour cutoff', () => {
    // Dec 10, 2026 12:00 UTC -> before Dec 14 cutoff for Dec 17 delivery
    const res = MarketCycleResolver.resolveActiveCycle({
      deliveryDaysOfMonth: [17, 30],
      cutoffHoursBeforeDelivery: 72,
      now: new Date('2026-12-10T12:00:00.000Z'),
    })

    expect(res.cycleKey).toBe('2026-12-17')
    expect(res.nextCycleKey).toBe('2026-12-30')
    expect(res.deliveryAt.getTime() - res.cutoffAt.getTime()).toBe(72 * 60 * 60 * 1000)
  })

  it('advances to the 30th cycle once within 72 hours of the 17th', () => {
    // Dec 15, 2026 -> past Dec 14 08:00 UTC cutoff for Dec 17 delivery
    const res = MarketCycleResolver.resolveActiveCycle({
      deliveryDaysOfMonth: [17, 30],
      cutoffHoursBeforeDelivery: 72,
      now: new Date('2026-12-15T12:00:00.000Z'),
    })

    expect(res.cycleKey).toBe('2026-12-30')
    expect(res.nextCycleKey).toBe('2027-01-17')
  })

  it('clamps day 30 to Feb 28 in non-leap years', () => {
    const res = MarketCycleResolver.resolveActiveCycle({
      deliveryDaysOfMonth: [17, 30],
      cutoffHoursBeforeDelivery: 72,
      now: new Date('2027-02-15T12:00:00.000Z'),
    })

    expect(res.cycleKey).toBe('2027-02-28')
  })

  it('locks original quantity on price hike and charges current price for extra units', () => {
    const pricing = MarketCycleResolver.calculateItemPricing({
      quantity: 3,
      lockedQuantity: 1,
      lockedUnitPriceKobo: 5310000n, // ₦53,100
      currentCatalogUnitPriceKobo: 5800000n, // ₦58,000
      cycleCutoffAt: new Date('2026-12-14T08:00:00.000Z'),
      now: new Date('2026-12-12T10:00:00.000Z'),
    })

    expect(pricing.priceStatus).toBe('LOCKED_PROTECTED')
    expect(pricing.effectiveLockedQuantity).toBe(1)
    expect(pricing.overflowQuantity).toBe(2)
    // 1 * 53,100 + 2 * 58,000 = 169,100 NGN = 16,910,000 kobo
    expect(pricing.lineTotalKobo).toBe(16910000n)
    expect(pricing.savingsKobo).toBe(490000n) // ₦4,900 saved on original unit
  })

  it('drops price for all units when catalog price decreases before cutoff', () => {
    const pricing = MarketCycleResolver.calculateItemPricing({
      quantity: 2,
      lockedQuantity: 2,
      lockedUnitPriceKobo: 5310000n,
      currentCatalogUnitPriceKobo: 5000000n,
      cycleCutoffAt: new Date('2026-12-14T08:00:00.000Z'),
      now: new Date('2026-12-12T10:00:00.000Z'),
    })

    expect(pricing.priceStatus).toBe('PRICE_DROPPED')
    expect(pricing.shouldDropLockedPriceToKobo).toBe(5000000n)
    expect(pricing.lineTotalKobo).toBe(10000000n)
    expect(pricing.savingsKobo).toBe(620000n)
  })

  it('marks expired cycle items for rollover at current catalog price', () => {
    const pricing = MarketCycleResolver.calculateItemPricing({
      quantity: 2,
      lockedQuantity: 2,
      lockedUnitPriceKobo: 5310000n,
      currentCatalogUnitPriceKobo: 5800000n,
      cycleCutoffAt: new Date('2026-12-14T08:00:00.000Z'),
      now: new Date('2026-12-14T09:00:00.000Z'),
    })

    expect(pricing.isExpiredCycle).toBe(true)
    expect(pricing.priceStatus).toBe('PRICE_UPDATED_AFTER_CUTOFF')
    expect(pricing.lineTotalKobo).toBe(11600000n)
    expect(pricing.savingsKobo).toBe(0n)
  })
})
