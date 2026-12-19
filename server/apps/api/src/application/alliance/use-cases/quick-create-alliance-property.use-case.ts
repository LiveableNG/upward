import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { QuickCreateAlliancePropertyDto } from '../dtos/alliance-bulk-listing.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';

@Injectable()
export class QuickCreateAlliancePropertyUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: QuickCreateAlliancePropertyDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;
    const policy = await resolveAlliancePublishPolicy(this.prisma, pmId);

    if (policy.source !== 'UPWARD_PM' || policy.isSupervisedSubAgent) {
      throw new ForbiddenException(
        'Only Upward PM Principals can quick-create canonical Upward PM properties',
      );
    }

    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Property name is required');
    }

    const created = await (this.prisma as any).upward_pm_property.create({
      data: {
        pmId,
        name,
        address: dto.address?.trim() || null,
        area: dto.area?.trim() || null,
        state: dto.state?.trim() || 'Lagos',
        country: 'Nigeria',
        propertyType: dto.propertyType?.trim() || 'Apartment',
        settlementAccountId: dto.settlementAccountId ?? null,
        splitProfileId: dto.splitProfileId ?? null,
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
