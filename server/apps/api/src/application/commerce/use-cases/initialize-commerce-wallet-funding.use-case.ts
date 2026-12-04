import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { randomUUID } from 'crypto'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrderRepository,
} from '../../../domains/commerce/commerce-order.repository'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { FundCommerceWalletDto } from '../dto/commerce-wallet.dto'

@Injectable()
export class InitializeCommerceWalletFundingUseCase {
  private readonly logger = new Logger(InitializeCommerceWalletFundingUseCase.name)

  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    @Optional()
    private readonly encryption?: EncryptionService,
  ) {}

  async execute(userIdentifier: number | string, dto: FundCommerceWalletDto) {
    const user =
      typeof userIdentifier === 'number'
        ? await this.userRepo.findById(userIdentifier)
        : await this.userRepo.findByUuid(userIdentifier)

    if (!user?.id) {
      throw new NotFoundException('User not found')
    }

    const amountKobo = BigInt(dto.amountKobo)
    if (amountKobo < 10000n) {
      throw new BadRequestException('Minimum wallet funding amount is ₦100')
    }

    // Ensure wallet exists and enforce ₦10,000 minimum on first-time top-up
    const wallet = await this.walletRepo.getOrCreateWallet(user.id)
    const isFirstTopUp = wallet.lifetimeFundedKobo <= 0n && wallet.availableBalanceKobo <= 0n
    if (isFirstTopUp && amountKobo < 1_000_000n) {
      throw new BadRequestException(
        'Minimum first wallet top-up is ₦10,000. Top up at least ₦10,000 to activate your wallet and unlock 3 × ₦5,000 vouchers.',
      )
    }

    // Optional order validation if this is a shortfall top-up for a specific order
    let orderNumber: string | undefined
    if (dto.orderUuid) {
      const order = await this.orderRepo.findOrderByUuid(dto.orderUuid)
      if (!order || order.userId !== user.id) {
        throw new NotFoundException(`Order '${dto.orderUuid}' not found`)
      }
      if (order.paymentStatus === 'PAID') {
        throw new BadRequestException('This order has already been paid')
      }
      orderNumber = order.orderNumber
    }

    let email = user.email || ''
    if (email && this.encryption && !email.includes('@')) {
      try {
        email = this.encryption.decrypt(email)
      } catch {
        // Fallback if already plaintext
      }
    }
    if (!email || !email.includes('@')) {
      email = `tenant-${user.id}@upward.goodtenants.io`
    }

    const reference = `UPW-CWAL-${randomUUID().replace(/-/g, '').slice(0, 14).toUpperCase()}`
    const amountNaira = Number(amountKobo) / 100

    const initResult = await this.paymentGateway.initializeTransaction({
      email,
      amount: amountNaira,
      reference,
      channels: ['bank_transfer'],
      metadata: {
        type: 'COMMERCE_WALLET_FUNDING',
        userId: user.id,
        orderUuid: dto.orderUuid || null,
        orderNumber: orderNumber || null,
        voucherCode: dto.voucherCode || null,
      },
    })

    this.logger.log(
      `Initialized commerce wallet funding ref=${reference} user=${user.id} amountKobo=${amountKobo.toString()} orderUuid=${dto.orderUuid || 'standalone'}`,
    )

    return {
      reference,
      authorizationUrl: initResult.authorizationUrl,
      accessCode: initResult.accessCode || '',
      amountKobo: amountKobo.toString(),
      amountNaira,
      currency: 'NGN',
      email,
      orderUuid: dto.orderUuid || null,
    }
  }
}
