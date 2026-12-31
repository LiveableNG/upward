import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { QuickCreateAlliancePropertyDto } from '../dtos/alliance-bulk-listing.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';

@Injectable()
export class QuickCreateAlliancePropertyUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: QuickCreateAlliancePropertyDto, actor: PmActorContext) {
    if (actor.isEmployee && actor.accessLevel === 'CUSTOM') {
      throw new ForbiddenException(
        'Only the account owner or Admin team members can create new company properties.',
      );
    }
    const pmId = actor.ownerPmId;
    const policy = await resolveAlliancePublishPolicy(this.prisma, pmId);

    const publishUnderPrincipal = Boolean(
      dto.publishUnderPrincipal && policy.isApprovedSubAgent && policy.linkedPrincipalPmId,
    );
    const effectiveOwnerPmId = publishUnderPrincipal
      ? (policy.linkedPrincipalPmId as number)
      : pmId;
    const effectiveOwnerSource = publishUnderPrincipal
      ? policy.principalSource
      : policy.source;

    if (!effectiveOwnerPmId || effectiveOwnerSource !== 'UPWARD_PM') {
      throw new ForbiddenException(
        'Upgrade to Upward PM (or publish under an Upward PM Principal) to create Upward PM properties',
      );
    }

    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Property name is required');
    }

    // Strictly validate that any chosen settlementAccountId or splitProfileId belongs to effectiveOwnerPmId
    let validatedSettlementAccountId: number | null = null;
    let validatedSplitProfileId: number | null = null;

    if (publishUnderPrincipal) {
      validatedSettlementAccountId = policy.lockedSettlementAccountId ?? null;
      validatedSplitProfileId = null;
    } else if (dto.splitProfileId) {
      const sp = await (this.prisma as any).upward_pm_split_profile.findFirst({
        where: { id: dto.splitProfileId, pmId: effectiveOwnerPmId },
        select: { id: true },
      });
      if (!sp) {
        throw new ForbiddenException('Selected split profile does not belong to this agency');
      }
      validatedSplitProfileId = sp.id;
    } else if (dto.settlementAccountId) {
      const acc = await (this.prisma as any).upward_settlement_account.findFirst({
        where: { id: dto.settlementAccountId, pmId: effectiveOwnerPmId },
        select: { id: true },
      });
      if (!acc) {
        throw new ForbiddenException('Selected settlement account does not belong to this agency');
      }
      validatedSettlementAccountId = acc.id;
    }

    const created = await (this.prisma as any).upward_pm_property.create({
      data: {
        pmId: effectiveOwnerPmId,
        name,
        address: dto.address?.trim() || null,
        area: dto.area?.trim() || null,
        state: dto.state?.trim() || 'Lagos',
        country: 'Nigeria',
        propertyType: dto.propertyType?.trim() || 'Apartment',
        settlementAccountId: validatedSettlementAccountId,
        splitProfileId: validatedSplitProfileId,
      },
      select: {
        id: true,
        uuid: true,
        name: true,
        address: true,
        area: true,
        state: true,
        country: true,
        propertyType: true,
        settlementAccountId: true,
        splitProfileId: true,
      },
    });

    return {
      ...created,
      address: created.address || '',
      area: created.area || '',
      state: created.state || 'Lagos',
      propertyType: created.propertyType || 'Apartment',
      vacantUnits: [],
    };
  }
}
