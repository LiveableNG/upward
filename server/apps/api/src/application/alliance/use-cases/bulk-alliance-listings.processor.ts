import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import {
  ALLIANCE_BULK_LISTINGS_QUEUE,
  BulkAllianceListingUnitInput,
  BulkAllianceListingsJobData,
  BulkAllianceListingsJobError,
  BulkAllianceListingsJobProgress,
} from '../../../shared/infrastructure/queue/queue.constants';
import { sanitizePackageFees } from '../utils/alliance-stage1-offer.util';
import { sanitizeShortletConfigOrNull } from '../utils/alliance-shortlet.util';

export async function createSingleAllianceBulkListing(
  prisma: PrismaService,
  pmId: number,
  unit: BulkAllianceListingUnitInput,
  now: Date,
  employeeId?: number,
  createdBySubAgentPmId?: number,
) {
  const resolvedIntent = unit.intent || 'RENT';
  const shouldPublish = Boolean(unit.publishImmediately);
  const plans =
    resolvedIntent === 'RENT' && unit.allowFlexibleRent && unit.allowedPaymentPlans?.length
      ? Array.from(new Set(['ANNUAL', ...unit.allowedPaymentPlans]))
      : ['ANNUAL'];

  let sourceType: 'LINKED_INVENTORY' | 'INDEPENDENT' = 'INDEPENDENT';
  let targetPropertyId: number | null = null;
  let targetUnitId: number | null = null;
  let resolvedAddress = unit.address?.trim() || null;
  let resolvedCity = unit.city?.trim() || null;
  let resolvedState = unit.state?.trim() || null;
  let resolvedCountry = unit.country?.trim() || 'Nigeria';
  let resolvedPropertyType = unit.propertyType?.trim() || null;
  let resolvedSettlementAccountId: number | null = unit.settlementAccountId ?? null;
  let resolvedSplitProfileId: number | null = unit.splitProfileId ?? null;

  // Canonical Upward PM sync: if targetPropertyUuid is provided, inherit property metadata
  // and either link an existing vacant unit OR atomically create the canonical upward_pm_unit
  // so tenant onboarding into Upward PM is seamless with zero duplicate data entry.
  if (unit.targetPropertyUuid) {
    const propertyOwnerPmId = unit.inventoryOwnerPmId || pmId;
    const property = await (prisma as any).upward_pm_property.findFirst({
      where: { uuid: unit.targetPropertyUuid, pmId: propertyOwnerPmId },
      select: {
        id: true,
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

    if (property) {
      sourceType = 'LINKED_INVENTORY';
      targetPropertyId = property.id;
      resolvedAddress = resolvedAddress || property.address || null;
      resolvedCity = resolvedCity || property.area || null;
      resolvedState = resolvedState || property.state || null;
      resolvedCountry = resolvedCountry || property.country || 'Nigeria';
      resolvedPropertyType = resolvedPropertyType || property.propertyType || null;

      // Inherit property payout config if unit didn't explicitly override
      if (resolvedSettlementAccountId === null && resolvedSplitProfileId === null) {
        resolvedSettlementAccountId = property.settlementAccountId ?? null;
        resolvedSplitProfileId = property.splitProfileId ?? null;
      }

      if (unit.targetUnitUuid) {
        const existingUnit = await (prisma as any).upward_pm_unit.findFirst({
          where: { uuid: unit.targetUnitUuid, propertyId: property.id },
          select: { id: true },
        });
        if (existingUnit) {
          targetUnitId = existingUnit.id;
        }
      } else if (resolvedIntent === 'RENT') {
        // Atomically create the canonical upward_pm_unit under this property (Rent only)
        const createdPmUnit = await (prisma as any).upward_pm_unit.create({
          data: {
            propertyId: property.id,
            unitName: unit.title.trim().slice(0, 120),
            unitType: resolvedPropertyType || 'Apartment',
            rentAmount: unit.price ?? 0,
            status: 'VACANT',
          },
          select: { id: true },
        });
        targetUnitId = createdPmUnit.id;
      }
    }
  }

  const sanitizedFees = sanitizePackageFees(unit.packageFees);
  let validatedTemplateId: number | null = null;
  if (unit.documentTemplateId) {
    const tplOwnerPmId = unit.inventoryOwnerPmId || pmId;
    const tpl = await (prisma as any).upward_pm_document_template
      .findFirst({
        where: { id: unit.documentTemplateId, pmId: tplOwnerPmId },
        select: { id: true },
      })
      .catch(() => null);
    if (tpl) {
      validatedTemplateId = tpl.id;
    }
  }

  const created = await (prisma as any).upward_alliance_listing.create({
    data: {
      pmId,
      sourceType,
      targetType: unit.targetType || 'UNIT',
      targetPropertyId,
      targetUnitId,
      externalPropertyId: unit.externalPropertyId?.trim() || null,
      externalUnitId: unit.externalUnitId?.trim() || null,
      externalPropertyLabel: unit.externalPropertyLabel?.trim() || null,
      externalUnitName: unit.externalUnitName?.trim() || null,
      intent: resolvedIntent,
      status: shouldPublish ? 'PUBLISHED' : 'DRAFT',
      visibility: unit.visibility || 'ALLIANCE',
      title: unit.title.trim(),
      description: unit.description?.trim() || null,
      currency: unit.currency || 'NGN',
      price: unit.price ?? 0,
      address: resolvedAddress,
      city: resolvedCity,
      state: resolvedState,
      country: resolvedCountry,
      propertyType: resolvedPropertyType,
      bedrooms: unit.bedrooms ?? null,
      bathrooms: unit.bathrooms ?? null,
      allowFlexibleRent: resolvedIntent === 'RENT' ? Boolean(unit.allowFlexibleRent) : false,
      allowedPaymentPlans: plans,
      coBrokerCommissionType: unit.coBrokerCommissionType ?? 'FIXED',
      coBrokerCommissionRate: unit.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: unit.subAgentCommissionRate ?? null,
      includeCommissionInTotal: unit.includeCommissionInTotal ?? false,
      shareWithParent: unit.shareWithParent ?? true,
      packageFees: sanitizedFees.length ? sanitizedFees : undefined,
      documentTemplateId: validatedTemplateId,
      shortletConfig: sanitizeShortletConfigOrNull(resolvedIntent, unit.shortletConfig) ?? undefined,
      titleDocumentType:
        resolvedIntent === 'SALE' ? unit.titleDocumentType?.trim() || null : null,
      settlementAccountId: resolvedSettlementAccountId,
      splitProfileId: resolvedSplitProfileId,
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
    select: {
      uuid: true,
      title: true,
      status: true,
    },
  });

  try {
    await (prisma as any).upward_pm_activity_log.create({
      data: {
        pmId,
        ownerPmId: pmId,
        employeeId: employeeId ?? null,
        action: 'CREATE_ALLIANCE_LISTING',
        entityType: 'ALLIANCE_LISTING',
        entityId: created.uuid,
        description: `Created Alliance listing "${created.title}" via bulk upload`,
        metadata: {
          sourceType,
          targetType: unit.targetType || 'UNIT',
          status: created.status,
          bulk: true,
          ...(createdBySubAgentPmId ? { createdBySubAgentPmId } : {}),
        },
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return created;
}


@Processor(ALLIANCE_BULK_LISTINGS_QUEUE, {
  concurrency: 5,
})
export class BulkAllianceListingsProcessor extends WorkerHost {
  private readonly logger = new Logger(BulkAllianceListingsProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(
    job: Job<BulkAllianceListingsJobData>,
  ): Promise<BulkAllianceListingsJobProgress> {
    const { pmId, employeeId, createdBySubAgentPmId, units } = job.data;
    const total = units.length;
    const now = new Date();

    const errors: BulkAllianceListingsJobError[] = [];
    const createdUuids: string[] = [];
    let processed = 0;

    await job.updateProgress({
      total,
      processed: 0,
      created: 0,
      failed: 0,
      errors: [],
      createdUuids: [],
    } satisfies BulkAllianceListingsJobProgress);

    for (let i = 0; i < units.length; i++) {
      const unit = units[i]!;
      try {
        const listing = await createSingleAllianceBulkListing(
          this.prisma,
          pmId,
          unit,
          now,
          employeeId,
          createdBySubAgentPmId,
        );
        createdUuids.push(listing.uuid);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to create listing';
        this.logger.warn(
          `Bulk alliance listing job ${job.id} unit #${i + 1} ("${unit.title}") failed: ${message}`,
        );
        errors.push({
          unitIndex: i,
          title: unit.title || `Unit #${i + 1}`,
          message,
        });
      }

      processed += 1;
      await job.updateProgress({
        total,
        processed,
        created: createdUuids.length,
        failed: errors.length,
        errors,
        createdUuids,
      } satisfies BulkAllianceListingsJobProgress);
    }

    return {
      total,
      processed,
      created: createdUuids.length,
      failed: errors.length,
      errors,
      createdUuids,
    };
  }
}
