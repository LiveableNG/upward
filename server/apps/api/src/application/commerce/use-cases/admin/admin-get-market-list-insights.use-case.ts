import { Inject, Injectable, Optional } from '@nestjs/common'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../../domains/commerce/market-list.repository'
import { MarketCycleResolver } from '../../../../domains/commerce/market-cycle.resolver'
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service'

@Injectable()
export class AdminGetMarketListInsightsUseCase {
  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    private readonly prisma: PrismaService,
    @Optional()
    private readonly encryption?: EncryptionService,
  ) {}

  private safeDecrypt(val?: string | null): string {
    if (!val) return ''
    if (!this.encryption) return val
    try {
      return this.encryption.decrypt(val)
    } catch {
      return val
    }
  }

  async execute(filters?: { vendorId?: number; cycleKey?: string }) {
    const now = new Date()
    const allItems = await this.marketListRepo.findAllActive()

    const filteredItems = allItems.filter((it) => {
      if (filters?.vendorId && it.vendorId !== filters.vendorId) return false
      if (filters?.cycleKey && it.cycleKey !== filters.cycleKey) return false
      return true
    })

    // Also fetch scheduled-cycle vendors so Admin always sees upcoming cycle metadata even if lists are empty
    const cycleVendors = await this.prisma.upward_commerce_vendor.findMany({
      where: { fulfillmentMode: 'SCHEDULED_CYCLE', isActive: true },
      orderBy: { name: 'asc' },
    })

    const primaryVendor = filters?.vendorId
      ? cycleVendors.find((v) => v.id === filters.vendorId) || cycleVendors[0]
      : cycleVendors[0]

    const activeCycle = primaryVendor
      ? MarketCycleResolver.resolveActiveCycle({
          deliveryDaysOfMonth: primaryVendor.deliveryDaysOfMonth,
          cutoffHoursBeforeDelivery: primaryVendor.cutoffHoursBeforeDelivery,
          now,
        })
      : MarketCycleResolver.resolveActiveCycle({ now })

    // Fetch paid orders for the active cycle to show paid vs unpaid demand side-by-side
    const targetCycleKey = filters?.cycleKey || activeCycle.cycleKey
    const paidCycleOrders = await this.prisma.upward_commerce_order.findMany({
      where: {
        deliveryCycleKey: targetCycleKey,
        paymentStatus: 'PAID',
        status: { not: 'CANCELLED' },
      },
      include: {
        subOrders: {
          include: { items: true },
        },
      },
    })

    const paidQtyByOffering = new Map<number, number>()
    let paidTotalKobo = 0n
    for (const ord of paidCycleOrders) {
      paidTotalKobo += BigInt(ord.totalAmountKobo)
      for (const sub of ord.subOrders) {
        if (filters?.vendorId && sub.vendorId !== filters.vendorId) continue
        for (const it of sub.items) {
          if (it.offeringId) {
            paidQtyByOffering.set(
              it.offeringId,
              (paidQtyByOffering.get(it.offeringId) || 0) + it.quantity,
            )
          }
        }
      }
    }

    // Aggregate demand by product & group by tenant
    const productDemandMap = new Map<
      number,
      {
        offeringId: number
        title: string
        packSize: string | null
        subcategory: string | null
        vendorName: string
        currentPriceNgn: number
        unpaidListQuantity: number
        unpaidTenantCount: number
        paidOrderQuantity: number
        estimatedUnpaidValueKobo: bigint
      }
    >()

    const tenantListsMap = new Map<
      number,
      {
        userId: number
        userUuid: string
        tenantName: string
        tenantEmail: string
        tenantPhone: string
        cycleKey: string
        cycleDeliveryAt: string
        cycleCutoffAt: string
        totalItemsCount: number
        subtotalKobo: bigint
        savingsKobo: bigint
        lastUpdatedAt: Date
        items: Array<{
          offeringId: number
          title: string
          packSize: string | null
          quantity: number
          lockedQuantity: number
          lockedUnitPriceKobo: string
          currentUnitPriceKobo: string
          lineTotalKobo: string
          savingsKobo: string
          priceStatus: string
          updatedAt: string
        }>
      }
    >()

    let totalUnpaidValueKobo = 0n
    let totalLockedSavingsKobo = 0n

    for (const item of filteredItems) {
      const offering = item.offering
      if (!offering) continue
      const currentCatalogKobo = BigInt(Math.round(Number(offering.price || 0) * 100))
      const pricing = MarketCycleResolver.calculateItemPricing({
        quantity: item.quantity,
        lockedQuantity: item.lockedQuantity,
        lockedUnitPriceKobo: item.lockedUnitPriceKobo,
        currentCatalogUnitPriceKobo: currentCatalogKobo,
        previousUnitPriceKobo: item.previousUnitPriceKobo,
        priceChangeDirection: item.priceChangeDirection,
        cycleCutoffAt: item.cycleCutoffAt,
        now,
      })

      totalUnpaidValueKobo += pricing.lineTotalKobo
      totalLockedSavingsKobo += pricing.savingsKobo

      // Product demand rollup
      const existingProd = productDemandMap.get(item.offeringId)
      if (existingProd) {
        existingProd.unpaidListQuantity += item.quantity
        existingProd.unpaidTenantCount += 1
        existingProd.estimatedUnpaidValueKobo += pricing.lineTotalKobo
      } else {
        productDemandMap.set(item.offeringId, {
          offeringId: item.offeringId,
          title: offering.title,
          packSize: offering.packSize ?? null,
          subcategory: offering.subcategory ?? null,
          vendorName: item.vendor?.name || offering.vendor?.name || 'Partner',
          currentPriceNgn: Number(offering.price || 0),
          unpaidListQuantity: item.quantity,
          unpaidTenantCount: 1,
          paidOrderQuantity: paidQtyByOffering.get(item.offeringId) || 0,
          estimatedUnpaidValueKobo: pricing.lineTotalKobo,
        })
      }

      // Tenant live list rollup
      const u = item.user
      const firstName = this.safeDecrypt(u?.firstName)
      const lastName = this.safeDecrypt(u?.lastName)
      const tenantName = `${firstName} ${lastName}`.trim() || `User #${item.userId}`
      const tenantEmail = this.safeDecrypt(u?.email)
      const tenantPhone = this.safeDecrypt(u?.phone)

      let tenantEntry = tenantListsMap.get(item.userId)
      if (!tenantEntry) {
        tenantEntry = {
          userId: item.userId,
          userUuid: u?.uuid || '',
          tenantName,
          tenantEmail,
          tenantPhone,
          cycleKey: item.cycleKey,
          cycleDeliveryAt: item.cycleDeliveryAt.toISOString(),
          cycleCutoffAt: item.cycleCutoffAt.toISOString(),
          totalItemsCount: 0,
          subtotalKobo: 0n,
          savingsKobo: 0n,
          lastUpdatedAt: item.updatedAt,
          items: [],
        }
        tenantListsMap.set(item.userId, tenantEntry)
      }

      tenantEntry.totalItemsCount += item.quantity
      tenantEntry.subtotalKobo += pricing.lineTotalKobo
      tenantEntry.savingsKobo += pricing.savingsKobo
      if (item.updatedAt > tenantEntry.lastUpdatedAt) {
        tenantEntry.lastUpdatedAt = item.updatedAt
      }
      tenantEntry.items.push({
        offeringId: item.offeringId,
        title: offering.title,
        packSize: offering.packSize ?? null,
        quantity: item.quantity,
        lockedQuantity: pricing.effectiveLockedQuantity,
        lockedUnitPriceKobo: pricing.effectiveLockedUnitPriceKobo.toString(),
        currentUnitPriceKobo: currentCatalogKobo.toString(),
        lineTotalKobo: pricing.lineTotalKobo.toString(),
        savingsKobo: pricing.savingsKobo.toString(),
        priceStatus: pricing.priceStatus,
        updatedAt: item.updatedAt.toISOString(),
      })
    }

    const productDemand = Array.from(productDemandMap.values())
      .map((p) => ({
        ...p,
        totalDemandQuantity: p.unpaidListQuantity + p.paidOrderQuantity,
        estimatedUnpaidValueKobo: p.estimatedUnpaidValueKobo.toString(),
      }))
      .sort((a, b) => b.totalDemandQuantity - a.totalDemandQuantity)

    const tenantLists = Array.from(tenantListsMap.values())
      .map((t) => ({
        ...t,
        subtotalKobo: t.subtotalKobo.toString(),
        savingsKobo: t.savingsKobo.toString(),
        lastUpdatedAt: t.lastUpdatedAt.toISOString(),
      }))
      .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt))

    return {
      summary: {
        activeCycleKey: activeCycle.cycleKey,
        activeDeliveryAt: activeCycle.deliveryAt.toISOString(),
        activeCutoffAt: activeCycle.cutoffAt.toISOString(),
        nextCycleKey: activeCycle.nextCycleKey,
        cutoffHoursBeforeDelivery: activeCycle.cutoffHoursBeforeDelivery,
        deliveryDaysOfMonth: activeCycle.deliveryDaysOfMonth,
        activeTenantsCount: tenantLists.length,
        totalUnpaidItemsCount: filteredItems.reduce((acc, i) => acc + i.quantity, 0),
        totalUnpaidValueKobo: totalUnpaidValueKobo.toString(),
        totalLockedSavingsKobo: totalLockedSavingsKobo.toString(),
        paidCycleOrdersCount: paidCycleOrders.length,
        paidCycleValueKobo: paidTotalKobo.toString(),
      },
      vendors: cycleVendors.map((v) => ({
        id: v.id,
        name: v.name,
        slug: v.slug,
        deliveryDaysOfMonth: v.deliveryDaysOfMonth,
        cutoffHoursBeforeDelivery: v.cutoffHoursBeforeDelivery,
        deliveryScheduleNote: v.deliveryScheduleNote,
      })),
      productDemand,
      tenantLists,
    }
  }
}
