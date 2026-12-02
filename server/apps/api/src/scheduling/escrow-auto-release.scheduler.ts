import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { PrismaService } from '../shared/infrastructure/prisma/prisma.service'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../domains/commerce/commerce-wallet.repository'
import { NotificationService } from '../shared/infrastructure/common/notification.service'

@Injectable()
export class EscrowAutoReleaseScheduler {
  private readonly logger = new Logger(EscrowAutoReleaseScheduler.name)
  private isRunning = false

  constructor(
    private readonly prisma: PrismaService,
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Optional()
    private readonly notificationService?: NotificationService,
  ) {}

  /**
   * Every hour, auto-confirm and settle unactioned PENDING items on DELIVERED / SERVICE_COMPLETED
   * sub-orders whose 48-hour confirmation window (coolingPeriodEndsAt) has elapsed.
   * DISPUTED items are NEVER auto-settled — they remain safely held in Escrow for Admin review.
   * 100% of settled funds route to the Upward balance (no automated vendor payout logic).
   */
  @Cron(CronExpression.EVERY_HOUR)
  async handleAutoSettlement() {
    if (this.isRunning) return
    this.isRunning = true

    try {
      const now = new Date()
      const eligibleSubOrders = await this.prisma.upward_commerce_vendor_suborder.findMany({
        where: {
          customerStatus: { in: ['DELIVERED', 'SERVICE_COMPLETED'] },
          coolingPeriodEndsAt: { not: null, lte: now },
          order: { paymentStatus: 'PAID' },
          items: {
            some: { confirmationStatus: 'PENDING' },
          },
        },
        include: {
          order: true,
          items: true,
        },
        take: 100,
      })

      if (eligibleSubOrders.length === 0) return

      this.logger.log(
        `Processing 48h escrow auto-settlement for ${eligibleSubOrders.length} sub-order(s)`,
      )

      for (const subOrder of eligibleSubOrders) {
        try {
          const pendingItems = subOrder.items.filter((it) => it.confirmationStatus === 'PENDING')
          if (pendingItems.length === 0) continue

          let totalSettledKobo = 0n

          for (const item of pendingItems) {
            const escrowKobo = item.escrowAmountKobo
            if (escrowKobo > 0n) {
              await this.walletRepo.releaseEscrowToVendor({
                userId: subOrder.order.userId,
                orderId: subOrder.orderId,
                subOrderId: subOrder.id,
                orderItemId: item.id,
                amountKobo: escrowKobo,
                reference: `UPW-ESC-AUTO-${item.uuid.slice(0, 12).toUpperCase()}`,
                narration: `Order ${subOrder.order.orderNumber} — Auto-confirmed after 48h`,
                metadata: {
                  subOrderUuid: subOrder.uuid,
                  itemUuid: item.uuid,
                  autoConfirmed: true,
                  settlementDestination: 'UPWARD_BALANCE',
                },
              })
              totalSettledKobo += escrowKobo
            }

            await this.prisma.upward_commerce_order_item.update({
              where: { id: item.id },
              data: {
                confirmationStatus: 'CONFIRMED',
                confirmedAt: now,
              },
            })
          }

          // Re-check if any DISPUTED items remain on this sub-order
          const disputedCount = await this.prisma.upward_commerce_order_item.count({
            where: {
              subOrderId: subOrder.id,
              confirmationStatus: 'DISPUTED',
            },
          })

          if (disputedCount === 0) {
            await this.prisma.upward_commerce_vendor_suborder.update({
              where: { id: subOrder.id },
              data: {
                customerStatus: 'RECEIVED_CONFIRMED',
                operationalStatus: 'FULFILMENT_CLOSED',
                tenantConfirmedAt: now,
              },
            })

            await this.prisma.upward_commerce_fulfilment_event.create({
              data: {
                subOrderId: subOrder.id,
                status: 'RECEIVED_CONFIRMED',
                title: 'Delivery Auto-Confirmed',
                description:
                  '48-hour confirmation window completed with no reported issues. Payment settled.',
                isCustomerVisible: true,
                actorType: 'SYSTEM',
                actorId: 'ESCROW_AUTO_SETTLE',
              },
            })

            const openSubOrders = await this.prisma.upward_commerce_vendor_suborder.count({
              where: {
                orderId: subOrder.orderId,
                customerStatus: { notIn: ['RECEIVED_CONFIRMED', 'CANCELLED'] },
              },
            })

            if (openSubOrders === 0) {
              await this.prisma.upward_commerce_order.update({
                where: { id: subOrder.orderId },
                data: { status: 'COMPLETED' },
              })
            }
          }

          await this.prisma.upward_commerce_order_audit.create({
            data: {
              orderId: subOrder.orderId,
              event: 'ESCROW_48H_AUTO_SETTLED',
              fromState: subOrder.customerStatus,
              toState: disputedCount === 0 ? 'RECEIVED_CONFIRMED' : subOrder.customerStatus,
              actorType: 'SYSTEM',
              actorId: 'ESCROW_AUTO_SETTLE',
              details: {
                subOrderUuid: subOrder.uuid,
                autoConfirmedCount: pendingItems.length,
                settledAmountKobo: totalSettledKobo.toString(),
              },
            },
          })

          if (this.notificationService && totalSettledKobo > 0n) {
            this.notificationService
              .notifyUser(subOrder.order.userId, {
                title: 'Order Auto-Confirmed',
                message: `Your 48-hour delivery confirmation window for order ${subOrder.order.orderNumber} ended with no issues reported, and payment has been settled.`,
                type: 'PAYMENT',
                url: `/dashboard/lifestyle/orders/${subOrder.order.uuid}`,
              })
              .catch((err) =>
                this.logger.error(`Failed to notify user on 48h auto-settle for subOrder ${subOrder.id}`, err),
              )
          }
        } catch (subErr) {
          this.logger.error(
            `Error during 48h escrow auto-settlement for sub-order #${subOrder.id}`,
            subErr,
          )
        }
      }
    } finally {
      this.isRunning = false
    }
  }
}
