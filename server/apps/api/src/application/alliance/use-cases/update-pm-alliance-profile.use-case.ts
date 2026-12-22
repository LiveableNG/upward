import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import {
  PROPERTY_MANAGER_REPOSITORY,
  PropertyManagerRepository,
} from '../../../domains/pm/property-manager.repository';
import { UpdatePmAllianceProfileDto } from '../dtos/alliance.dto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { queuePendingAgentCommissionSplits } from '../utils/alliance-settlement-splits.util';

@Injectable()
export class UpdatePmAllianceProfileUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(PROPERTY_MANAGER_REPOSITORY)
    private readonly pmRepo: PropertyManagerRepository,
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(pmId: number, dto: UpdatePmAllianceProfileDto) {
    const pm = await this.prisma.upward_property_manager.findUnique({
      where: { id: pmId },
      select: { id: true },
    });

    if (!pm) {
      throw new NotFoundException('Property manager not found');
    }

    const profile = await this.profileRepo.ensureProfile(pmId);
    const source = profile.source || 'UPWARD_PM';

    const hasPayoutFields =
      dto.bankName !== undefined ||
      dto.bankCode !== undefined ||
      dto.accountNumber !== undefined ||
      dto.accountName !== undefined;

    if (hasPayoutFields) {
      if (source === 'UPWARD_PM') {
        throw new ForbiddenException(
          'Upward PM partners manage settlement accounts in Upward PM Settings.',
        );
      }

      const bankName = dto.bankName?.trim();
      const bankCode = dto.bankCode?.trim();
      const accountNumber = dto.accountNumber?.trim();
      const accountName = dto.accountName?.trim();

      if (!bankName || !bankCode || !accountNumber || !accountName) {
        throw new BadRequestException(
          'Bank, 10-digit account number, and verified account name are all required to save your commission payout account.',
        );
      }

      await this.pmRepo.update(pmId, {
        bankName,
        bankCode,
        accountNumber,
        accountName,
      });

      // Automatically queue any previously EARNED commissions awaiting a payout account
      await queuePendingAgentCommissionSplits(this.prisma, this.encryption, pmId, {
        bankName,
        bankCode,
        accountNumber,
        accountName,
      }).catch(() => undefined);
    }

    const updatePayload: { pmTitle?: string; bio?: string } = {};
    if (dto.pmTitle !== undefined) {
      updatePayload.pmTitle = dto.pmTitle.trim() || undefined;
    }
    if (dto.bio !== undefined) {
      updatePayload.bio = dto.bio.trim() || undefined;
    }

    if (Object.keys(updatePayload).length > 0) {
      return this.profileRepo.update(pmId, updatePayload);
    }

    return profile;
  }
}
