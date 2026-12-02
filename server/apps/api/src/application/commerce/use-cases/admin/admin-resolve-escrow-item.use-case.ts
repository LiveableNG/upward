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
import { USER_REPOSITORY, UserRepository } from '../../../../domains/users/user.repository'
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service'
import { NotificationService } from '../../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../../shared/infrastructure/email/email.service'
import { SmsService } from '../../../../shared/infrastructure/sms/sms.service'
import { notifyCustomerCommerceMilestone } from '../../utils/commerce-comms.helper'
import {
  AdminEscrowResolutionAction,
  AdminResolveEscrowItemDto,
} from '../../dto/commerce-wallet.dto'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

@Injectable()
export class AdminResolveEscrowItemUseCase {
  private readonly logger = new Logger(AdminResolveEscrowItemUseCase.name)

  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    private readonly prisma: PrismaService,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly smsService?: SmsService,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly userRepo?: UserRepository,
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
            order: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    phone: true,
                  },
                },
              },
            },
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

    if (order.paymentStatus !== 'PAID' && order.paymentStatus !== 'PARTIALLY_REFUNDED') {
      throw new BadRequestException('Cannot resolve escrow on an unpaid or fully refunded order')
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

    const decryptedUser = this.userRepo
      ? await this.userRepo.findById(order.userId).catch(() => null)
      : null
    const resolvedEmail = decryptedUser?.email || (order.user?.email?.includes('@') ? order.user.email : null)
    const resolvedPhone = decryptedUser?.phone || order.recipientPhone
    const escrowAmountKobo = item.escrowAmountKobo
    const snap = (item.snapshotData as Record<string, any>) || {}
    const itemTitle = snap.title || snap.name || 'Order Item'
    const formattedAmount = `₦${(Number(escrowAmountKobo) / 100).toLocaleString('en-NG')}`
    const trimmedNotes = dto.notes?.trim() || ''
    const customerName =
      [decryptedUser?.firstName, decryptedUser?.lastName].filter(Boolean).join(' ').trim() ||
      order.recipientName ||
      'Customer'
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
            notes: trimmedNotes || null,
            itemUuid: item.uuid,
          },
        })
      }

      await this.prisma.upward_commerce_order_item.update({
        where: { id: item.id },
        data: {
          confirmationStatus: 'REFUNDED',
          confirmedAt: now,
          issueNotes: trimmedNotes
            ? `${item.issueNotes ? `${item.issueNotes} | ` : ''}Admin refund: ${trimmedNotes}`
            : item.issueNotes,
        },
      })

      await this.prisma.upward_commerce_fulfilment_event.create({
        data: {
          subOrderId: subOrder.id,
          status: subOrder.customerStatus,
          title: 'Item Refunded to Shopping Wallet',
          description: `${formattedAmount} for ${itemTitle} (Qty ${item.quantity}) was refunded to your Upward Shopping Wallet.${trimmedNotes ? ` Note: ${trimmedNotes}` : ''}`,
          isCustomerVisible: true,
          actorType: 'ADMIN',
          actorId: adminActorId,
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
            notes: trimmedNotes || null,
          },
        },
      })

      void notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId: order.userId,
        userEmail: resolvedEmail,
        userPhone: resolvedPhone,
        title: 'Escrow Refunded to Shopping Wallet',
        message: `${formattedAmount} for ${itemTitle} (${order.orderNumber}) has been credited back to your Upward Shopping Wallet.`,
        emailSubject: `Refund Processed: ${formattedAmount} credited for Order ${order.orderNumber}`,
        emailLines: [
          `Hi ${escapeHtml(customerName)},`,
          `Our team has completed reviewing your report on order <strong>${escapeHtml(order.orderNumber)}</strong>.`,
          `<strong>${formattedAmount}</strong> for <strong>${escapeHtml(itemTitle)}</strong> (Qty ${item.quantity}) has been refunded to your Upward Shopping Wallet and is available for immediate use.`,
          ...(trimmedNotes ? [`<strong>Resolution Note:</strong> ${escapeHtml(trimmedNotes)}`] : []),
        ],
        url: `/dashboard/lifestyle/orders/${order.uuid}`,
        ctaLabel: 'View Order & Wallet',
        type: 'PAYMENT',
      })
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
            notes: trimmedNotes || null,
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
          issueNotes: trimmedNotes
            ? `${item.issueNotes ? `${item.issueNotes} | ` : ''}Admin resolved: ${trimmedNotes}`
            : item.issueNotes,
        },
      })

      await this.prisma.upward_commerce_fulfilment_event.create({
        data: {
          subOrderId: subOrder.id,
          status: subOrder.customerStatus,
          title: 'Item Review Resolved',
          description: `Review for ${itemTitle} (Qty ${item.quantity}) was completed and escrow settled.${trimmedNotes ? ` Note: ${trimmedNotes}` : ''}`,
          isCustomerVisible: true,
          actorType: 'ADMIN',
          actorId: adminActorId,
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
            notes: trimmedNotes || null,
          },
        },
      })

      void notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId: order.userId,
        userEmail: resolvedEmail,
        userPhone: resolvedPhone,
        title: 'Order Item Review Completed',
        message: `Your review for ${itemTitle} (${order.orderNumber}) has been completed and settled.`,
        emailSubject: `Review Completed for Order ${order.orderNumber}`,
        emailLines: [
          `Hi ${escapeHtml(customerName)},`,
          `Our operations team has completed reviewing your report for <strong>${escapeHtml(itemTitle)}</strong> (Qty ${item.quantity}) on order <strong>${escapeHtml(order.orderNumber)}</strong>.`,
          `The item has been marked resolved and the escrow balance (${formattedAmount}) has been settled.`,
          ...(trimmedNotes ? [`<strong>Resolution Note:</strong> ${escapeHtml(trimmedNotes)}`] : []),
        ],
        url: `/dashboard/lifestyle/orders/${order.uuid}`,
        ctaLabel: 'View Order Details',
        type: 'COMMERCE_ORDER',
      })
    }

    // Check if all items in sub-order are now resolved (no PENDING or DISPUTED left)
    const remainingUnresolved = await this.prisma.upward_commerce_order_item.count({
      where: {
        subOrderId: subOrder.id,
        confirmationStatus: { in: ['PENDING', 'DISPUTED'] },
      },
    })

    let nextOrderStatus = order.status

    if (remainingUnresolved === 0) {
      await this.prisma.upward_commerce_vendor_suborder.update({
        where: { id: subOrder.id },
        data: {
          customerStatus: 'RECEIVED_CONFIRMED',
          operationalStatus: 'FULFILMENT_CLOSED',
          tenantConfirmedAt: subOrder.tenantConfirmedAt || now,
        },
      })

      if (subOrder.customerStatus === 'DISPUTED') {
        await this.prisma.upward_commerce_fulfilment_event.create({
          data: {
            subOrderId: subOrder.id,
            status: 'RECEIVED_CONFIRMED',
            title: 'Order Review Completed',
            description: 'All flagged items on this package have been resolved.',
            isCustomerVisible: true,
            actorType: 'ADMIN',
            actorId: adminActorId,
          },
        })
      }

      // Close any legacy open dispute records tied to this sub-order so nothing lingers
      const subOrderRefundedCount = await this.prisma.upward_commerce_order_item.count({
        where: { subOrderId: subOrder.id, confirmationStatus: 'REFUNDED' },
      })
      await this.prisma.upward_commerce_dispute.updateMany({
        where: {
          subOrderId: subOrder.id,
          status: { in: ['OPEN', 'UNDER_INVESTIGATION'] },
        },
        data: {
          status: subOrderRefundedCount > 0 ? 'RESOLVED_REFUND' : 'RESOLVED_PAYOUT',
          resolutionNotes: trimmedNotes || 'Resolved via Commerce Orders Escrow Desk',
          resolvedAt: now,
          resolvedBy: adminActorId,
        },
      })

      const otherOpenSubOrders = await this.prisma.upward_commerce_vendor_suborder.count({
        where: {
          orderId: order.id,
          customerStatus: { notIn: ['RECEIVED_CONFIRMED', 'CANCELLED'] },
        },
      })

      if (otherOpenSubOrders === 0) {
        const allOrderItems = await this.prisma.upward_commerce_order_item.findMany({
          where: { subOrder: { orderId: order.id } },
          select: { confirmationStatus: true },
        })
        const refundedCount = allOrderItems.filter((i) => i.confirmationStatus === 'REFUNDED').length
        const allRefunded = allOrderItems.length > 0 && refundedCount === allOrderItems.length
        const someRefunded = refundedCount > 0 && !allRefunded

        nextOrderStatus = allRefunded
          ? 'REFUNDED'
          : someRefunded
          ? 'PARTIALLY_REFUNDED'
          : 'COMPLETED'

        await this.prisma.upward_commerce_order.update({
          where: { id: order.id },
          data: {
            status: nextOrderStatus,
            ...(allRefunded
              ? { paymentStatus: 'REFUNDED' }
              : someRefunded
              ? { paymentStatus: 'PARTIALLY_REFUNDED' }
              : {}),
          },
        })
      }
    } else if (dto.action === AdminEscrowResolutionAction.REFUND_TO_WALLET) {
      // Even while other items are still being reviewed, reflect partial refund on paymentStatus
      if (order.paymentStatus === 'PAID') {
        await this.prisma.upward_commerce_order.update({
          where: { id: order.id },
          data: { paymentStatus: 'PARTIALLY_REFUNDED' },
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
      orderStatus: nextOrderStatus,
      subOrderResolved: remainingUnresolved === 0,
    }
  }
}
