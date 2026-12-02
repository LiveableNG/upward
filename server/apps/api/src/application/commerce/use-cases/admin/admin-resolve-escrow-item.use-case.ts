import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../../domains/commerce/commerce-wallet.repository'
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service'
import { NotificationService } from '../../../../shared/infrastructure/common/notification.service'
import {
  AdminEscrowResolutionAction,
  AdminResolveEscrowItemDto,
} from '../../dto/commerce-wallet.dto'

@Injectable()
export class AdminResolveEscrowItemUseCase {
  private readonly logger = new Logger(AdminResolveEscrowItemUseCase.name)

  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    private readonly prisma: PrismaService,
    @Optional()
    private readonly notificationService?: NotificationService,
  ) {}

  async execute(
    itemUuid: string,
    adminActorId: string,
    dto: AdminResolveEscrowItemDto,
  ) {
    const item = await this.prisma.upward_commerce_order_item.findUnique({
      where: { uuid: itemUuid },
      include: {
        subOrder: {
          include: {
            order: true,
            items: true,
          },
        },
      },
    })

    if (!item || !item.subOrder || !item.subOrder.order) {
      throw new NotFoundException(`Order item '${itemUuid}' not found`)
    }

    const subOrder = item.subOrder
    const order = subOrder.order

    if (order.paymentStatus !== 'PAID') {
      throw new BadRequestException('Cannot resolve escrow on an unpaid order')
    }

    if (item.confirmationStatus === 'CONFIRMED' || item.confirmationStatus === 'REFUNDED') {
      return {
        success: true,
        alreadyResolved: true,
        itemUuid: item.uuid,
        confirmationStatus: item.confirmationStatus,
        escrowAmountKobo: item.escrowAmountKobo.toString(),
      }
    }

    const escrowAmountKobo = item.escrowAmountKobo
    const snap = (item.snapshotData as Record<string, any>) || {}
    const itemTitle = snap.title || snap.name || 'Order Item'
    const now = new Date()

    if (dto.action === AdminEscrowResolutionAction.REFUND_TO_WALLET) {
      if (escrowAmountKobo > 0n) {
        await this.walletRepo.refundEscrowToWallet({
          userId: order.userId,
          orderId: order.id,
          subOrderId: subOrder.id,
          orderItemId: item.id,
          amountKobo: escrowAmountKobo,
          reference: `UPW-ESC-REF-${item.uuid.slice(0, 12).toUpperCase()}`,
          narration: `Refund to Shopping Wallet — ${itemTitle} (${order.orderNumber})`,
          metadata: {
            adminActorId,
            notes: dto.notes || null,
            itemUuid: item.uuid,
          },
        })
      }

      await this.prisma.upward_commerce_order_item.update({
        where: { id: item.id },
        data: {
          confirmationStatus: 'REFUNDED',
          confirmedAt: now,
          issueNotes: dto.notes
            ? `${item.issueNotes ? `${item.issueNotes} | ` : ''}Admin refund: ${dto.notes}`
            : item.issueNotes,
        },
      })

      await this.prisma.upward_commerce_order_audit.create({
        data: {
          orderId: order.id,
          event: 'ADMIN_ESCROW_REFUND_TO_WALLET',
          fromState: item.confirmationStatus,
          toState: 'REFUNDED',
          actorType: 'ADMIN',
          actorId: adminActorId,
          details: {
            itemUuid: item.uuid,
            itemTitle,
            refundedKobo: escrowAmountKobo.toString(),
            notes: dto.notes,
          },
        },
      })

      if (this.notificationService) {
        const formattedAmount = `₦${(Number(escrowAmountKobo) / 100).toLocaleString('en-NG')}`
        this.notificationService
          .notifyUser(order.userId, {
            title: 'Escrow Refunded to Shopping Wallet',
            message: `${formattedAmount} for ${itemTitle} (${order.orderNumber}) has been credited back to your Upward Shopping Wallet.`,
            type: 'PAYMENT',
            url: `/dashboard/lifestyle/orders/${order.uuid}`,
          })
          .catch((err) => this.logger.error('Failed to notify tenant of escrow refund', err))
      }
    } else {
      // SETTLE_TO_UPWARD: 100% routes to Upward balance, no automated vendor payout
      if (escrowAmountKobo > 0n) {
        await this.walletRepo.releaseEscrowToVendor({
          userId: order.userId,
          orderId: order.id,
          subOrderId: subOrder.id,
          orderItemId: item.id,
          amountKobo: escrowAmountKobo,
          reference: `UPW-ESC-SET-${item.uuid.slice(0, 12).toUpperCase()}`,
          narration: `Confirmed & Settled — ${itemTitle} (${order.orderNumber})`,
          metadata: {
            adminActorId,
            notes: dto.notes || null,
            itemUuid: item.uuid,
            settlementDestination: 'UPWARD_BALANCE',
          },
        })
      }

      await this.prisma.upward_commerce_order_item.update({
        where: { id: item.id },
        data: {
          confirmationStatus: 'CONFIRMED',
          confirmedAt: now,
          issueNotes: dto.notes
            ? `${item.issueNotes ? `${item.issueNotes} | ` : ''}Admin resolved: ${dto.notes}`
            : item.issueNotes,
        },
      })

      await this.prisma.upward_commerce_order_audit.create({
        data: {
          orderId: order.id,
          event: 'ADMIN_ESCROW_SETTLED_TO_UPWARD',
          fromState: item.confirmationStatus,
          toState: 'CONFIRMED',
          actorType: 'ADMIN',
          actorId: adminActorId,
          details: {
            itemUuid: item.uuid,
            itemTitle,
            settledKobo: escrowAmountKobo.toString(),
            notes: dto.notes,
          },
        },
      })

      if (this.notificationService) {
        this.notificationService
          .notifyUser(order.userId, {
            title: 'Order Item Review Completed',
            message: `Your review for ${itemTitle} (${order.orderNumber}) has been completed and settled.`,
            type: 'PAYMENT',
            url: `/dashboard/lifestyle/orders/${order.uuid}`,
          })
          .catch((err) => this.logger.error('Failed to notify tenant of escrow settlement', err))
      }
    }

    // Check if all items in sub-order are now resolved (no PENDING or DISPUTED left)
    const remainingUnresolved = await this.prisma.upward_commerce_order_item.count({
      where: {
        subOrderId: subOrder.id,
        confirmationStatus: { in: ['PENDING', 'DISPUTED'] },
      },
    })

    if (remainingUnresolved === 0) {
      await this.prisma.upward_commerce_vendor_suborder.update({
        where: { id: subOrder.id },
        data: {
          customerStatus: 'RECEIVED_CONFIRMED',
          operationalStatus: 'FULFILMENT_CLOSED',
          tenantConfirmedAt: subOrder.tenantConfirmedAt || now,
        },
      })

      const otherOpenSubOrders = await this.prisma.upward_commerce_vendor_suborder.count({
        where: {
          orderId: order.id,
          customerStatus: { notIn: ['RECEIVED_CONFIRMED', 'CANCELLED'] },
        },
      })

      if (otherOpenSubOrders === 0) {
        await this.prisma.upward_commerce_order.update({
          where: { id: order.id },
          data: { status: 'COMPLETED' },
        })
      }
    }

    return {
      success: true,
      alreadyResolved: false,
      itemUuid: item.uuid,
      action: dto.action,
      confirmationStatus:
        dto.action === AdminEscrowResolutionAction.REFUND_TO_WALLET
          ? 'REFUNDED'
          : 'CONFIRMED',
      escrowAmountKobo: escrowAmountKobo.toString(),
    }
  }
}
