import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceSettlementAccountDto } from '../dtos/alliance-bulk-listing.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';
import { queuePendingAgentCommissionSplits } from '../utils/alliance-settlement-splits.util';

@Injectable()
export class CreateAllianceSettlementAccountUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(dto: CreateAllianceSettlementAccountDto, actor: PmActorContext) {
    if (actor.isEmployee) {
      throw new ForbiddenException(
        'Only the account owner can add or modify rent settlement bank accounts.',
      );
    }
    const pmId = actor.ownerPmId;
    const policy = await resolveAlliancePublishPolicy(this.prisma, pmId);

    if (policy.isSupervisedSubAgent) {
      throw new ForbiddenException(
        'Sub-agents cannot create rent settlement accounts. Rent settles to your Principal.',
      );
    }

    const accountNumber = dto.accountNumber.trim();
    if (!/^\d{10}$/.test(accountNumber)) {
      throw new BadRequestException('Account number must be a valid 10-digit NUBAN number');
    }

    const existingCount = await (this.prisma as any).upward_settlement_account.count({
      where: { pmId },
    });
    const shouldBePrimary = dto.isPrimary === true || existingCount === 0;

    const created = await this.prisma.$transaction(async (tx: any) => {
      if (shouldBePrimary && existingCount > 0) {
        await tx.upward_settlement_account.updateMany({
          where: { pmId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const manualAccount = await tx.upward_manual_account.create({
        data: {
          pmId,
          bankName: dto.bankName.trim(),
          bankCode: dto.bankCode?.trim() || null,
          accountNumber,
          accountName: dto.accountName.trim(),
          title: dto.title?.trim() || dto.bankName.trim(),
          isPrimary: shouldBePrimary,
        },
      });

      const settlement = await tx.upward_settlement_account.create({
        data: {
          pmId,
          manualAccountId: manualAccount.id,
          title: dto.title?.trim() || `${dto.bankName.trim()} (${accountNumber.slice(-4)})`,
          isPrimary: shouldBePrimary,
          origin: policy.source, // Cleanly tags UPWARD_PM | GOOD_TENANTS | ALLIANCE_DIRECT
        },
        include: {
          manualAccount: {
            select: {
              bankName: true,
              bankCode: true,
              accountNumber: true,
              accountName: true,
            },
          },
        },
      });

      return settlement;
    });

    const resolvedBankCode = created.manualAccount?.bankCode || dto.bankCode?.trim() || null;
    if (resolvedBankCode) {
      await queuePendingAgentCommissionSplits(this.prisma, this.encryption, pmId, {
        manualAccountId: created.manualAccountId ?? null,
        bankName: created.manualAccount?.bankName || dto.bankName.trim(),
        bankCode: resolvedBankCode,
        accountNumber,
        accountName: created.manualAccount?.accountName || dto.accountName.trim(),
      }).catch(() => undefined);
    }

    return {
      id: created.id,
      uuid: created.uuid,
      title: created.title,
      origin: created.origin,
      isPrimary: created.isPrimary,
      bankName: created.manualAccount?.bankName || dto.bankName.trim(),
      bankCode: resolvedBankCode,
      accountNumber: created.manualAccount?.accountNumber || accountNumber,
      accountName: created.manualAccount?.accountName || dto.accountName.trim(),
    };
  }
}
