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
import {
  ConfirmSubOrderReceiptInputDto,
  ConfirmSubOrderReceiptResultDto,
} from '../dto/confirm-receipt.dto'
import { SendCommerceThankYouEmailUseCase } from './send-commerce-thank-you-email.use-case'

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

    // Create a single dispute ticket if any items were flagged
    if (itemsToFlag.length > 0 && this.prisma) {
      const summaryLines = itemsToFlag.map((it) => {
        const snap = (it.snapshotData as Record<string, any>) || {}
        const flag = flaggedMap.get(it.uuid)!
        const title = snap.title || snap.name || 'Item'
        return `${title} (Qty ${it.quantity}): ${flag.reason}${flag.notes ? ` — ${flag.notes}` : ''}`
      })

      await this.prisma.upward_commerce_dispute.create({
        data: {
          subOrderId: subOrder.id!,
          userId: user.id,
          reason: `Item delivery issue (${itemsToFlag.length} item${itemsToFlag.length > 1 ? 's' : ''})`,
          explanation: summaryLines.join('\n'),
          status: 'OPEN',
        },
      })

      if (this.notificationService) {
        const formattedHeld = `₦${(Number(heldInEscrowKobo) / 100).toLocaleString('en-NG')}`
        this.notificationService
          .notifyUser(user.id, {
            title: 'Funds Held Safely in Upward Escrow',
            message: `${formattedHeld} for ${itemsToFlag.length} flagged item${itemsToFlag.length > 1 ? 's' : ''} on order ${order.orderNumber} is safely held in escrow while our team reviews your report.`,
            type: 'PAYMENT',
            url: `/dashboard/lifestyle/orders/${order.uuid}`,
          })
          .catch((err) => this.logger.error('Failed to send escrow hold notification', err))
      }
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
