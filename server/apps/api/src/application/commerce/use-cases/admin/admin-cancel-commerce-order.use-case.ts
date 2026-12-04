import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrderRepository,
} from '../../../../domains/commerce/commerce-order.repository'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../../domains/commerce/commerce-wallet.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../../domains/vouchers/voucher.repository'
import {
  USER_REPOSITORY,
  UserRepository,
} from '../../../../domains/users/user.repository'
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service'
import { NotificationService } from '../../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../../shared/infrastructure/email/email.service'
import { SmsService } from '../../../../shared/infrastructure/sms/sms.service'
import { notifyCustomerCommerceMilestone } from '../../utils/commerce-comms.helper'
import { AdminCancelOrderDto } from '../../dto/admin-cancel-order.dto'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

@Injectable()
export class AdminCancelCommerceOrderUseCase {
  private readonly logger = new Logger(AdminCancelCommerceOrderUseCase.name)

  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    @Optional()
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo?: CommerceWalletRepository,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly userRepo?: UserRepository,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly smsService?: SmsService,
  ) {}

  async execute(orderUuid: string, adminId: string | number, dto: AdminCancelOrderDto) {
    const order = await this.orderRepo.findOrderByUuid(orderUuid)
    if (!order || !order.id) {
      throw new NotFoundException(`Order with UUID '${orderUuid}' not found`)
    }

    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Order has already been cancelled')
    }

    if (order.status === 'COMPLETED' || order.status === 'REFUNDED' || order.status === 'PARTIALLY_REFUNDED') {
      throw new BadRequestException(
        `Cannot cancel an order in status '${order.status}'. Use per-item escrow resolution for post-delivery issues.`,
      )
    }

    const subOrders = await this.prisma.upward_commerce_vendor_suborder.findMany({
      where: { orderId: order.id },
      include: { items: true },
    })

    const hasDeliveredOrConfirmedSubOrder = subOrders.some((s) =>
      ['DELIVERED', 'SERVICE_COMPLETED', 'RECEIVED_CONFIRMED', 'DISPUTED'].includes(s.customerStatus),
    )
    const hasSettledOrRefundedItem = subOrders.some((s) =>
      (s.items || []).some((it) =>
        it.confirmationStatus === 'CONFIRMED' || it.confirmationStatus === 'REFUNDED',
      ),
    )

    if (hasDeliveredOrConfirmedSubOrder || hasSettledOrRefundedItem) {
      throw new BadRequestException(
        'Cannot cancel an order that has already been delivered or has confirmed/refunded items. Resolve individual items from Escrow instead.',
      )
    }

    const previousStatus = order.status
    const reason = dto.reason.trim()
    const actorIdStr = String(adminId)
    const isPaid = order.paymentStatus === 'PAID'
    const now = new Date()

    this.logger.log(`Cancelling commerce order #${order.orderNumber} (UUID: ${order.uuid}) by admin ${actorIdStr}`)

    // 1. Release reserved stock if applicable
    try {
      await this.orderRepo.releaseInventory(order.id, `Admin cancellation: ${reason}`)
    } catch (invErr: any) {
      this.logger.warn(`Inventory release note for order #${order.orderNumber}: ${invErr?.message}`)
    }

    // 1b. Restore any reserved OR already-redeemed voucher credit (both pooled wallet and ₦5k order ticket)
    let voucherRestoredKobo = 0n
    if (this.voucherRepo && order.discountKobo > 0n) {
      try {
        const releaseResult = await this.voucherRepo.releaseReservedVoucherForOrder(
          order.id,
          `Admin cancellation: ${reason}`,
        )
        if (releaseResult.releasedKobo > 0n) {
          voucherRestoredKobo += releaseResult.releasedKobo
        } else {
          const refundResult = await this.voucherRepo.refundRedeemedVoucherForOrder(
            order.id,
            `Admin cancellation voucher refund: ${reason}`,
          )
          if (refundResult.refundedKobo > 0n) {
            voucherRestoredKobo += refundResult.refundedKobo
          }
        }

        const ticketRelease = await this.voucherRepo.releaseReservedOrderVoucherForOrder(order.id)
        if (ticketRelease.releasedKobo > 0n) {
          voucherRestoredKobo += ticketRelease.releasedKobo
        } else {
          const ticketRefund = await this.voucherRepo.refundRedeemedOrderVoucherForOrder(order.id)
          if (ticketRefund.refundedKobo > 0n) {
            voucherRestoredKobo += ticketRefund.refundedKobo
          }
        }
      } catch (vErr: any) {
        this.logger.warn(`Voucher restore note for order #${order.orderNumber}: ${vErr?.message}`)
      }
    }

    // 1c. If PAID, refund all held item escrow from escrowBalanceKobo back into the customer's Shopping Wallet
    let totalRefundedKobo = 0n
    if (isPaid) {
      for (const sub of subOrders) {
        for (const item of sub.items || []) {
          const escrowKobo = item.escrowAmountKobo ?? 0n
          if (this.walletRepo && escrowKobo > 0n) {
            const snap = (item.snapshotData as Record<string, any>) || {}
            const itemTitle = snap.title || snap.name || 'Order Item'
            await this.walletRepo.refundEscrowToWallet({
              userId: order.userId,
              orderId: order.id,
              subOrderId: sub.id,
              orderItemId: item.id,
              amountKobo: escrowKobo,
              reference: `UPW-ESC-CXL-${item.uuid.slice(0, 12).toUpperCase()}`,
              narration: `Order Cancelled Refund — ${itemTitle} (${order.orderNumber})`,
              metadata: {
                adminActorId: actorIdStr,
                reason,
                itemUuid: item.uuid,
              },
            })
            totalRefundedKobo += escrowKobo
          }

          await this.prisma.upward_commerce_order_item.update({
            where: { id: item.id },
            data: {
              confirmationStatus: 'REFUNDED',
              confirmedAt: now,
              issueNotes: `Order cancelled by operations: ${reason}`,
            },
          })
        }
      }
    }

    // 2. Transition master order to CANCELLED (and paymentStatus to REFUNDED if paid) in DB
    const updatedOrder = await this.prisma.upward_commerce_order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        ...(isPaid ? { paymentStatus: 'REFUNDED' } : {}),
      },
    })

    // 3. Transition all sub-orders to CANCELLED and log customer-visible fulfilment event
    const formattedRefund = `₦${(Number(totalRefundedKobo) / 100).toLocaleString('en-NG')}`
    const formattedVoucherRestored = `₦${(Number(voucherRestoredKobo) / 100).toLocaleString('en-NG')}`
    const voucherRestoreSentence =
      voucherRestoredKobo > 0n
        ? ` ${formattedVoucherRestored} has been restored to your Upward Voucher Wallet.`
        : ''

    for (const sub of subOrders) {
      await this.prisma.upward_commerce_vendor_suborder.update({
        where: { id: sub.id },
        data: {
          customerStatus: 'CANCELLED',
          operationalStatus: 'CANCELLED_REFUNDED',
          adminOperationalNotes: `Order cancelled by operations: ${reason}`,
        },
      })

      await this.prisma.upward_commerce_fulfilment_event.create({
        data: {
          subOrderId: sub.id,
          status: 'CANCELLED',
          title:
            isPaid && (totalRefundedKobo > 0n || voucherRestoredKobo > 0n)
              ? 'Order Cancelled & Refunded'
              : 'Order Cancelled',
          description:
            isPaid && totalRefundedKobo > 0n
              ? `Order cancelled by Upward Operations: ${reason}. ${formattedRefund} has been credited back to your Upward Shopping Wallet.${voucherRestoreSentence}`
              : `This order was cancelled by Upward Operations: ${reason}.${voucherRestoreSentence}`,
          isCustomerVisible: true,
          actorType: 'ADMIN',
          actorId: actorIdStr,
        },
      })
    }

    // 4. Record audit log
    await this.orderRepo.recordAuditLog(order.id, {
      event: 'ORDER_ADMIN_CANCELLED',
      fromState: previousStatus,
      toState: 'CANCELLED',
      actorType: 'ADMIN',
      actorId: actorIdStr,
      details: {
        reason,
        previousPaymentStatus: order.paymentStatus,
        nextPaymentStatus: updatedOrder.paymentStatus,
        refundedToWalletKobo: totalRefundedKobo.toString(),
        voucherRestoredKobo: voucherRestoredKobo.toString(),
        subOrdersCancelledCount: subOrders.length,
      },
    })

    // 5. Send in-app, push, and email (with SMS fallback) notification to the customer
    const refundNote =
      isPaid && totalRefundedKobo > 0n
        ? ` ${formattedRefund} has been refunded to your Upward Shopping Wallet.${voucherRestoreSentence}`
        : isPaid && voucherRestoredKobo > 0n
          ? voucherRestoreSentence
          : isPaid
            ? ' Your order payment has been marked as refunded.'
            : ` No payment was captured for this order.${voucherRestoreSentence}`

    try {
      const customerUser = this.userRepo
        ? await this.userRepo.findById(order.userId)
        : null

      await notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId: order.userId,
        userEmail: customerUser?.email,
        userPhone: customerUser?.phone || order.recipientPhone,
        title: `Order Cancelled — #${order.orderNumber}`,
        message: `Your order #${order.orderNumber} has been cancelled: ${reason}.${refundNote}`,
        emailSubject: `Order Cancelled — ${order.orderNumber}`,
        emailLines: [
          `Hi ${escapeHtml(order.recipientName || 'Customer')},`,
          `Your order <strong>${escapeHtml(order.orderNumber)}</strong> has been cancelled by Upward Operations.`,
          `<strong>Reason:</strong> ${escapeHtml(reason)}`,
          isPaid && totalRefundedKobo > 0n
            ? `<strong>${formattedRefund}</strong> has been credited back to your <strong>Upward Shopping Wallet</strong> and is available immediately for future orders.`
            : 'No payment was captured for this order, and any reserved voucher balance has been returned to your wallet.',
          ...(voucherRestoredKobo > 0n
            ? [
                `<strong>${formattedVoucherRestored}</strong> has been restored to your <strong>Upward Voucher Wallet</strong> and is available immediately.`,
              ]
            : []),
        ],
        smsText: `Upward: Order ${order.orderNumber} was cancelled (${reason}).${refundNote}`,
        url: `/dashboard/lifestyle/orders?uuid=${order.uuid}`,
        ctaLabel: 'View Order & Wallet',
        data: {
          orderUuid: order.uuid,
          orderNumber: order.orderNumber,
          status: 'CANCELLED',
        },
      })
    } catch (notifErr: any) {
      this.logger.error(`Failed to dispatch cancellation notification for order #${order.orderNumber}`, notifErr)
    }

    return {
      message:
        isPaid && totalRefundedKobo > 0n
          ? `Order #${order.orderNumber} cancelled and ${formattedRefund} refunded to customer's Shopping Wallet${voucherRestoredKobo > 0n ? ` (${formattedVoucherRestored} voucher restored)` : ''}`
          : voucherRestoredKobo > 0n
            ? `Order #${order.orderNumber} cancelled and ${formattedVoucherRestored} voucher restored to customer's Voucher Wallet`
            : `Order #${order.orderNumber} successfully cancelled`,
      refundedToWalletKobo: totalRefundedKobo.toString(),
      voucherRestoredKobo: voucherRestoredKobo.toString(),
      order: {
        uuid: updatedOrder.uuid,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        paymentStatus: updatedOrder.paymentStatus,
      },
    }
  }
}
