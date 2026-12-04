import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomBytes } from 'crypto'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { AdminReverseVoucherDto } from '../dto/voucher.dto'

@Injectable()
export class AdminReverseVoucherUseCase {
  constructor(
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo: VoucherRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(params: {
    userIdentifier: string
    adminId: string
    dto: AdminReverseVoucherDto
  }) {
    const { userIdentifier, adminId, dto } = params
    const numericId = Number(userIdentifier)
    const user = await this.prisma.upward_user.findFirst({
      where:
        Number.isInteger(numericId) && numericId > 0
          ? { OR: [{ id: numericId }, { uuid: userIdentifier }] }
          : { uuid: userIdentifier },
      select: { id: true, uuid: true, email: true, firstName: true, lastName: true },
    })

    if (!user) {
      throw new NotFoundException(`User '${userIdentifier}' not found`)
    }

    const amountKobo = BigInt(Math.round(dto.amountNaira * 100))
    if (amountKobo <= 0n) {
      throw new BadRequestException('Reversal amount must be greater than zero')
    }

    const reason = dto.reason.trim()
    if (!reason) {
      throw new BadRequestException('Reversal reason is required')
    }

    const idempotencyKey =
      dto.idempotencyKey?.trim() ||
      `ADMIN_REVERSAL:${adminId}:${user.id}:${Date.now()}:${randomBytes(4).toString('hex')}`

    try {
      const result = await this.voucherRepo.reverseVoucher({
        userId: user.id,
        amountKobo,
        idempotencyKey,
        grantedByAdminId: adminId,
        reason,
      })

      return {
        alreadyApplied: result.alreadyApplied,
        wallet: {
          availableBalanceKobo: result.wallet.availableBalanceKobo.toString(),
          availableBalanceNaira: Number(result.wallet.availableBalanceKobo) / 100,
          reservedBalanceKobo: result.wallet.reservedBalanceKobo.toString(),
          reservedBalanceNaira: Number(result.wallet.reservedBalanceKobo) / 100,
        },
        entry: {
          uuid: result.entry.uuid,
          type: result.entry.type,
          amountKobo: result.entry.amountKobo.toString(),
          amountNaira: Number(result.entry.amountKobo) / 100,
          reason: result.entry.reason,
          createdAt: result.entry.createdAt,
        },
      }
    } catch (err: any) {
      if (err?.message === 'INSUFFICIENT_VOUCHER_BALANCE') {
        throw new BadRequestException(
          'Reversal amount exceeds user available voucher balance',
        )
      }
      throw err
    }
  }
}
