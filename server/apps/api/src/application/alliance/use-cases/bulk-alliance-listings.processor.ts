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

export async function createSingleAllianceBulkListing(
  prisma: PrismaService,
  pmId: number,
  unit: BulkAllianceListingUnitInput,
  now: Date,
) {
  const shouldPublish = Boolean(unit.publishImmediately);
  const plans =
    unit.allowFlexibleRent && unit.allowedPaymentPlans?.length
      ? Array.from(new Set(['ANNUAL', ...unit.allowedPaymentPlans]))
      : ['ANNUAL'];

  return prisma.upward_alliance_listing.create({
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
      coBrokerCommissionType: unit.coBrokerCommissionType ?? 'FIXED',
      coBrokerCommissionRate: unit.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: unit.subAgentCommissionRate ?? null,
      includeCommissionInTotal: unit.includeCommissionInTotal ?? true,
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
    select: {
      uuid: true,
      title: true,
      status: true,
    },
  });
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
    const { pmId, units } = job.data;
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
