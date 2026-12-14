import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import {
  CreditVoucherParams,
  CreditVoucherResult,
  LEGACY_FIRST_TOPUP_PACK_CODE,
  ReserveVoucherResult,
  UNIVERSAL_ORDER_VOUCHER_AMOUNT_KOBO,
  UNIVERSAL_ORDER_VOUCHER_COUNT,
  UNIVERSAL_ORDER_VOUCHER_MIN_ORDER_KOBO,
  UNIVERSAL_ORDER_VOUCHER_PACK_CODE,
  UserOrderVoucher,
  VoucherCampaign,
  VoucherLedgerEntry,
  VoucherRepository,
  VoucherWallet,
} from '../../../../domains/vouchers/voucher.repository'

@Injectable()
export class PrismaVoucherRepository implements VoucherRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCampaignByCode(code: string): Promise<VoucherCampaign | null> {
    const normalized = code.trim().toUpperCase()
    if (!normalized) return null

    const campaign = await this.prisma.upward_voucher_campaign.findFirst({
      where: {
        code: { equals: normalized, mode: 'insensitive' },
      },
    })
    return campaign as unknown as VoucherCampaign | null
  }

  async listCampaigns(): Promise<VoucherCampaign[]> {
    const campaigns = await this.prisma.upward_voucher_campaign.findMany({
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    })
    return campaigns as unknown as VoucherCampaign[]
  }

  async getWalletByUserId(userId: number): Promise<VoucherWallet | null> {
    const wallet = await this.prisma.upward_voucher_wallet.findUnique({
      where: { userId },
    })
    return wallet as unknown as VoucherWallet | null
  }

  async getAvailableBalanceKobo(userId: number): Promise<bigint> {
    const wallet = await this.prisma.upward_voucher_wallet.findUnique({
      where: { userId },
      select: { availableBalanceKobo: true },
    })
    return wallet?.availableBalanceKobo ?? 0n
  }

  async listLedgerByUserId(userId: number, limit = 100): Promise<VoucherLedgerEntry[]> {
    const entries = await this.prisma.upward_voucher_ledger_entry.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        campaign: {
          select: { id: true, code: true, name: true, type: true },
        },
        grantedByAdmin: {
          select: { id: true, email: true },
        },
        order: {
          select: { id: true, uuid: true, orderNumber: true },
        },
      },
    })
    return entries as unknown as VoucherLedgerEntry[]
  }

  async creditVoucher(params: CreditVoucherParams): Promise<CreditVoucherResult> {
    if (params.amountKobo <= 0n) {
      throw new Error('Voucher credit amount must be greater than zero')
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Idempotency check
      const existingEntry = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
        include: {
          campaign: { select: { id: true, code: true, name: true, type: true } },
          grantedByAdmin: { select: { id: true, email: true } },
          order: { select: { id: true, uuid: true, orderNumber: true } },
        },
      })

      if (existingEntry) {
        const wallet = await tx.upward_voucher_wallet.findUniqueOrThrow({
          where: { id: existingEntry.walletId },
        })
        return {
          wallet: wallet as unknown as VoucherWallet,
          entry: existingEntry as unknown as VoucherLedgerEntry,
          alreadyApplied: true,
        }
      }

      // 2. Ensure wallet exists and lock row for concurrency safety
      await tx.upward_voucher_wallet.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId },
        update: {},
      })

      const lockedRows = await tx.$queryRaw<Array<{ id: number; availableBalanceKobo: bigint }>>`
        SELECT id, "availableBalanceKobo"
        FROM upward_voucher_wallet
        WHERE "userId" = ${params.userId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked) {
        throw new Error(`Failed to lock voucher wallet for user ${params.userId}`)
      }

      // 3. Optional campaign budget enforcement
      if (params.campaignId) {
        const campaign = await tx.upward_voucher_campaign.findUnique({
          where: { id: params.campaignId },
        })
        if (campaign) {
          if (
            campaign.maxBudgetKobo !== null &&
            campaign.maxBudgetKobo !== undefined &&
            campaign.spentKobo + params.amountKobo > campaign.maxBudgetKobo
          ) {
            throw new Error(`Campaign "${campaign.code}" has exhausted its budget`)
          }
          await tx.upward_voucher_campaign.update({
            where: { id: campaign.id },
            data: { spentKobo: { increment: params.amountKobo } },
          })
        }
      }

      // 4. Increment wallet balance atomically
      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          availableBalanceKobo: { increment: params.amountKobo },
          lifetimeEarnedKobo: { increment: params.amountKobo },
          version: { increment: 1 },
        },
      })

      // 5. Append immutable ledger entry
      const entry = await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: params.userId,
          type: params.type,
          amountKobo: params.amountKobo,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: params.idempotencyKey,
          campaignId: params.campaignId ?? null,
          grantedByAdminId: params.grantedByAdminId ?? null,
          reason: params.reason ?? null,
          metadata: params.metadata ?? undefined,
        },
        include: {
          campaign: { select: { id: true, code: true, name: true, type: true } },
          grantedByAdmin: { select: { id: true, email: true } },
          order: { select: { id: true, uuid: true, orderNumber: true } },
        },
      })

      return {
        wallet: updatedWallet as unknown as VoucherWallet,
        entry: entry as unknown as VoucherLedgerEntry,
        alreadyApplied: false,
      }
    })
  }

  async reserveVoucherForOrder(params: {
    userId: number
    orderId: number
    maxAmountKobo: bigint
    idempotencyKey: string
    reason?: string
  }): Promise<ReserveVoucherResult> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Idempotency check
      const existing = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      })
      if (existing) {
        const wallet = await tx.upward_voucher_wallet.findUniqueOrThrow({
          where: { id: existing.walletId },
        })
        return {
          reservedKobo: existing.amountKobo < 0n ? -existing.amountKobo : existing.amountKobo,
          wallet: wallet as unknown as VoucherWallet,
          entry: existing as unknown as VoucherLedgerEntry,
          alreadyReserved: true,
        }
      }

      // 2. Ensure wallet exists & lock row
      const wallet = await tx.upward_voucher_wallet.findUnique({
        where: { userId: params.userId },
      })
      if (!wallet || wallet.availableBalanceKobo <= 0n || params.maxAmountKobo <= 0n) {
        const fallbackWallet = wallet ?? (await tx.upward_voucher_wallet.create({
          data: { userId: params.userId },
        }))
        return {
          reservedKobo: 0n,
          wallet: fallbackWallet as unknown as VoucherWallet,
          entry: null,
          alreadyReserved: false,
        }
      }

      const lockedRows = await tx.$queryRaw<Array<{ id: number; availableBalanceKobo: bigint }>>`
        SELECT id, "availableBalanceKobo"
        FROM upward_voucher_wallet
        WHERE "userId" = ${params.userId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked || locked.availableBalanceKobo <= 0n) {
        return {
          reservedKobo: 0n,
          wallet: wallet as unknown as VoucherWallet,
          entry: null,
          alreadyReserved: false,
        }
      }

      const reserveKobo =
        locked.availableBalanceKobo >= params.maxAmountKobo
          ? params.maxAmountKobo
          : locked.availableBalanceKobo

      if (reserveKobo <= 0n) {
        return {
          reservedKobo: 0n,
          wallet: wallet as unknown as VoucherWallet,
          entry: null,
          alreadyReserved: false,
        }
      }

      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          availableBalanceKobo: { decrement: reserveKobo },
          reservedBalanceKobo: { increment: reserveKobo },
          version: { increment: 1 },
        },
      })

      const entry = await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: params.userId,
          type: 'RESERVE_ORDER',
          amountKobo: -reserveKobo,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: params.idempotencyKey,
          orderId: params.orderId,
          reason: params.reason ?? `Voucher reserved for commerce order #${params.orderId}`,
        },
      })

      return {
        reservedKobo: reserveKobo,
        wallet: updatedWallet as unknown as VoucherWallet,
        entry: entry as unknown as VoucherLedgerEntry,
        alreadyReserved: false,
      }
    })
  }

  async redeemReservedVoucherForOrder(
    orderId: number,
  ): Promise<{ redeemedKobo: bigint; alreadyRedeemed: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const redeemKey = `ORDER_REDEEM:${orderId}`
      const existingRedeem = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: redeemKey },
      })
      if (existingRedeem) {
        return {
          redeemedKobo:
            existingRedeem.amountKobo < 0n ? -existingRedeem.amountKobo : existingRedeem.amountKobo,
          alreadyRedeemed: true,
        }
      }

      const reserveEntry = await tx.upward_voucher_ledger_entry.findFirst({
        where: { orderId, type: 'RESERVE_ORDER' },
      })
      if (!reserveEntry) {
        return { redeemedKobo: 0n, alreadyRedeemed: false }
      }

      const reservedAmountKobo =
        reserveEntry.amountKobo < 0n ? -reserveEntry.amountKobo : reserveEntry.amountKobo

      // Lock wallet row
      const lockedRows = await tx.$queryRaw<Array<{ id: number; reservedBalanceKobo: bigint }>>`
        SELECT id, "reservedBalanceKobo"
        FROM upward_voucher_wallet
        WHERE id = ${reserveEntry.walletId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked) {
        return { redeemedKobo: 0n, alreadyRedeemed: false }
      }

      const actualRedeem =
        locked.reservedBalanceKobo >= reservedAmountKobo
          ? reservedAmountKobo
          : locked.reservedBalanceKobo

      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          reservedBalanceKobo: { decrement: actualRedeem },
          lifetimeRedeemedKobo: { increment: actualRedeem },
          version: { increment: 1 },
        },
      })

      await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: reserveEntry.userId,
          type: 'REDEEM_ORDER',
          amountKobo: -actualRedeem,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: redeemKey,
          orderId,
          reason: `Voucher redeemed on paid commerce order #${orderId}`,
        },
      })

      return { redeemedKobo: actualRedeem, alreadyRedeemed: false }
    })
  }

  async releaseReservedVoucherForOrder(
    orderId: number,
    reason: string,
  ): Promise<{ releasedKobo: bigint; alreadyReleased: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const releaseKey = `ORDER_RELEASE:${orderId}`
      const existingRelease = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: releaseKey },
      })
      if (existingRelease) {
        return { releasedKobo: existingRelease.amountKobo, alreadyReleased: true }
      }

      // Do not release if already redeemed on a paid order
      const existingRedeem = await tx.upward_voucher_ledger_entry.findFirst({
        where: { orderId, type: 'REDEEM_ORDER' },
      })
      if (existingRedeem) {
        return { releasedKobo: 0n, alreadyReleased: true }
      }

      const reserveEntry = await tx.upward_voucher_ledger_entry.findFirst({
        where: { orderId, type: 'RESERVE_ORDER' },
      })
      if (!reserveEntry) {
        return { releasedKobo: 0n, alreadyReleased: false }
      }

      const reservedAmountKobo =
        reserveEntry.amountKobo < 0n ? -reserveEntry.amountKobo : reserveEntry.amountKobo

      const lockedRows = await tx.$queryRaw<Array<{ id: number; reservedBalanceKobo: bigint }>>`
        SELECT id, "reservedBalanceKobo"
        FROM upward_voucher_wallet
        WHERE id = ${reserveEntry.walletId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked || locked.reservedBalanceKobo <= 0n) {
        return { releasedKobo: 0n, alreadyReleased: false }
      }

      const actualRelease =
        locked.reservedBalanceKobo >= reservedAmountKobo
          ? reservedAmountKobo
          : locked.reservedBalanceKobo

      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          reservedBalanceKobo: { decrement: actualRelease },
          availableBalanceKobo: { increment: actualRelease },
          version: { increment: 1 },
        },
      })

      await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: reserveEntry.userId,
          type: 'RELEASE_ORDER',
          amountKobo: actualRelease,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: releaseKey,
          orderId,
          reason: reason.slice(0, 250),
        },
      })

      return { releasedKobo: actualRelease, alreadyReleased: false }
    })
  }

  async refundRedeemedVoucherForOrder(
    orderId: number,
    reason: string,
  ): Promise<{ refundedKobo: bigint; alreadyRefunded: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const refundKey = `ORDER_REFUND:${orderId}`
      const existingRefund = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: refundKey },
      })
      if (existingRefund) {
        return { refundedKobo: existingRefund.amountKobo, alreadyRefunded: true }
      }

      const redeemEntry = await tx.upward_voucher_ledger_entry.findFirst({
        where: { orderId, type: 'REDEEM_ORDER' },
      })
      if (!redeemEntry) {
        return { refundedKobo: 0n, alreadyRefunded: false }
      }

      const redeemedAmountKobo =
        redeemEntry.amountKobo < 0n ? -redeemEntry.amountKobo : redeemEntry.amountKobo
      if (redeemedAmountKobo <= 0n) {
        return { refundedKobo: 0n, alreadyRefunded: false }
      }

      const lockedRows = await tx.$queryRaw<Array<{ id: number; lifetimeRedeemedKobo: bigint }>>`
        SELECT id, "lifetimeRedeemedKobo"
        FROM upward_voucher_wallet
        WHERE id = ${redeemEntry.walletId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked) {
        return { refundedKobo: 0n, alreadyRefunded: false }
      }

      const lifetimeDecrement =
        locked.lifetimeRedeemedKobo >= redeemedAmountKobo
          ? redeemedAmountKobo
          : locked.lifetimeRedeemedKobo

      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          availableBalanceKobo: { increment: redeemedAmountKobo },
          lifetimeRedeemedKobo: { decrement: lifetimeDecrement },
          version: { increment: 1 },
        },
      })

      await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: redeemEntry.userId,
          type: 'RELEASE_ORDER',
          amountKobo: redeemedAmountKobo,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: refundKey,
          orderId,
          reason: reason.slice(0, 250),
          metadata: { source: 'PAID_ORDER_CANCELLATION_REFUND' },
        },
      })

      return { refundedKobo: redeemedAmountKobo, alreadyRefunded: false }
    })
  }

  async reverseVoucher(params: {
    userId: number
    amountKobo: bigint
    idempotencyKey: string
    grantedByAdminId: string
    reason: string
  }): Promise<CreditVoucherResult> {
    if (params.amountKobo <= 0n) {
      throw new Error('Reversal amount must be greater than zero')
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_voucher_ledger_entry.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      })

      if (existing) {
        const wallet = await tx.upward_voucher_wallet.findUniqueOrThrow({
          where: { id: existing.walletId },
        })
        return {
          wallet: wallet as unknown as VoucherWallet,
          entry: existing as unknown as VoucherLedgerEntry,
          alreadyApplied: true,
        }
      }

      const lockedRows = await tx.$queryRaw<
        Array<{ id: number; availableBalanceKobo: bigint }>
      >`
        SELECT id, "availableBalanceKobo"
        FROM upward_voucher_wallet
        WHERE "userId" = ${params.userId}
        FOR UPDATE
      `
      const locked = lockedRows[0]
      if (!locked || locked.availableBalanceKobo < params.amountKobo) {
        throw new Error('INSUFFICIENT_VOUCHER_BALANCE')
      }

      const updatedWallet = await tx.upward_voucher_wallet.update({
        where: { id: locked.id },
        data: {
          availableBalanceKobo: { decrement: params.amountKobo },
          version: { increment: 1 },
        },
      })

      const entry = await tx.upward_voucher_ledger_entry.create({
        data: {
          walletId: updatedWallet.id,
          userId: params.userId,
          type: 'ADMIN_REVERSAL',
          amountKobo: -params.amountKobo,
          balanceAfterKobo: updatedWallet.availableBalanceKobo,
          idempotencyKey: params.idempotencyKey,
          grantedByAdminId: params.grantedByAdminId,
          reason: params.reason.slice(0, 250),
        },
      })

      return {
        wallet: updatedWallet as unknown as VoucherWallet,
        entry: entry as unknown as VoucherLedgerEntry,
        alreadyApplied: false,
      }
    })
  }

  async ensureDefaultOrderVoucherPack(userId: number): Promise<void> {
    if (!userId || userId <= 0) return

    const existing = await this.prisma.upward_user_voucher.findMany({
      where: {
        userId,
        packCode: {
          in: [LEGACY_FIRST_TOPUP_PACK_CODE, UNIVERSAL_ORDER_VOUCHER_PACK_CODE],
        },
      },
      select: { slotNumber: true },
    })

    if (existing.length >= UNIVERSAL_ORDER_VOUCHER_COUNT) {
      return
    }

    const usedSlots = new Set(existing.map((e) => e.slotNumber))
    const toCreate: Array<{
      userId: number
      packCode: string
      slotNumber: number
      amountKobo: bigint
      minOrderKobo: bigint
      status: 'AVAILABLE'
      idempotencyKey: string
      metadata: Record<string, any>
    }> = []

    const needed = UNIVERSAL_ORDER_VOUCHER_COUNT - existing.length
    let slot = 1
    while (toCreate.length < needed) {
      if (!usedSlots.has(slot)) {
        toCreate.push({
          userId,
          packCode: UNIVERSAL_ORDER_VOUCHER_PACK_CODE,
          slotNumber: slot,
          amountKobo: UNIVERSAL_ORDER_VOUCHER_AMOUNT_KOBO,
          minOrderKobo: UNIVERSAL_ORDER_VOUCHER_MIN_ORDER_KOBO,
          status: 'AVAILABLE',
          idempotencyKey: `ORDER_VOUCHER_PACK:${UNIVERSAL_ORDER_VOUCHER_PACK_CODE}:USER:${userId}:SLOT:${slot}`,
          metadata: {
            source: existing.length > 0 ? 'UNIVERSAL_4X5K_TOPUP_UPGRADE' : 'UNIVERSAL_4X5K',
          },
        })
      }
      slot++
    }

    if (toCreate.length > 0) {
      await this.prisma.upward_user_voucher.createMany({
        data: toCreate,
        skipDuplicates: true,
      })
    }
  }

  async listUserOrderVouchers(userId: number): Promise<UserOrderVoucher[]> {
    await this.ensureDefaultOrderVoucherPack(userId)

    const rows = await this.prisma.upward_user_voucher.findMany({
      where: { userId },
      orderBy: [{ status: 'asc' }, { slotNumber: 'asc' }, { createdAt: 'desc' }],
      include: {
        order: {
          select: { id: true, uuid: true, orderNumber: true },
        },
      },
    })
    return rows as unknown as UserOrderVoucher[]
  }

  async findNextEligibleOrderVoucher(
    userId: number,
    eligibleSubtotalKobo: bigint,
  ): Promise<UserOrderVoucher | null> {
    if (eligibleSubtotalKobo <= 0n) return null
    await this.ensureDefaultOrderVoucherPack(userId)

    const now = new Date()
    const row = await this.prisma.upward_user_voucher.findFirst({
      where: {
        userId,
        status: 'AVAILABLE',
        minOrderKobo: { lte: eligibleSubtotalKobo },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: [{ slotNumber: 'asc' }, { createdAt: 'asc' }],
    })
    return (row as unknown as UserOrderVoucher) || null
  }

  async issueOrderVoucherPack(params: {
    userId: number
    packCode: string
    count: number
    amountKobo: bigint
    minOrderKobo: bigint
    metadata?: Record<string, any>
  }): Promise<{ issued: UserOrderVoucher[]; alreadyIssued: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_user_voucher.findMany({
        where: { userId: params.userId, packCode: params.packCode },
        orderBy: { slotNumber: 'asc' },
      })

      if (existing.length >= params.count) {
        return {
          issued: existing as unknown as UserOrderVoucher[],
          alreadyIssued: true,
        }
      }

      const existingSlots = new Set(existing.map((e) => e.slotNumber))
      const created: UserOrderVoucher[] = []

      for (let slot = 1; slot <= params.count; slot++) {
        if (existingSlots.has(slot)) continue
        const idempotencyKey = `ORDER_VOUCHER_PACK:${params.packCode}:USER:${params.userId}:SLOT:${slot}`
        const row = await tx.upward_user_voucher.create({
          data: {
            userId: params.userId,
            packCode: params.packCode,
            slotNumber: slot,
            amountKobo: params.amountKobo,
            minOrderKobo: params.minOrderKobo,
            status: 'AVAILABLE',
            idempotencyKey,
            metadata: params.metadata ?? undefined,
          },
        })
        created.push(row as unknown as UserOrderVoucher)
      }

      return {
        issued: [...(existing as unknown as UserOrderVoucher[]), ...created],
        alreadyIssued: created.length === 0,
      }
    })
  }

  async reserveOrderVoucherForOrder(params: {
    userId: number
    orderId: number
    eligibleSubtotalKobo: bigint
  }): Promise<{
    reservedKobo: bigint
    voucher: UserOrderVoucher | null
    alreadyReserved: boolean
  }> {
    if (params.eligibleSubtotalKobo <= 0n) {
      return { reservedKobo: 0n, voucher: null, alreadyReserved: false }
    }

    await this.ensureDefaultOrderVoucherPack(params.userId)

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.upward_user_voucher.findFirst({
        where: { orderId: params.orderId, status: { in: ['RESERVED', 'REDEEMED'] } },
      })
      if (existing) {
        const discount =
          existing.amountKobo > params.eligibleSubtotalKobo
            ? params.eligibleSubtotalKobo
            : existing.amountKobo
        return {
          reservedKobo: discount,
          voucher: existing as unknown as UserOrderVoucher,
          alreadyReserved: true,
        }
      }

      const lockedRows = await tx.$queryRaw<Array<{ id: number; amountKobo: bigint }>>`
        SELECT id, "amountKobo"
        FROM upward_user_voucher
        WHERE "userId" = ${params.userId}
          AND status = 'AVAILABLE'
          AND "minOrderKobo" <= ${params.eligibleSubtotalKobo}
          AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
        ORDER BY "slotNumber" ASC, "createdAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `
      const candidate = lockedRows[0]
      if (!candidate) {
        return { reservedKobo: 0n, voucher: null, alreadyReserved: false }
      }

      const updated = await tx.upward_user_voucher.update({
        where: { id: candidate.id },
        data: {
          status: 'RESERVED',
          orderId: params.orderId,
          reservedAt: new Date(),
        },
      })

      const reservedKobo =
        updated.amountKobo > params.eligibleSubtotalKobo
          ? params.eligibleSubtotalKobo
          : updated.amountKobo

      return {
        reservedKobo,
        voucher: updated as unknown as UserOrderVoucher,
        alreadyReserved: false,
      }
    })
  }

  async redeemReservedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ redeemedKobo: bigint; alreadyRedeemed: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const existingRedeemed = await tx.upward_user_voucher.findFirst({
        where: { orderId, status: 'REDEEMED' },
      })
      if (existingRedeemed) {
        return { redeemedKobo: existingRedeemed.amountKobo, alreadyRedeemed: true }
      }

      const reserved = await tx.upward_user_voucher.findFirst({
        where: { orderId, status: 'RESERVED' },
      })
      if (!reserved) {
        return { redeemedKobo: 0n, alreadyRedeemed: false }
      }

      await tx.upward_user_voucher.update({
        where: { id: reserved.id },
        data: {
          status: 'REDEEMED',
          redeemedAt: new Date(),
        },
      })

      return { redeemedKobo: reserved.amountKobo, alreadyRedeemed: false }
    })
  }

  async releaseReservedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ releasedKobo: bigint; alreadyReleased: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const reserved = await tx.upward_user_voucher.findFirst({
        where: { orderId, status: 'RESERVED' },
      })
      if (!reserved) {
        return { releasedKobo: 0n, alreadyReleased: true }
      }

      await tx.upward_user_voucher.update({
        where: { id: reserved.id },
        data: {
          status: 'AVAILABLE',
          orderId: null,
          reservedAt: null,
        },
      })

      return { releasedKobo: reserved.amountKobo, alreadyReleased: false }
    })
  }

  async refundRedeemedOrderVoucherForOrder(
    orderId: number,
  ): Promise<{ refundedKobo: bigint; alreadyRefunded: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const redeemed = await tx.upward_user_voucher.findFirst({
        where: { orderId, status: 'REDEEMED' },
      })
      if (!redeemed) {
        return { refundedKobo: 0n, alreadyRefunded: true }
      }

      await tx.upward_user_voucher.update({
        where: { id: redeemed.id },
        data: {
          status: 'AVAILABLE',
          orderId: null,
          reservedAt: null,
          redeemedAt: null,
        },
      })

      return { refundedKobo: redeemed.amountKobo, alreadyRefunded: false }
    })
  }
}
