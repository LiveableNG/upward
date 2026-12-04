import { Inject, Injectable, Optional } from '@nestjs/common'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrderRepository,
} from '../../../domains/commerce/commerce-order.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'

@Injectable()
export class CancelExpiredCommerceOrdersUseCase {
  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  /**
   * Releases stock and reserved vouchers for orders that were placed but never paid within the expiration window.
   */
  async execute(orderId: number, reason = 'Payment window expired without completion'): Promise<void> {
    const order = await this.orderRepo.findOrderById(orderId)
    if (!order) return

    if (
      order.status === 'PENDING' &&
      (order.paymentStatus === 'UNPAID' || order.paymentStatus === 'INITIATED')
    ) {
      // 1. Release reserved inventory
      await this.orderRepo.releaseInventory(order.id!, reason)

      // 2. Release reserved voucher credit (pooled wallet + ₦5k order ticket)
      if (this.voucherRepo && order.discountKobo > 0n) {
        await this.voucherRepo.releaseReservedVoucherForOrder(order.id!, reason)
        await this.voucherRepo.releaseReservedOrderVoucherForOrder(order.id!)
      }

      // 3. Mark order and its sub-orders as cancelled
      await this.orderRepo.updateOrderStatus(order.id!, 'CANCELLED')
      if (this.prisma) {
        await this.prisma.upward_commerce_vendor_suborder.updateMany({
          where: { orderId: order.id! },
          data: {
            customerStatus: 'CANCELLED',
            operationalStatus: 'CANCELLED_REFUNDED',
          },
        })
      }

      // 4. Log audit event
      await this.orderRepo.recordAuditLog(order.id!, {
        event: 'ORDER_EXPIRED_CANCELLED',
        fromState: 'PENDING',
        toState: 'CANCELLED',
        actorType: 'SYSTEM',
        details: { reason },
      })
    }
  }
}
