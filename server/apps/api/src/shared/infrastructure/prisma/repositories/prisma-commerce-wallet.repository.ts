import { BadRequestException, Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import {
  CommerceWalletLedgerRecord,
  CommerceWalletRecord,
  CommerceWalletRepository,
} from '../../../../domains/commerce/commerce-wallet.repository'

@Injectable()
export class PrismaCommerceWalletRepository implements CommerceWalletRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapWallet(r: any): CommerceWalletRecord {
    return {
      id: r.id,
      uuid: r.uuid,
      userId: r.userId,
      currency: r.currency || 'NGN',
      availableBalanceKobo: BigInt(r.availableBalanceKobo ?? 0),
      escrowBalanceKobo: BigInt(r.escrowBalanceKobo ?? 0),
      lifetimeFundedKobo: BigInt(r.lifetimeFundedKobo ?? 0),
      lifetimeSpentKobo: BigInt(r.lifetimeSpentKobo ?? 0),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }
  }

  private mapLedger(r: any): CommerceWalletLedgerRecord {
    return {
      id: r.id,
      uuid: r.uuid,
      walletId: r.walletId,
      userId: r.userId,
      orderId: r.orderId ?? null,
      subOrderId: r.subOrderId ?? null,
      orderItemId: r.orderItemId ?? null,
      type: r.type,
      amountKobo: BigInt(r.amountKobo ?? 0),
      availableAfterKobo: BigInt(r.availableAfterKobo ?? 0),
      escrowAfterKobo: BigInt(r.escrowAfterKobo ?? 0),
      reference: r.reference ?? null,
      narration: r.narration,
      metadata: r.metadata ?? null,
      createdAt: r.createdAt,
    }
  }

  async getOrCreateWallet(userId: number): Promise<CommerceWalletRecord> {
    const row = await this.prisma.upward_commerce_wallet.upsert({
      where: { userId },
      create: { userId, currency: 'NGN' },
      update: {},
    })
    return this.mapWallet(row)
  }

  async getWalletWithLedger(
    userId: number,
    take = 30,
  ): Promise<{ wallet: CommerceWalletRecord; ledger: CommerceWalletLedgerRecord[] }> {
    const wallet = await this.getOrCreateWallet(userId)
    const entries = await this.prisma.upward_commerce_wallet_ledger.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      take,
    })
    return {
      wallet,
      ledger: entries.map((e) => this.mapLedger(e)),
    }
  }

  async creditWalletFromPaystack(params: {
    userId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }> {
    if (params.amountKobo <= 0n) {
      throw new BadRequestException('Funding amount must be greater than zero')
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_commerce_wallet_ledger.findUnique({
        where: { reference: params.reference },
      })
      if (existing) {
        const w = await tx.upward_commerce_wallet.findUniqueOrThrow({
          where: { userId: params.userId },
        })
        return { wallet: this.mapWallet(w), alreadyProcessed: true }
      }

      const wallet = await tx.upward_commerce_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, currency: 'NGN' },
        update: {},
      })

      const updated = await tx.upward_commerce_wallet.update({
        where: { id: wallet.id },
        data: {
          availableBalanceKobo: { increment: params.amountKobo },
          lifetimeFundedKobo: { increment: params.amountKobo },
        },
      })

      await tx.upward_commerce_wallet_ledger.create({
        data: {
          walletId: updated.id,
          userId: params.userId,
          type: 'FUND_PAYSTACK',
          amountKobo: params.amountKobo,
          availableAfterKobo: updated.availableBalanceKobo,
          escrowAfterKobo: updated.escrowBalanceKobo,
          reference: params.reference,
          narration: params.narration,
          metadata: params.metadata ?? undefined,
        },
      })

      return { wallet: this.mapWallet(updated), alreadyProcessed: false }
    })
  }

  async lockEscrowFromWallet(params: {
    userId: number
    orderId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }> {
    if (params.amountKobo <= 0n) {
      const wallet = await this.getOrCreateWallet(params.userId)
      return { wallet, alreadyProcessed: false }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_commerce_wallet_ledger.findUnique({
        where: { reference: params.reference },
      })
      if (existing) {
        const w = await tx.upward_commerce_wallet.findUniqueOrThrow({
          where: { userId: params.userId },
        })
        return { wallet: this.mapWallet(w), alreadyProcessed: true }
      }

      const wallet = await tx.upward_commerce_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, currency: 'NGN' },
        update: {},
      })

      // Atomic conditional debit prevents race-condition double-spend
      const debitRes = await tx.upward_commerce_wallet.updateMany({
        where: {
          id: wallet.id,
          availableBalanceKobo: { gte: params.amountKobo },
        },
        data: {
          availableBalanceKobo: { decrement: params.amountKobo },
          escrowBalanceKobo: { increment: params.amountKobo },
        },
      })

      if (debitRes.count === 0) {
        throw new BadRequestException(
          'Insufficient available Shopping Wallet balance. Please top up your wallet to continue.',
        )
      }

      const updated = await tx.upward_commerce_wallet.findUniqueOrThrow({
        where: { id: wallet.id },
      })

      await tx.upward_commerce_wallet_ledger.create({
        data: {
          walletId: updated.id,
          userId: params.userId,
          orderId: params.orderId,
          type: 'ESCROW_LOCK_FROM_WALLET',
          amountKobo: params.amountKobo,
          availableAfterKobo: updated.availableBalanceKobo,
          escrowAfterKobo: updated.escrowBalanceKobo,
          reference: params.reference,
          narration: params.narration,
          metadata: params.metadata ?? undefined,
        },
      })

      return { wallet: this.mapWallet(updated), alreadyProcessed: false }
    })
  }

  async lockEscrowFromDirectPaystack(params: {
    userId: number
    orderId: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }> {
    if (params.amountKobo <= 0n) {
      const wallet = await this.getOrCreateWallet(params.userId)
      return { wallet, alreadyProcessed: false }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_commerce_wallet_ledger.findUnique({
        where: { reference: params.reference },
      })
      if (existing) {
        const w = await tx.upward_commerce_wallet.findUniqueOrThrow({
          where: { userId: params.userId },
        })
        return { wallet: this.mapWallet(w), alreadyProcessed: true }
      }

      const wallet = await tx.upward_commerce_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, currency: 'NGN' },
        update: {},
      })

      const updated = await tx.upward_commerce_wallet.update({
        where: { id: wallet.id },
        data: {
          escrowBalanceKobo: { increment: params.amountKobo },
          lifetimeFundedKobo: { increment: params.amountKobo },
        },
      })

      await tx.upward_commerce_wallet_ledger.create({
        data: {
          walletId: updated.id,
          userId: params.userId,
          orderId: params.orderId,
          type: 'ESCROW_LOCK_FROM_PAYSTACK',
          amountKobo: params.amountKobo,
          availableAfterKobo: updated.availableBalanceKobo,
          escrowAfterKobo: updated.escrowBalanceKobo,
          reference: params.reference,
          narration: params.narration,
          metadata: params.metadata ?? undefined,
        },
      })

      return { wallet: this.mapWallet(updated), alreadyProcessed: false }
    })
  }

  async releaseEscrowToVendor(params: {
    userId: number
    orderId: number
    subOrderId?: number
    orderItemId?: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }> {
    if (params.amountKobo <= 0n) {
      const wallet = await this.getOrCreateWallet(params.userId)
      return { wallet, alreadyProcessed: false }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_commerce_wallet_ledger.findUnique({
        where: { reference: params.reference },
      })
      if (existing) {
        const w = await tx.upward_commerce_wallet.findUniqueOrThrow({
          where: { userId: params.userId },
        })
        return { wallet: this.mapWallet(w), alreadyProcessed: true }
      }

      const wallet = await tx.upward_commerce_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, currency: 'NGN' },
        update: {},
      })

      const effectiveRelease =
        wallet.escrowBalanceKobo >= params.amountKobo
          ? params.amountKobo
          : wallet.escrowBalanceKobo

      const updated = await tx.upward_commerce_wallet.update({
        where: { id: wallet.id },
        data: {
          escrowBalanceKobo: { decrement: effectiveRelease },
          lifetimeSpentKobo: { increment: effectiveRelease },
        },
      })

      await tx.upward_commerce_wallet_ledger.create({
        data: {
          walletId: updated.id,
          userId: params.userId,
          orderId: params.orderId,
          subOrderId: params.subOrderId ?? null,
          orderItemId: params.orderItemId ?? null,
          type: 'ESCROW_RELEASE_TO_VENDOR',
          amountKobo: effectiveRelease,
          availableAfterKobo: updated.availableBalanceKobo,
          escrowAfterKobo: updated.escrowBalanceKobo,
          reference: params.reference,
          narration: params.narration,
          metadata: params.metadata ?? undefined,
        },
      })

      return { wallet: this.mapWallet(updated), alreadyProcessed: false }
    })
  }

  async refundEscrowToWallet(params: {
    userId: number
    orderId: number
    subOrderId?: number
    orderItemId?: number
    amountKobo: bigint
    reference: string
    narration: string
    metadata?: Record<string, any>
  }): Promise<{ wallet: CommerceWalletRecord; alreadyProcessed: boolean }> {
    if (params.amountKobo <= 0n) {
      const wallet = await this.getOrCreateWallet(params.userId)
      return { wallet, alreadyProcessed: false }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_commerce_wallet_ledger.findUnique({
        where: { reference: params.reference },
      })
      if (existing) {
        const w = await tx.upward_commerce_wallet.findUniqueOrThrow({
          where: { userId: params.userId },
        })
        return { wallet: this.mapWallet(w), alreadyProcessed: true }
      }

      const wallet = await tx.upward_commerce_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, currency: 'NGN' },
        update: {},
      })

      const effectiveDecrement =
        wallet.escrowBalanceKobo >= params.amountKobo
          ? params.amountKobo
          : wallet.escrowBalanceKobo

      const updated = await tx.upward_commerce_wallet.update({
        where: { id: wallet.id },
        data: {
          escrowBalanceKobo: { decrement: effectiveDecrement },
          availableBalanceKobo: { increment: params.amountKobo },
        },
      })

      await tx.upward_commerce_wallet_ledger.create({
        data: {
          walletId: updated.id,
          userId: params.userId,
          orderId: params.orderId,
          subOrderId: params.subOrderId ?? null,
          orderItemId: params.orderItemId ?? null,
          type: 'ESCROW_REFUND_TO_WALLET',
          amountKobo: params.amountKobo,
          availableAfterKobo: updated.availableBalanceKobo,
          escrowAfterKobo: updated.escrowBalanceKobo,
          reference: params.reference,
          narration: params.narration,
          metadata: params.metadata ?? undefined,
        },
      })

      return { wallet: this.mapWallet(updated), alreadyProcessed: false }
    })
  }
}
