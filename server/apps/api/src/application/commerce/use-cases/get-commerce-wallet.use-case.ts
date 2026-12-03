import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { CommerceWalletSummaryDto } from '../dto/commerce-wallet.dto'

@Injectable()
export class GetCommerceWalletUseCase {
  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(userIdentifier: number | string): Promise<CommerceWalletSummaryDto> {
    let resolvedUserId: number
    if (typeof userIdentifier === 'number') {
      resolvedUserId = userIdentifier
    } else {
      const user = await this.userRepo.findByUuid(userIdentifier)
      if (!user?.id) {
        throw new NotFoundException('User not found')
      }
      resolvedUserId = user.id
    }

    const [{ wallet, ledger }, activeEscrowOrdersCount] = await Promise.all([
      this.walletRepo.getWalletWithLedger(resolvedUserId, 50),
      this.prisma.upward_commerce_order.count({
        where: {
          userId: resolvedUserId,
          paymentStatus: 'PAID',
          subOrders: {
            some: {
              items: {
                some: {
                  confirmationStatus: { in: ['PENDING', 'DISPUTED'] },
                  escrowAmountKobo: { gt: 0n },
                },
              },
            },
          },
        },
      }),
    ])

    const totalBalanceKobo = wallet.availableBalanceKobo + wallet.escrowBalanceKobo

    return {
      uuid: wallet.uuid,
      currency: wallet.currency,
      availableBalanceKobo: wallet.availableBalanceKobo.toString(),
      escrowBalanceKobo: wallet.escrowBalanceKobo.toString(),
      totalBalanceKobo: totalBalanceKobo.toString(),
      lifetimeFundedKobo: wallet.lifetimeFundedKobo.toString(),
      lifetimeSpentKobo: wallet.lifetimeSpentKobo.toString(),
      activeEscrowOrdersCount,
      isSpendOnly: true,
      ledger: ledger.map((entry) => ({
        uuid: entry.uuid,
        type: entry.type,
        amountKobo: entry.amountKobo.toString(),
        availableAfterKobo: entry.availableAfterKobo.toString(),
        escrowAfterKobo: entry.escrowAfterKobo.toString(),
        reference: entry.reference,
        narration: entry.narration,
        orderId: entry.orderId,
        subOrderId: entry.subOrderId,
        orderItemId: entry.orderItemId,
        createdAt: entry.createdAt,
      })),
    }
  }
}
