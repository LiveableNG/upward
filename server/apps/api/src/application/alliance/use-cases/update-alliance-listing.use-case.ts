import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  IAllianceListingRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UpdateAllianceListingDto } from '../dtos/alliance-listing.dto';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';
import { sanitizePackageFees } from '../utils/alliance-stage1-offer.util';
import { sanitizeShortletConfigOrNull } from '../utils/alliance-shortlet.util';

@Injectable()
export class UpdateAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    private readonly activityLog: ActivityLogService,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(listingUuid: string, dto: UpdateAllianceListingDto, actor: PmActorContext) {
    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }
    const isOwner = listing.pmId === actor.ownerPmId;
    const isPrincipalModerator =
      !isOwner &&
      this.prisma &&
      (await isPrincipalOfListingOwner(this.prisma, actor.ownerPmId, listing.pmId));
    if (!isOwner && !isPrincipalModerator) {
      throw new NotFoundException('Alliance listing not found');
    }

    if (isOwner) {
      await assertEmployeeListingAccess(this.prisma, actor, listing);
    }

    if (listing.status === 'ARCHIVED') {
      throw new BadRequestException('Archived listings cannot be updated');
    }

    const updatePayload: any = {};
    if (dto.title !== undefined) updatePayload.title = dto.title.trim();
    if (dto.description !== undefined) updatePayload.description = dto.description?.trim() || null;
    if (dto.currency !== undefined) updatePayload.currency = dto.currency;
    if (dto.price !== undefined) updatePayload.price = dto.price;
    if (dto.intent !== undefined) updatePayload.intent = dto.intent;
    const effectiveIntent = dto.intent ?? listing.intent;
    if (effectiveIntent !== 'RENT') {
      updatePayload.allowFlexibleRent = false;
    }
    if (dto.shortletConfig !== undefined || dto.intent !== undefined) {
      const mergedShortletConfig =
        dto.shortletConfig !== undefined
          ? dto.shortletConfig === null
            ? null
            : {
                ...(listing.shortletConfig && typeof listing.shortletConfig === 'object'
                  ? listing.shortletConfig
                  : {}),
                ...dto.shortletConfig,
              }
          : listing.shortletConfig;
      updatePayload.shortletConfig = sanitizeShortletConfigOrNull(
        effectiveIntent,
        mergedShortletConfig,
      );
    }
    if (dto.titleDocumentType !== undefined || dto.intent !== undefined) {
      updatePayload.titleDocumentType =
        effectiveIntent === 'SALE'
          ? (dto.titleDocumentType !== undefined
              ? dto.titleDocumentType?.trim() || null
              : listing.titleDocumentType ?? null)
          : null;
    }
    if (dto.visibility !== undefined) updatePayload.visibility = dto.visibility;
    if (dto.address !== undefined) updatePayload.address = dto.address?.trim() || null;
    if (dto.city !== undefined) updatePayload.city = dto.city?.trim() || null;
    if (dto.state !== undefined) updatePayload.state = dto.state?.trim() || null;
    if (dto.country !== undefined) updatePayload.country = dto.country?.trim() || 'Nigeria';
    if (dto.propertyType !== undefined) updatePayload.propertyType = dto.propertyType?.trim() || null;
    if (dto.bedrooms !== undefined) updatePayload.bedrooms = dto.bedrooms;
    if (dto.bathrooms !== undefined) updatePayload.bathrooms = dto.bathrooms;
    if (dto.allowFlexibleRent !== undefined) updatePayload.allowFlexibleRent = dto.allowFlexibleRent;
    if (dto.allowedPaymentPlans !== undefined) updatePayload.allowedPaymentPlans = dto.allowedPaymentPlans;
    if (dto.coBrokerCommissionType !== undefined) updatePayload.coBrokerCommissionType = dto.coBrokerCommissionType;
    if (dto.coBrokerCommissionRate !== undefined) updatePayload.coBrokerCommissionRate = dto.coBrokerCommissionRate;
    if (dto.subAgentCommissionRate !== undefined) updatePayload.subAgentCommissionRate = dto.subAgentCommissionRate;
    if (dto.includeCommissionInTotal !== undefined) updatePayload.includeCommissionInTotal = dto.includeCommissionInTotal;
    if (dto.shareWithParent !== undefined) updatePayload.shareWithParent = dto.shareWithParent;
    if (dto.packageFees !== undefined) {
      updatePayload.packageFees = sanitizePackageFees(dto.packageFees);
    }
    if (dto.documentTemplateId !== undefined) {
      if (dto.documentTemplateId === null) {
        updatePayload.documentTemplateId = null;
      } else if (this.prisma) {
        const tplOwnerPmId = isPrincipalModerator ? actor.ownerPmId : listing.pmId;
        const tpl = await (this.prisma as any).upward_pm_document_template.findFirst({
          where: { id: dto.documentTemplateId, pmId: tplOwnerPmId },
          select: { id: true },
        });
        if (!tpl) {
          throw new BadRequestException(
            'Selected contract template does not belong to your account.',
          );
        }
        updatePayload.documentTemplateId = tpl.id;
      }
    }

    const updated = await this.listingRepo.update(listing.id, updatePayload);

    await this.activityLog.log({
      pmId: actor.ownerPmId,
      employeeId: actor.isEmployee ? actor.employeeId : undefined,
      ownerPmId: actor.ownerPmId,
      action: 'UPDATE_ALLIANCE_LISTING',
      entityType: 'ALLIANCE_LISTING',
      entityId: listing.uuid,
      description: `Updated Alliance listing presentation details for "${updated.title}"`,
      metadata: { updatePayload },
    });

    return updated;
  }
}
