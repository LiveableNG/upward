import {
  Inject,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  IAllianceListingRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { resolveListingCreatorsMap } from '../utils/alliance-employee-scope.util';
import {
  getConfirmedShortletDateRanges,
  getHostShortletBookings,
  sanitizeShortletConfigOrNull,
} from '../utils/alliance-shortlet.util';

@Injectable()
export class GetAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
  ) {}

  async execute(listingUuid: string, actor: PmActorContext) {
    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }
    const isOwner = listing.pmId === actor.ownerPmId;
    const isPrincipalModerator =
      !isOwner && (await isPrincipalOfListingOwner(this.prisma, actor.ownerPmId, listing.pmId));
    if (!isOwner && !isPrincipalModerator) {
      throw new NotFoundException('Alliance listing not found');
    }

    // If employee with CUSTOM access and linked inventory, verify property assignment
    if (actor.isEmployee && actor.accessLevel === 'CUSTOM' && actor.employeeId) {
      if (listing.targetPropertyId) {
        const assignment = await (this.prisma as any).upward_pm_employee_property.findFirst({
          where: { employeeId: actor.employeeId, propertyId: listing.targetPropertyId },
        });
        if (!assignment) {
          throw new ForbiddenException('You do not have access to this listing');
        }
      } else if (listing.targetUnitId) {
        const unit = await this.prisma.upward_pm_unit.findUnique({
          where: { id: listing.targetUnitId },
          select: { propertyId: true },
        });
        if (unit) {
          const assignment = await (this.prisma as any).upward_pm_employee_property.findFirst({
            where: { employeeId: actor.employeeId, propertyId: unit.propertyId },
          });
          if (!assignment) {
            throw new ForbiddenException('You do not have access to this listing');
          }
        }
      }
    }

    if (listing.media && listing.media.length > 0) {
      const signedMedia = await Promise.all(
        listing.media.map(async (m) => ({
          ...m,
          publicUrl: await this.s3Service.getDownloadUrl(m.storageKey || m.publicUrl),
        })),
      );
      listing.media = signedMedia.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }

    let createdBy = null;
    if (isOwner) {
      const creatorsMap = await resolveListingCreatorsMap(
        this.prisma,
        actor.ownerPmId,
        [listing.uuid],
      );
      createdBy = creatorsMap.get(listing.uuid) ?? null;
    }

    let documentTemplate: { id: number; uuid: string; name: string; type: string } | null = null;
    if (listing.documentTemplateId) {
      try {
        documentTemplate = await (this.prisma as any).upward_pm_document_template.findUnique({
          where: { id: listing.documentTemplateId },
          select: { id: true, uuid: true, name: true, type: true },
        });
      } catch {
        documentTemplate = null;
      }
    }

    const normalizedShortletConfig = sanitizeShortletConfigOrNull(
      listing.intent,
      listing.shortletConfig,
    );
    const shortletBookings =
      listing.intent === 'SHORTLET'
        ? await getHostShortletBookings(this.prisma, listing.id)
        : undefined;
    const bookedDateRanges =
      listing.intent === 'SHORTLET'
        ? await getConfirmedShortletDateRanges(
            this.prisma,
            listing.id,
            undefined,
            normalizedShortletConfig,
          )
        : undefined;

    return {
      ...listing,
      shortletConfig: normalizedShortletConfig,
      shortletBookings,
      bookedDateRanges,
      createdBy,
      documentTemplate,
    };
  }
}
