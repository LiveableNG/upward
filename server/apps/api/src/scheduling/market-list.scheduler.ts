import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../domains/commerce/market-list.repository'
import {
  COMMERCE_DELIVERY_ZONE_REPOSITORY,
  CommerceDeliveryZoneRepository,
} from '../domains/commerce/commerce-delivery-zone.repository'
import { MarketCycleResolver } from '../domains/commerce/market-cycle.resolver'
import { NotificationService } from '../shared/infrastructure/common/notification.service'
import { EmailService } from '../shared/infrastructure/email/email.service'
import { SmsService } from '../shared/infrastructure/sms/sms.service'
import { EncryptionService } from '../shared/infrastructure/common/encryption.service'
import { notifyCustomerCommerceMilestone } from '../application/commerce/utils/commerce-comms.helper'

function formatNgnFromKobo(kobo: bigint): string {
  const naira = Math.round(Number(kobo) / 100)
  return `₦${naira.toLocaleString('en-NG')}`
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Africa/Lagos',
  })
}

@Injectable()
export class MarketListScheduler {
  private readonly logger = new Logger(MarketListScheduler.name)

  constructor(
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo: MarketListRepository,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly smsService?: SmsService,
    @Optional()
    private readonly encryption?: EncryptionService,
    @Optional()
    @Inject(COMMERCE_DELIVERY_ZONE_REPOSITORY)
    private readonly zoneRepo?: CommerceDeliveryZoneRepository,
  ) {}

  private safeDecrypt(val?: string | null): string | null {
    if (!val) return null
    if (!this.encryption) return val
    try {
      return this.encryption.decrypt(val)
    } catch {
      return val
    }
  }

  /**
   * Hourly job: rolls over unpaid Market List items whose cycle cutoff has passed,
   * updates their prices to current catalog prices, and notifies affected users.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async processExpiredMarketListCycles() {
    const now = new Date()
    const expired = await this.marketListRepo.findAllExpired(now)
    if (expired.length === 0) return

    this.logger.log(`Rolling over ${expired.length} expired Market List item(s)...`)

    const perUserChanges = new Map<
      number,
      {
        user: any
        nextDeliveryAt: Date
        nextCutoffAt: Date
        changedItems: Array<{ title: string; oldKobo: bigint; newKobo: bigint }>
      }
    >()

    // Pre-load estate delivery zones once for estate-aware rollover
    const zoneScheduleMap = new Map<string, { days: number[]; cutoffHours: number }>()
    if (this.zoneRepo) {
      const zones = await this.zoneRepo.findAll()
      for (const z of zones) {
        if (z.deliveryDaysOfMonth && z.deliveryDaysOfMonth.length > 0) {
          zoneScheduleMap.set(z.tag.toUpperCase(), {
            days: z.deliveryDaysOfMonth,
            cutoffHours: z.cutoffHoursBeforeDelivery ?? 72,
          })
        }
      }
    }

    for (const item of expired) {
      const offering = item.offering
      if (!offering || offering.price == null || offering.price <= 0) continue

      const vendor = item.vendor || offering.vendor
      const estateSchedule = item.deliveryZoneTag
        ? zoneScheduleMap.get(item.deliveryZoneTag.toUpperCase())
        : undefined
      const nextCycle = MarketCycleResolver.resolveActiveCycle({
        deliveryDaysOfMonth: estateSchedule?.days ?? vendor?.deliveryDaysOfMonth,
        cutoffHoursBeforeDelivery: estateSchedule?.cutoffHours ?? vendor?.cutoffHoursBeforeDelivery,
        now,
      })

      const currentPriceKobo = BigInt(Math.round(Number(offering.price) * 100))
      const priceChanged = currentPriceKobo !== item.lockedUnitPriceKobo
      const direction = priceChanged
        ? currentPriceKobo > item.lockedUnitPriceKobo
          ? 'UP'
          : 'DOWN'
        : null

      await this.marketListRepo.updateItem(item.id, {
        lockedQuantity: item.quantity,
        previousUnitPriceKobo: priceChanged ? item.lockedUnitPriceKobo : item.previousUnitPriceKobo ?? null,
        lockedUnitPriceKobo: currentPriceKobo,
        priceChangeDirection: priceChanged ? direction : null,
        priceChangedAt: priceChanged ? now : null,
        cycleKey: nextCycle.cycleKey,
        cycleDeliveryAt: nextCycle.deliveryAt,
        cycleCutoffAt: nextCycle.cutoffAt,
        lastReminderTier: 'ROLLOVER',
        lastReminderSentAt: now,
      })

      if (priceChanged) {
        let bucket = perUserChanges.get(item.userId)
        if (!bucket) {
          bucket = {
            user: item.user,
            nextDeliveryAt: nextCycle.deliveryAt,
            nextCutoffAt: nextCycle.cutoffAt,
            changedItems: [],
          }
          perUserChanges.set(item.userId, bucket)
        }
        bucket.changedItems.push({
          title: offering.title,
          oldKobo: item.lockedUnitPriceKobo,
          newKobo: currentPriceKobo,
        })
      }
    }

    for (const [userId, info] of perUserChanges.entries()) {
      const email = this.safeDecrypt(info.user?.email)
      const phone = this.safeDecrypt(info.user?.phone)
      const firstName = this.safeDecrypt(info.user?.firstName) || 'there'
      const nextDropStr = formatShortDate(info.nextDeliveryAt)
      const nextCutoffStr = formatShortDate(info.nextCutoffAt)

      const summaryList = info.changedItems
        .slice(0, 5)
        .map(
          (ci) =>
            `• <strong>${ci.title}</strong>: ${formatNgnFromKobo(ci.oldKobo)} → ${formatNgnFromKobo(ci.newKobo)}`,
        )
        .join('<br/>')

      await notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId,
        userEmail: email,
        userPhone: phone,
        title: `Market List prices updated for ${nextDropStr} drop`,
        message: `${info.changedItems.length} item(s) in your Market List moved to the ${nextDropStr} cycle with updated prices. Review and pay before ${nextCutoffStr}.`,
        emailSubject: `Your Market List moved to the ${nextDropStr} delivery — prices updated`,
        emailLines: [
          `Hi ${firstName},`,
          `The cutoff for the previous delivery cycle has passed, so your unpaid Market List items have moved to the <strong>${nextDropStr}</strong> delivery cycle.`,
          `Because market prices moved after cutoff, the following item(s) now reflect current pricing:<br/>${summaryList}`,
          `Pay before <strong>${nextCutoffStr}</strong> to lock in today's prices for the ${nextDropStr} delivery.`,
        ],
        smsText: `Upward Market List: ${info.changedItems.length} item(s) updated price after cutoff. Review & pay before ${nextCutoffStr} for the ${nextDropStr} delivery.`,
        url: '/dashboard/lifestyle?category=market&marketList=open',
        ctaLabel: 'Review Market List',
        type: 'MARKET_LIST_ROLLOVER',
      }).catch((err) => this.logger.warn(`Rollover alert failed for user ${userId}: ${err}`))
    }
  }

  /**
   * Smart interval reminders (runs every 6 hours):
   * Reminds users with unpaid Market List items at 10D, 5D, 3D, 2D, and 1D before cutoff,
   * using their chosen delivery date and price-lock savings as the call to action.
   */
  @Cron('0 */6 * * *')
  async sendSmartMarketListReminders() {
    const now = new Date()
    const allActive = await this.marketListRepo.findAllActive()
    if (allActive.length === 0) return

    const byUser = new Map<number, typeof allActive>()
    for (const item of allActive) {
      if (item.cycleCutoffAt.getTime() <= now.getTime()) continue
      const list = byUser.get(item.userId) || []
      list.push(item)
      byUser.set(item.userId, list)
    }

    for (const [userId, items] of byUser.entries()) {
      const earliestCutoff = items.reduce(
        (min, i) => (i.cycleCutoffAt < min ? i.cycleCutoffAt : min),
        items[0]!.cycleCutoffAt,
      )
      const deliveryDate = items[0]!.cycleDeliveryAt
      const hoursToCutoff = (earliestCutoff.getTime() - now.getTime()) / (1000 * 60 * 60)

      let targetTier: '1D' | '2D' | '3D' | '5D' | '10D' | null = null
      if (hoursToCutoff <= 24) targetTier = '1D'
      else if (hoursToCutoff <= 48) targetTier = '2D'
      else if (hoursToCutoff <= 72) targetTier = '3D'
      else if (hoursToCutoff <= 120) targetTier = '5D'
      else if (hoursToCutoff <= 240) targetTier = '10D'

      if (!targetTier) continue

      // Deduplicate: don't resend same tier or spam within 18 hours (1D always allowed once)
      const alreadySentTier = items.some((i) => i.lastReminderTier === targetTier)
      if (alreadySentTier) continue

      const recentlyReminded = items.some(
        (i) =>
          i.lastReminderSentAt &&
          now.getTime() - i.lastReminderSentAt.getTime() < 18 * 60 * 60 * 1000,
      )
      if (recentlyReminded && targetTier !== '1D') continue

      let subtotalKobo = 0n
      let lockedSavingsKobo = 0n
      let totalQty = 0
      for (const item of items) {
        const currentKobo = BigInt(Math.round(Number(item.offering?.price || 0) * 100))
        if (currentKobo <= 0n) continue
        const p = MarketCycleResolver.calculateItemPricing({
          quantity: item.quantity,
          lockedQuantity: item.lockedQuantity,
          lockedUnitPriceKobo: item.lockedUnitPriceKobo,
          currentCatalogUnitPriceKobo: currentKobo,
          cycleCutoffAt: item.cycleCutoffAt,
          now,
        })
        subtotalKobo += p.lineTotalKobo
        lockedSavingsKobo += p.savingsKobo
        totalQty += item.quantity
      }

      if (subtotalKobo <= 0n) continue

      const user = items[0]!.user
      const email = this.safeDecrypt(user?.email)
      const phone = this.safeDecrypt(user?.phone)
      const firstName = this.safeDecrypt(user?.firstName) || 'there'
      const dropDateStr = formatShortDate(deliveryDate)
      const cutoffStr = formatShortDate(earliestCutoff)
      const hasLockedSavings = lockedSavingsKobo > 0n

      const title =
        targetTier === '1D'
          ? `1 day left: Lock your ${dropDateStr} Market List`
          : targetTier === '2D'
            ? `2 days left: Pay before ${cutoffStr} for ${dropDateStr} delivery`
            : targetTier === '3D'
              ? `3 days until cutoff for your ${dropDateStr} delivery`
              : targetTier === '5D'
                ? `5 days until cutoff · ${dropDateStr} Market List`
                : `Your Market List is queued for ${dropDateStr} delivery`

      const priceHook = hasLockedSavings
        ? `Market prices have already increased — paying before ${cutoffStr} saves you <strong>${formatNgnFromKobo(lockedSavingsKobo)}</strong> with your locked prices.`
        : `Foodstuff prices can move up after the ${cutoffStr} cutoff. Paying now locks in your current total of <strong>${formatNgnFromKobo(subtotalKobo)}</strong>.`

      await notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId,
        userEmail: email,
        userPhone: phone,
        title,
        message: hasLockedSavings
          ? `You have ${totalQty} item(s) in your Market List with ${formatNgnFromKobo(lockedSavingsKobo)} in locked savings. Pay before ${cutoffStr} so your prices don't reset!`
          : `You have ${totalQty} item(s) (${formatNgnFromKobo(subtotalKobo)}) queued for the ${dropDateStr} delivery. Pay before ${cutoffStr} before prices can change.`,
        emailSubject: title,
        emailLines: [
          `Hi ${firstName},`,
          `You currently have <strong>${totalQty} item(s)</strong> in your Upward Market List totaling <strong>${formatNgnFromKobo(subtotalKobo)}</strong> for the <strong>${dropDateStr}</strong> delivery.`,
          priceHook,
          `Complete your payment before <strong>${cutoffStr}</strong> to secure your slot and keep your prices locked.`,
        ],
        smsText: `Upward Market List: Pay for your ${totalQty} item(s) before ${cutoffStr} for the ${dropDateStr} drop${hasLockedSavings ? ` to keep your ${formatNgnFromKobo(lockedSavingsKobo)} locked savings` : ' before prices change'}.`,
        url: '/dashboard/lifestyle?category=market&marketList=open',
        ctaLabel: `Pay ${formatNgnFromKobo(subtotalKobo)} & Lock Price`,
        type: `MARKET_LIST_REMINDER_${targetTier}`,
      }).catch((err) => this.logger.warn(`Reminder failed for user ${userId}: ${err}`))

      for (const item of items) {
        await this.marketListRepo.updateItem(item.id, {
          lastReminderSentAt: now,
          lastReminderTier: targetTier,
        })
      }
    }
  }
}
