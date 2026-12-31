import {
  Inject,
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceListingRepository,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ActivityLogService } from '../../../shared/application/activity-log.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceListingDto } from '../dtos/alliance-listing.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';
import { sanitizePackageFees } from '../utils/alliance-stage1-offer.util';
import { sanitizeShortletConfigOrNull } from '../utils/alliance-shortlet.util';

@Injectable()
export class CreateAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async execute(dto: CreateAllianceListingDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    // 1. Verify Alliance enablement & actor publishing policy
    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }
    const policy = await resolveAlliancePublishPolicy(this.prisma, pmId);

    const publishUnderPrincipal = Boolean(
      dto.publishUnderPrincipal && policy.isApprovedSubAgent && policy.linkedPrincipalPmId,
    );
    const listingOwnerPmId = publishUnderPrincipal
      ? (policy.linkedPrincipalPmId as number)
      : pmId;

    let targetPropertyId: number | null = null;
    let targetUnitId: number | null = null;

    // 2. Validate source/target combinations
    if (dto.sourceType === 'LINKED_INVENTORY') {
      if (
        !publishUnderPrincipal &&
        (actor.identitySource === 'GOOD_TENANTS' || profile.source === 'GOOD_TENANTS')
      ) {
        throw new ForbiddenException(
          'Good Tenants accounts can only create independent Alliance listings',
        );
      }
      if (dto.targetType === 'PROPERTY') {
        if (!dto.targetPropertyUuid) {
          throw new BadRequestException('targetPropertyUuid is required for linked property listings');
        }
        if (dto.targetUnitUuid) {
          throw new BadRequestException('targetUnitUuid must not be provided for property listings');
        }

        const property = await this.prisma.upward_pm_property.findUnique({
          where: { uuid: dto.targetPropertyUuid },
          select: { id: true, pmId: true, name: true, address: true, state: true, country: true },
        });

        if (!property || property.pmId !== listingOwnerPmId) {
          throw new NotFoundException('Canonical property not found in your inventory');
        }

        // Validate employee assignment if custom access
        if (!publishUnderPrincipal && actor.isEmployee && actor.accessLevel === 'CUSTOM' && actor.employeeId) {
          const assignment = await (this.prisma as any).upward_pm_employee_property.findFirst({
            where: { employeeId: actor.employeeId, propertyId: property.id },
          });
          if (!assignment) {
            throw new ForbiddenException('You do not have access to this property');
          }
        }

        targetPropertyId = property.id;
      } else if (dto.targetType === 'UNIT') {
        if (!dto.targetUnitUuid) {
          throw new BadRequestException('targetUnitUuid is required for linked unit listings');
        }
        if (dto.targetPropertyUuid) {
          throw new BadRequestException('targetPropertyUuid must not be explicitly set for unit listings');
        }

        const unit = await this.prisma.upward_pm_unit.findUnique({
          where: { uuid: dto.targetUnitUuid },
          select: {
            id: true,
            propertyId: true,
            unitName: true,
            rentAmount: true,
            currency: true,
            property: { select: { id: true, pmId: true, name: true, address: true } },
          },
        });

        if (!unit || unit.property.pmId !== listingOwnerPmId) {
          throw new NotFoundException('Canonical unit not found in your inventory');
        }

        if (!publishUnderPrincipal && actor.isEmployee && actor.accessLevel === 'CUSTOM' && actor.employeeId) {
          const assignment = await (this.prisma as any).upward_pm_employee_property.findFirst({
            where: { employeeId: actor.employeeId, propertyId: unit.property.id },
          });
          if (!assignment) {
            throw new ForbiddenException('You do not have access to this unit');
          }
        }

        targetUnitId = unit.id;
      }
    } else if (dto.sourceType === 'INDEPENDENT') {
      if (dto.targetPropertyUuid || dto.targetUnitUuid) {
        throw new BadRequestException('Independent listings must not reference canonical inventory');
      }
    }

    // For UPWARD_PM owners (or sub-agents publishing under an UPWARD_PM Principal),
    // automatically find-or-create a canonical property + unit so My Home onboarding
    // and future rent renewals work cleanly without duplicate buildings.
    const resolvedIntent = dto.intent || 'RENT';
    const shouldAutoLinkPmUnit = resolvedIntent === 'RENT';
    const effectiveOwnerSource = publishUnderPrincipal ? policy.principalSource : policy.source;
    let resolvedSourceType = dto.sourceType;
    if (shouldAutoLinkPmUnit && effectiveOwnerSource === 'UPWARD_PM' && !targetPropertyId && !targetUnitId) {
      const cleanAddress = dto.address?.trim() || '';
      const cleanCity = dto.city?.trim() || '';
      const cleanState = dto.state?.trim() || 'Lagos';
      let existingProp: { id: number } | null = null;
      if (cleanAddress || cleanCity) {
        const orConds: any[] = [];
        if (cleanAddress) {
          orConds.push({ address: { equals: cleanAddress, mode: 'insensitive' } });
          orConds.push({ name: { equals: cleanAddress, mode: 'insensitive' } });
        } else if (cleanCity) {
          orConds.push({ name: { equals: `${cleanCity} Property`, mode: 'insensitive' } });
        }
        existingProp = await (this.prisma as any).upward_pm_property.findFirst({
          where: {
            pmId: listingOwnerPmId,
            ...(orConds.length ? { OR: orConds } : {}),
            ...(cleanCity ? { area: { equals: cleanCity, mode: 'insensitive' } } : {}),
            state: { equals: cleanState, mode: 'insensitive' },
          },
          select: { id: true },
        });
      }
      if (existingProp) {
        targetPropertyId = existingProp.id;
      } else {
        const createdProp = await (this.prisma as any).upward_pm_property.create({
          data: {
            pmId: listingOwnerPmId,
            name:
              cleanAddress ||
              (cleanCity ? `${cleanCity} Property` : dto.title.trim().slice(0, 120)),
            address: cleanAddress || null,
            area: cleanCity || null,
            state: cleanState,
            country: dto.country?.trim() || 'Nigeria',
            propertyType: dto.propertyType?.trim() || 'Apartment',
            settlementAccountId: publishUnderPrincipal ? policy.lockedSettlementAccountId : null,
          },
          select: { id: true },
        });
        targetPropertyId = createdProp.id;
      }

      const createdPmUnit = await (this.prisma as any).upward_pm_unit.create({
        data: {
          propertyId: targetPropertyId,
          unitName: dto.title.trim().slice(0, 120),
          unitType: dto.propertyType?.trim() || 'Apartment',
          rentAmount: dto.price ?? 0,
          status: 'VACANT',
        },
        select: { id: true },
      });
      targetUnitId = createdPmUnit.id;
      resolvedSourceType = 'LINKED_INVENTORY';
    }

    const sanitizedPackageFees = sanitizePackageFees(dto.packageFees);
    let validatedTemplateId: number | null = null;
    if (dto.documentTemplateId) {
      const tpl = await (this.prisma as any).upward_pm_document_template.findFirst({
        where: { id: dto.documentTemplateId, pmId: listingOwnerPmId },
        select: { id: true },
      });
      if (!tpl) {
        throw new BadRequestException(
          'Selected contract template does not belong to this listing owner.',
        );
      }
      validatedTemplateId = tpl.id;
    }

    // 3. Create listing in DRAFT status
    const listing = await this.listingRepo.create({
      pmId: listingOwnerPmId,
      sourceType: resolvedSourceType,
      targetType: dto.targetType,
      intent: resolvedIntent,
      visibility: dto.visibility || 'ALLIANCE',
      targetPropertyId,
      targetUnitId,
      externalPropertyId:
        effectiveOwnerSource === 'GOOD_TENANTS' ? dto.externalPropertyId?.trim() || null : null,
      externalUnitId:
        effectiveOwnerSource === 'GOOD_TENANTS' ? dto.externalUnitId?.trim() || null : null,
      externalPropertyLabel:
        effectiveOwnerSource === 'GOOD_TENANTS' ? dto.externalPropertyLabel?.trim() || null : null,
      externalUnitName:
        effectiveOwnerSource === 'GOOD_TENANTS' ? dto.externalUnitName?.trim() || null : null,
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      currency: dto.currency || 'NGN',
      price: dto.price ?? 0,
      address: dto.address?.trim() || null,
      city: dto.city?.trim() || null,
      state: dto.state?.trim() || null,
      country: dto.country?.trim() || 'Nigeria',
      propertyType: dto.propertyType?.trim() || null,
      bedrooms: dto.bedrooms ?? null,
      bathrooms: dto.bathrooms ?? null,
      allowFlexibleRent: resolvedIntent === 'RENT' ? (dto.allowFlexibleRent ?? false) : false,
      allowedPaymentPlans:
        resolvedIntent === 'RENT' && dto.allowedPaymentPlans?.length
          ? dto.allowedPaymentPlans
          : ['ANNUAL'],
      coBrokerCommissionType: dto.coBrokerCommissionType ?? 'FIXED',
      coBrokerCommissionRate: dto.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: policy.isApprovedSubAgent ? 0 : (dto.subAgentCommissionRate ?? null),
      includeCommissionInTotal: dto.includeCommissionInTotal ?? false,
      shareWithParent: publishUnderPrincipal,
      settlementAccountId: publishUnderPrincipal && !targetPropertyId
        ? policy.lockedSettlementAccountId
        : undefined,
      packageFees: sanitizedPackageFees,
      documentTemplateId: validatedTemplateId,
      shortletConfig: sanitizeShortletConfigOrNull(resolvedIntent, dto.shortletConfig),
      titleDocumentType:
        resolvedIntent === 'SALE' ? dto.titleDocumentType?.trim() || null : null,
    });

    // 4. Activity Log
    await this.activityLog.log({
      pmId: actor.ownerPmId,
      employeeId: actor.isEmployee ? actor.employeeId : undefined,
      ownerPmId: pmId,
      action: 'CREATE_ALLIANCE_LISTING',
      entityType: 'ALLIANCE_LISTING',
      entityId: listing.uuid,
      description: `Created Alliance draft listing "${listing.title}" (${listing.targetType}, ${listing.sourceType})`,
      metadata: {
        sourceType: listing.sourceType,
        targetType: listing.targetType,
        intent: listing.intent,
        price: listing.price,
      },
    });

    return listing;
  }
}
