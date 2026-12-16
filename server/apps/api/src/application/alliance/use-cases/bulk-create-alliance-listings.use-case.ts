/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { BulkCreateAllianceListingsDto } from '../dtos/alliance-bulk-listing.dto';

@Injectable()
export class BulkCreateAllianceListingsUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(dto: BulkCreateAllianceListingsDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;
    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    if (!dto.units || dto.units.length === 0 || dto.units.length > 10) {
      throw new BadRequestException('Bulk upload supports between 1 and 10 units at a time');
    }

    const now = new Date();

    const createdListings = await this.prisma.$transaction(async (tx: any) => {
      const results = [];

      for (const unit of dto.units) {
        const shouldPublish = Boolean(unit.publishImmediately);
        const plans =
          unit.allowFlexibleRent && unit.allowedPaymentPlans?.length
            ? Array.from(new Set(['ANNUAL', ...unit.allowedPaymentPlans]))
            : ['ANNUAL'];

        const listing = await tx.upward_alliance_listing.create({
          data: {
            pmId,
            sourceType: 'INDEPENDENT',
            targetType: unit.targetType || 'UNIT',
            intent: unit.intent || 'RENT',
            status: shouldPublish ? 'PUBLISHED' : 'DRAFT',
            visibility: unit.visibility || 'ALLIANCE',
            title: unit.title.trim(),
            description: unit.description?.trim() || null,
            currency: unit.currency || 'NGN',
            price: unit.price ?? 0,
            address: unit.address?.trim() || null,
            city: unit.city?.trim() || null,
            state: unit.state?.trim() || null,
            country: unit.country?.trim() || 'Nigeria',
            propertyType: unit.propertyType?.trim() || null,
            bedrooms: unit.bedrooms ?? null,
            bathrooms: unit.bathrooms ?? null,
            allowFlexibleRent: Boolean(unit.allowFlexibleRent),
            allowedPaymentPlans: plans,
            coBrokerCommissionType: unit.coBrokerCommissionType ?? null,
            coBrokerCommissionRate: unit.coBrokerCommissionRate ?? null,
            subAgentCommissionRate: unit.subAgentCommissionRate ?? null,
            shareWithParent: unit.shareWithParent ?? true,
            publishedAt: shouldPublish ? now : null,
            media: unit.media?.length
              ? {
                  create: unit.media.map((m, idx) => ({
                    storageKey: m.storageKey,
                    publicUrl: m.publicUrl,
                    mimeType: m.mimeType,
                    fileSize: m.fileSize,
                    sortOrder: idx,
                  })),
                }
              : undefined,
          },
          include: {
            media: { orderBy: { sortOrder: 'asc' } },
          },
        });

        results.push(listing);
      }

      return results;
    });

    return {
      count: createdListings.length,
      items: createdListings,
    };
  }
}
