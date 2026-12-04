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
} from '../../../domains/commerce/commerce-order.repository'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../domains/commerce/market-list.repository'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { SendCommerceReceiptEmailUseCase } from './send-commerce-receipt-email.use-case'

@Injectable()
export class PayCommerceOrderWithWalletUseCase {
  private readonly logger = new Logger(PayCommerceOrderWithWalletUseCase.name)

  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    @Optional()
    private readonly sendReceiptEmailUseCase?: SendCommerceReceiptEmailUseCase,
    @Optional()
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo?: VoucherRepository,
    @Optional()
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo?: MarketListRepository,
  ) {}

  async execute(params: {
    userIdentifier: number | string
    orderUuid: string
  }) {
    const resolvedUserId =
      typeof params.userIdentifier === 'number'
        ? params.userIdentifier
        : (await this.userRepo.findByUuid(params.userIdentifier))?.id

    if (!resolvedUserId) {
      throw new NotFoundException('User not found')
    }

    const order = await this.orderRepo.findOrderByUuid(params.orderUuid)
    if (!order || order.userId !== resolvedUserId) {
      throw new NotFoundException(`Order '${params.orderUuid}' not found`)
    }

    // Idempotency: already paid
    if (order.paymentStatus === 'PAID') {
      const wallet = await this.walletRepo.getOrCreateWallet(resolvedUserId)
      return {
        success: true,
        alreadyPaid: true,
        orderUuid: order.uuid,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        availableBalanceKobo: wallet.availableBalanceKobo.toString(),
        escrowBalanceKobo: wallet.escrowBalanceKobo.toString(),
      }
    }

    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cannot pay for a cancelled order')
    }

    const totalAmountKobo = order.totalAmountKobo
    if (totalAmountKobo <= 0n) {
      throw new BadRequestException('Order total must be greater than zero')
    }

    const wallet = await this.walletRepo.getOrCreateWallet(resolvedUserId)
    if (wallet.availableBalanceKobo < totalAmountKobo) {
      const shortfallKobo = totalAmountKobo - wallet.availableBalanceKobo
      throw new BadRequestException({
        message: 'Insufficient Shopping Wallet balance to cover this order',
        code: 'INSUFFICIENT_WALLET_BALANCE',
        availableBalanceKobo: wallet.availableBalanceKobo.toString(),
        orderTotalKobo: totalAmountKobo.toString(),
        shortfallKobo: shortfallKobo.toString(),
      })
    }

    const paymentReference = `UPW-WAL-${order.orderNumber}`
    const now = new Date()

    // 1. Move funds atomically from Available Balance -> Held in Escrow
    const lockRes = await this.walletRepo.lockEscrowFromWallet({
      userId: resolvedUserId,
      orderId: order.id!,
      amountKobo: totalAmountKobo,
      reference: paymentReference,
      narration: `Order ${order.orderNumber} — Held in Upward Escrow`,
      metadata: {
        orderUuid: order.uuid,
        orderNumber: order.orderNumber,
        channel: 'commerce_wallet',
      },
    })

    // 2. Record payment attempt & confirm order (also allocates per-item escrowAmountKobo)
    await this.orderRepo.recordPaymentAttempt(order.id!, {
      reference: paymentReference,
      amountKobo: totalAmountKobo,
      currency: order.currency || 'NGN',
      channel: 'commerce_wallet',
      status: 'SUCCESSFUL',
      gatewayResponse: 'Paid from Upward Shopping Wallet (Held in Escrow)',
    }).catch(() => {
      // Idempotent retry if attempt reference already exists
    })

    await this.orderRepo.confirmOrderPayment({
      orderId: order.id!,
      paymentReference,
      channel: 'commerce_wallet',
      paidAt: now,
    })

    // 3. Finalize reserved voucher redemption if applicable (pooled wallet + ₦5k order ticket)
    if (this.voucherRepo && order.id && order.discountKobo > 0n) {
      try {
        await this.voucherRepo.redeemReservedVoucherForOrder(order.id)
        await this.voucherRepo.redeemReservedOrderVoucherForOrder(order.id)
      } catch (voucherErr) {
        this.logger.error(
          `Failed to finalize voucher redemption for wallet-paid order #${order.id}`,
          voucherErr,
        )
      }
    }

    // 4. Clear Market List if this was a scheduled-cycle order
    if (this.marketListRepo && order.deliveryCycleKey && order.userId) {
      try {
        await this.marketListRepo.clearByUserId(order.userId)
      } catch (mlErr) {
        this.logger.warn(
          `Failed to clear Market List for user #${order.userId} after wallet order #${order.id}`,
          mlErr,
        )
      }
    }

    this.logger.log(
      `Order ${order.orderNumber} paid from Shopping Wallet (${totalAmountKobo.toString()} kobo locked in escrow)`,
    )

    // 5. Async receipt email
    if (this.sendReceiptEmailUseCase) {
      this.sendReceiptEmailUseCase
        .execute(order.id!)
        .catch((err) =>
          this.logger.error(`Failed to dispatch receipt email for wallet order #${order.id}`, err),
        )
    }

    const updatedOrder = await this.orderRepo.findOrderByUuid(order.uuid)

    return {
      success: true,
      alreadyPaid: false,
      orderUuid: order.uuid,
      orderNumber: updatedOrder?.orderNumber || order.orderNumber,
      status: updatedOrder?.status || 'CONFIRMED',
      paymentStatus: updatedOrder?.paymentStatus || 'PAID',
      availableBalanceKobo: lockRes.wallet.availableBalanceKobo.toString(),
      escrowBalanceKobo: lockRes.wallet.escrowBalanceKobo.toString(),
    }
  }
}
