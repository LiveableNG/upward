import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { VerifyCommerceWalletFundingDto } from '../dto/commerce-wallet.dto'
import { PayCommerceOrderWithWalletUseCase } from './pay-commerce-order-with-wallet.use-case'

@Injectable()
export class VerifyCommerceWalletFundingUseCase {
  private readonly logger = new Logger(VerifyCommerceWalletFundingUseCase.name)

  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly payOrderWithWalletUseCase: PayCommerceOrderWithWalletUseCase,
  ) {}

  async execute(userIdentifier: number | string, dto: VerifyCommerceWalletFundingDto) {
    const resolvedUserId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!resolvedUserId) {
      throw new NotFoundException('User not found')
    }

    const verification = await this.paymentGateway.verifyTransaction(dto.reference)
    if (!verification?.status) {
      this.logger.warn(`Paystack wallet funding verification failed for ref=${dto.reference}`)
      throw new BadRequestException(
        'Payment verification failed with Paystack. Please try again or check your reference.',
      )
    }

    const amountKobo = BigInt(Math.round((verification.amount || 0) * 100))
    if (amountKobo <= 0n) {
      throw new BadRequestException('Verified payment amount is invalid')
    }

    const meta = (verification as any)?.metadata || {}
    const targetOrderUuid = dto.orderUuid || meta?.orderUuid || undefined

    // 1. Idempotently credit tenant's Shopping Wallet available balance
    const creditRes = await this.walletRepo.creditWalletFromPaystack({
      userId: resolvedUserId,
      amountKobo,
      reference: dto.reference,
      narration: targetOrderUuid
        ? 'Wallet top-up for order checkout'
        : 'Funded Shopping Wallet via Paystack',
      metadata: {
        gateway: 'paystack',
        orderUuid: targetOrderUuid || null,
      },
    })

    // 2. If this was a shortfall top-up for a specific order, atomically complete the order payment into Escrow
    let orderPaymentResult: Awaited<
      ReturnType<PayCommerceOrderWithWalletUseCase['execute']>
    > | null = null

    if (targetOrderUuid) {
      orderPaymentResult = await this.payOrderWithWalletUseCase.execute({
        userIdentifier: resolvedUserId,
        orderUuid: targetOrderUuid,
      })
    }

    const latestWallet = await this.walletRepo.getOrCreateWallet(resolvedUserId)

    return {
      success: true,
      alreadyProcessed: creditRes.alreadyProcessed,
      creditedAmountKobo: amountKobo.toString(),
      availableBalanceKobo: latestWallet.availableBalanceKobo.toString(),
      escrowBalanceKobo: latestWallet.escrowBalanceKobo.toString(),
      orderPayment: orderPaymentResult,
    }
  }
}
