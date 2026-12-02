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
  CustomerFulfilmentStatus,
} from '../../../domains/commerce/commerce-order.repository'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { NotificationService } from '../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../shared/infrastructure/email/email.service'
import { SmsService } from '../../../shared/infrastructure/sms/sms.service'
import {
  notifyAdminCommerceEvent,
  notifyCustomerCommerceMilestone,
} from '../utils/commerce-comms.helper'
import {
  ConfirmSubOrderReceiptInputDto,
  ConfirmSubOrderReceiptResultDto,
} from '../dto/confirm-receipt.dto'
import { SendCommerceThankYouEmailUseCase } from './send-commerce-thank-you-email.use-case'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

@Injectable()
export class TenantConfirmSubOrderReceiptUseCase {
  private readonly logger = new Logger(TenantConfirmSubOrderReceiptUseCase.name)

  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo?: CommerceWalletRepository,
    @Optional()
    private readonly thankYouEmailUseCase?: SendCommerceThankYouEmailUseCase,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly smsService?: SmsService,
  ) {}

  async execute(
    userIdentifier: number | string,
    subOrderUuid: string,
    input?: ConfirmSubOrderReceiptInputDto,
  ): Promise<ConfirmSubOrderReceiptResultDto> {
    const [user, subOrder] = await Promise.all([
      typeof userIdentifier === 'number'
        ? this.userRepo.findById(userIdentifier)
        : this.userRepo.findByUuid(userIdentifier),
      this.orderRepo.findSubOrderByUuid(subOrderUuid),
    ])

    if (!user?.id || !subOrder) {
      throw new NotFoundException(`Sub-order '${subOrderUuid}' not found`)
    }

    const order = subOrder.order || (await this.orderRepo.findOrderById(subOrder.orderId))
    if (!order || order.userId !== user.id) {
      throw new NotFoundException(`Sub-order '${subOrderUuid}' not found`)
    }

    // Idempotency: already fully confirmed
    if (subOrder.customerStatus === 'RECEIVED_CONFIRMED') {
      return {
        success: true,
        message: 'Receipt has already been confirmed',
        subOrderUuid: subOrder.uuid,
        subOrderNumber: subOrder.subOrderNumber,
        customerStatus: subOrder.customerStatus,
        tenantConfirmedAt: subOrder.tenantConfirmedAt || new Date(),
        orderStatus: order.status,
      }
    }

    // Sub-order must be in DELIVERED, SERVICE_COMPLETED, or DISPUTED (for confirming remaining items)
    if (
      subOrder.customerStatus !== 'DELIVERED' &&
      subOrder.customerStatus !== 'SERVICE_COMPLETED' &&
      subOrder.customerStatus !== 'DISPUTED'
    ) {
      throw new BadRequestException(
        `Cannot confirm receipt for sub-order in status '${subOrder.customerStatus}'. Sub-order must be in DELIVERED or SERVICE_COMPLETED status.`,
      )
    }

    const items = subOrder.items || []
    const pendingItems = items.filter(
      (it) => !it.confirmationStatus || it.confirmationStatus === 'PENDING',
    )

    const now = new Date()
    const hasExplicitSelection =
      (input?.confirmedItemUuids && input.confirmedItemUuids.length > 0) ||
      (input?.flaggedItems && input.flaggedItems.length > 0)

    const flaggedMap = new Map(
      (input?.flaggedItems || []).map((f) => [f.itemUuid, f]),
    )
    const confirmedSet = new Set(input?.confirmedItemUuids || [])

    const itemsToConfirm = hasExplicitSelection
      ? pendingItems.filter((it) => confirmedSet.has(it.uuid) && !flaggedMap.has(it.uuid))
      : pendingItems

    const itemsToFlag = hasExplicitSelection
      ? pendingItems.filter((it) => flaggedMap.has(it.uuid))
      : []

    let settledAmountKobo = 0n
    let heldInEscrowKobo = 0n

    // 1. Mark confirmed items & settle their escrow to Upward balance (100% Upward balance, no vendor payout logic)
    for (const item of itemsToConfirm) {
      const escrowKobo = item.escrowAmountKobo ?? 0n
      if (this.walletRepo && escrowKobo > 0n) {
        await this.walletRepo.releaseEscrowToVendor({
          userId: user.id,
          orderId: order.id!,
          subOrderId: subOrder.id!,
          orderItemId: item.id,
          amountKobo: escrowKobo,
          reference: `UPW-ESC-CNF-${item.uuid.slice(0, 12).toUpperCase()}`,
          narration: `Order ${order.orderNumber} — Confirmed & Settled`,
          metadata: {
            subOrderUuid: subOrder.uuid,
            itemUuid: item.uuid,
            settlementDestination: 'UPWARD_BALANCE',
          },
        })
        settledAmountKobo += escrowKobo
      }

      if (this.prisma && item.id) {
        await this.prisma.upward_commerce_order_item.update({
          where: { id: item.id },
          data: {
            confirmationStatus: 'CONFIRMED',
            confirmedAt: now,
          },
        })
      }
    }

    // 2. Mark flagged items as DISPUTED — keep their escrowAmountKobo safely held in Escrow for Admin review
    for (const item of itemsToFlag) {
      const flag = flaggedMap.get(item.uuid)!
      const escrowKobo = item.escrowAmountKobo ?? 0n
      heldInEscrowKobo += escrowKobo

      if (this.prisma && item.id) {
        await this.prisma.upward_commerce_order_item.update({
          where: { id: item.id },
          data: {
            confirmationStatus: 'DISPUTED',
            issueReason: flag.reason,
            issueNotes: flag.notes?.trim() || null,
          },
        })
      }
    }

    // Notify both Admin (email alert) and Customer (in-app + push + email/SMS) when items are flagged
    // NOTE: Do NOT log flagged escrow items into the generic support/inquiry dispute table —
    // item-level escrow issues are resolved & refunded directly on the Commerce Orders admin desk.
    if (itemsToFlag.length > 0) {
      const formattedHeld = `₦${(Number(heldInEscrowKobo) / 100).toLocaleString('en-NG')}`
      const formattedSettled = `₦${(Number(settledAmountKobo) / 100).toLocaleString('en-NG')}`
      const customerName =
        [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
        order.recipientName ||
        'Customer'

      const flaggedItemHtmlLines = itemsToFlag.map((it) => {
        const snap = (it.snapshotData as Record<string, any>) || {}
        const flag = flaggedMap.get(it.uuid)!
        const title = escapeHtml(String(snap.title || snap.name || 'Order Item'))
        const reason = escapeHtml(String(flag.reason || 'Issue reported'))
        const notes = flag.notes?.trim() ? ` — ${escapeHtml(flag.notes.trim())}` : ''
        const itemEscrowNgn = `₦${(Number(it.escrowAmountKobo ?? 0n) / 100).toLocaleString('en-NG')}`
        return `• <strong>${title}</strong> (Qty ${it.quantity}, ${itemEscrowNgn}): ${reason}${notes}`
      })

      void notifyAdminCommerceEvent({
        emailService: this.emailService,
        subject: `Action Required: ${itemsToFlag.length} Flagged Item${itemsToFlag.length > 1 ? 's' : ''} on Order ${order.orderNumber}`,
        title: `Escrow Item Issue Reported — ${order.orderNumber}`,
        lines: [
          `<strong>Customer:</strong> ${escapeHtml(customerName)} (${escapeHtml(user.email || 'No email')}${user.phone ? ` · ${escapeHtml(user.phone)}` : ''})`,
          `<strong>Order / Sub-order:</strong> ${escapeHtml(order.orderNumber)} / ${escapeHtml(subOrder.subOrderNumber)}`,
          itemsToConfirm.length > 0
            ? `<strong>Confirmed &amp; Settled:</strong> ${itemsToConfirm.length} item(s) (${formattedSettled})`
            : '<strong>Confirmed &amp; Settled:</strong> 0 items',
          `<strong>Held in Escrow for Review:</strong> ${itemsToFlag.length} item(s) (${formattedHeld})`,
          ...flaggedItemHtmlLines,
          'Please review these flagged item(s) in the Admin Console under <strong>Commerce → Orders</strong> to refund to the customer’s Shopping Wallet or mark as settled.',
        ],
        type: 'ADMIN_ESCROW_ITEM_FLAGGED',
      })

      void notifyCustomerCommerceMilestone({
        notificationService: this.notificationService,
        emailService: this.emailService,
        smsService: this.smsService,
        userId: user.id,
        userEmail: user.email,
        userPhone: user.phone || order.recipientPhone,
        title: 'Item Issue Received — Funds Held in Escrow',
        message: `${formattedHeld} for ${itemsToFlag.length} flagged item${itemsToFlag.length > 1 ? 's' : ''} on order ${order.orderNumber} is safely held in Upward Escrow while our team reviews your report.`,
        emailSubject: `Order ${order.orderNumber}: Your flagged item report is under review`,
        emailLines: [
          `Hi ${escapeHtml(customerName)},`,
          itemsToConfirm.length > 0
            ? `We confirmed ${itemsToConfirm.length} item(s) (${formattedSettled}) from your order <strong>${escapeHtml(order.orderNumber)}</strong>.`
            : `We received your delivery report for order <strong>${escapeHtml(order.orderNumber)}</strong>.`,
          `${formattedHeld} for the ${itemsToFlag.length} flagged item(s) below remains safely protected in your Upward Escrow while our operations team reviews it:`,
          ...flaggedItemHtmlLines,
          'We will notify you as soon as your review is completed or refunded to your Shopping Wallet.',
        ],
        url: `/dashboard/lifestyle/orders/${order.uuid}`,
        ctaLabel: 'View Order Status',
        type: 'COMMERCE_ESCROW_HOLD',
      })
    }

    // Check remaining item states on this sub-order
    const remainingItems = this.prisma
      ? await this.prisma.upward_commerce_order_item.findMany({
          where: { subOrderId: subOrder.id! },
          select: { confirmationStatus: true, escrowAmountKobo: true },
        })
      : []

    const hasDisputed =
      itemsToFlag.length > 0 || remainingItems.some((i) => i.confirmationStatus === 'DISPUTED')
    const hasPending = remainingItems.some((i) => i.confirmationStatus === 'PENDING')
    const allResolved = !hasDisputed && !hasPending

    const hasValidRating = Boolean(input?.rating && input.rating >= 1 && input.rating <= 5)

    let nextCustomerStatus: CustomerFulfilmentStatus = subOrder.customerStatus
    let nextOperationalStatus = subOrder.operationalStatus

    if (allResolved) {
      nextCustomerStatus = 'RECEIVED_CONFIRMED'
      nextOperationalStatus = 'FULFILMENT_CLOSED'
    } else if (hasDisputed) {
      nextCustomerStatus = 'DISPUTED'
      nextOperationalStatus = 'DISPUTE_LOGGED'
    }

    const eventTitle = allResolved
      ? 'Delivery Confirmed'
      : itemsToFlag.length > 0
      ? 'Partial Confirmation — Issue Flagged for Review'
      : 'Items Confirmed'

    const eventDescription = allResolved
      ? input?.rating
        ? `Customer confirmed delivery with ${input.rating}★ rating${input.feedback?.trim() ? `: "${input.feedback.trim()}"` : ''}`
        : 'Customer confirmed satisfactory delivery of all items'
      : `Confirmed ${itemsToConfirm.length} item(s). ${itemsToFlag.length} item(s) flagged and held safely in Upward Escrow for admin review.`

    // NOTE: Do NOT pass payableStatusUpdate — settlement routes 100% to Upward balance.
    const updatedSubOrder = await this.orderRepo.executeSubOrderFulfilmentTransition({
      subOrderId: subOrder.id!,
      orderId: order.id!,
      customerStatus: nextCustomerStatus,
      operationalStatus: nextOperationalStatus,
      dispatchData: {
        ...(allResolved ? { tenantConfirmedAt: now } : {}),
        ...(hasValidRating
          ? {
              serviceRating: input!.rating,
              serviceReviewComment: input!.feedback?.trim() || null,
              reviewedAt: now,
            }
          : {}),
      },
      event: {
        status: nextCustomerStatus,
        title: eventTitle,
        description: eventDescription,
        isCustomerVisible: true,
        actorType: 'TENANT',
        actorId: String(user.id!),
      },
      checkAllSubOrdersCompleted: allResolved,
      auditLog: {
        event: allResolved ? 'TENANT_CONFIRMED_RECEIPT' : 'TENANT_PARTIAL_CONFIRMATION',
        fromState: subOrder.customerStatus,
        toState: nextCustomerStatus,
        actorType: 'TENANT',
        actorId: String(user.id!),
        details: {
          subOrderUuid,
          subOrderNumber: subOrder.subOrderNumber,
          confirmedCount: itemsToConfirm.length,
          flaggedCount: itemsToFlag.length,
          settledAmountKobo: settledAmountKobo.toString(),
          heldInEscrowKobo: heldInEscrowKobo.toString(),
          rating: input?.rating,
          feedback: input?.feedback?.trim(),
        },
      },
    })

    if (allResolved && this.thankYouEmailUseCase) {
      this.thankYouEmailUseCase
        .execute(order.id!, subOrder.id!)
        .catch((err) =>
          this.logger.error(
            `Failed to dispatch thank-you email on receipt confirmation for order #${order.id}`,
            err,
          ),
        )
    }

    return {
      success: true,
      message: allResolved
        ? 'Delivery confirmed and payment settled'
        : `${itemsToConfirm.length} item(s) confirmed. ${itemsToFlag.length} item(s) held in escrow for review.`,
      subOrderUuid: updatedSubOrder.uuid,
      subOrderNumber: updatedSubOrder.subOrderNumber,
      customerStatus: updatedSubOrder.customerStatus,
      tenantConfirmedAt: updatedSubOrder.tenantConfirmedAt || (allResolved ? now : null),
      orderStatus: updatedSubOrder.order?.status || order.status,
      confirmedCount: itemsToConfirm.length,
      flaggedCount: itemsToFlag.length,
      settledAmountKobo: settledAmountKobo.toString(),
      heldInEscrowKobo: heldInEscrowKobo.toString(),
    }
  }
}
