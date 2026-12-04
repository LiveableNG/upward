import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrderRepository,
} from '../../../domains/commerce/commerce-order.repository'
import {
  USER_REPOSITORY,
  UserRepository,
} from '../../../domains/users/user.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'

const NON_DELETABLE_PAYMENT_STATUSES = new Set([
  'PAID',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'REVERSED',
])

const NON_DELETABLE_ORDER_STATUSES = new Set([
  'CONFIRMED',
  'PROCESSING',
  'COMPLETED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
])

const IN_TRANSIT_OR_ACTIVE_FULFILMENT_STATUSES = new Set([
  'PROCESSING',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'SERVICE_SCHEDULED',
  'TECHNICIAN_EN_ROUTE',
  'SERVICE_COMPLETED',
  'RECEIVED_CONFIRMED',
  'DISPUTED',
])

@Injectable()
export class DeleteAbandonedCommerceOrderUseCase {
  private readonly logger = new Logger(DeleteAbandonedCommerceOrderUseCase.name)

  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
  ) {}

  async execute(params: { userUuid: string; orderUuid: string }) {
    const rawUser = params.userUuid
    const numericUserId = Number(rawUser)
    const user =
      Number.isInteger(numericUserId) && numericUserId > 0
        ? await this.userRepo.findById(numericUserId)
        : await this.userRepo.findByUuid(String(rawUser))

    if (!user?.id) {
      throw new NotFoundException('User not found')
    }

    const order = await this.prisma.upward_commerce_order.findUnique({
      where: { uuid: params.orderUuid },
      include: {
        subOrders: {
          select: { id: true, customerStatus: true },
        },
      },
    })

    if (!order) {
      throw new NotFoundException(`Order '${params.orderUuid}' not found`)
    }

    if (order.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to delete this order')
    }

    if (NON_DELETABLE_PAYMENT_STATUSES.has(order.paymentStatus)) {
      throw new BadRequestException(
        'Orders that have been paid for or refunded cannot be deleted',
      )
    }

    if (NON_DELETABLE_ORDER_STATUSES.has(order.status)) {
      throw new BadRequestException(
        'Orders that are already confirmed, processing, or completed cannot be deleted',
      )
    }

    const hasInTransitSubOrder = order.subOrders.some((sub) =>
      IN_TRANSIT_OR_ACTIVE_FULFILMENT_STATUSES.has(sub.customerStatus),
    )
    if (hasInTransitSubOrder) {
      throw new BadRequestException(
        'Orders that are in transit or active fulfilment cannot be deleted',
      )
    }

    // 1. Release any reserved inventory
    try {
      await this.orderRepo.releaseInventory(
        order.id,
        `Abandoned order #${order.orderNumber} deleted by customer`,
      )
    } catch (invErr: any) {
      this.logger.warn(
        `Inventory release note while deleting order #${order.orderNumber}: ${invErr?.message}`,
      )
    }

    // 2. Release any reserved (unredeemed) voucher credit (pooled wallet + ₦5k order ticket)
    let voucherRestoredKobo = 0n
    if (this.voucherRepo && order.discountKobo > 0n) {
      try {
        const releaseResult = await this.voucherRepo.releaseReservedVoucherForOrder(
          order.id,
          `Abandoned order #${order.orderNumber} deleted by customer`,
        )
        voucherRestoredKobo += releaseResult.releasedKobo

        const ticketRelease = await this.voucherRepo.releaseReservedOrderVoucherForOrder(order.id)
        voucherRestoredKobo += ticketRelease.releasedKobo
      } catch (vErr: any) {
        this.logger.warn(
          `Voucher release note while deleting order #${order.orderNumber}: ${vErr?.message}`,
        )
      }
    }

    // 3. Delete the order (cascades sub-orders, items, payment attempts, audit logs; sets voucher ledger orderId to NULL)
    await this.prisma.upward_commerce_order.delete({
      where: { id: order.id },
    })

    return {
      deleted: true,
      orderUuid: order.uuid,
      orderNumber: order.orderNumber,
      voucherRestoredKobo: voucherRestoredKobo.toString(),
    }
  }
}
