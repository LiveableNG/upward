import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  ALLIANCE_BULK_LISTINGS_JOBS,
  ALLIANCE_BULK_LISTINGS_QUEUE,
  BulkAllianceListingsJobData,
  BulkAllianceListingsJobError,
} from '../../../shared/infrastructure/queue/queue.constants';
import { BulkCreateAllianceListingsDto } from '../dtos/alliance-bulk-listing.dto';
import { createSingleAllianceBulkListing } from './bulk-alliance-listings.processor';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';
import { assertEmployeePropertyUuidAccess } from '../utils/alliance-employee-scope.util';

const MAX_BULK_UNITS = 100;
const REDIS_ENQUEUE_TIMEOUT_MS = 2_000;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Redis enqueue timed out after ${ms}ms`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

@Injectable()
export class BulkCreateAllianceListingsUseCase {
  private readonly logger = new Logger(BulkCreateAllianceListingsUseCase.name);

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly prisma: PrismaService,
    @InjectQueue(ALLIANCE_BULK_LISTINGS_QUEUE)
    private readonly bulkQueue: Queue<BulkAllianceListingsJobData>,
  ) {}

  async execute(dto: BulkCreateAllianceListingsDto, actor: PmActorContext) {
    const pmId = actor.ownerPmId;
    const policy = await resolveAlliancePublishPolicy(this.prisma, pmId);

    // Enforce CUSTOM employee property scope on every unit in the bulk batch
    if (actor.isEmployee && actor.accessLevel === 'CUSTOM') {
      for (const unit of dto.units) {
        await assertEmployeePropertyUuidAccess(this.prisma, actor, unit.targetPropertyUuid);
      }
    }

    if (!dto.units || dto.units.length === 0 || dto.units.length > MAX_BULK_UNITS) {
      throw new BadRequestException(
        `Bulk upload supports between 1 and ${MAX_BULK_UNITS} units per batch`,
      );
    }

    const publishUnderPrincipal = Boolean(
      dto.publishUnderPrincipal && policy.isApprovedSubAgent && policy.linkedPrincipalPmId,
    );
    const listingOwnerPmId = publishUnderPrincipal
      ? (policy.linkedPrincipalPmId as number)
      : pmId;
    const effectiveInventoryPmId = listingOwnerPmId;
    const effectiveInventorySource = publishUnderPrincipal
      ? policy.principalSource
      : policy.source;
    const canLink = effectiveInventorySource === 'UPWARD_PM';

    const normalizedUnits = dto.units.map((u) => {
      let resolvedSettlementAccountId: number | null = u.settlementAccountId ?? null;
      let resolvedSplitProfileId: number | null = u.splitProfileId ?? null;

      if (publishUnderPrincipal) {
        // When publishing under Principal, rent & charges always settle to the Principal.
        if (canLink && u.targetPropertyUuid) {
          resolvedSettlementAccountId = null;
          resolvedSplitProfileId = null;
        } else {
          resolvedSettlementAccountId = policy.lockedSettlementAccountId;
          resolvedSplitProfileId = null;
        }
      }

      return {
        ...u,
        sourceType: canLink ? u.sourceType : ('INDEPENDENT' as const),
        targetPropertyUuid: canLink ? u.targetPropertyUuid : undefined,
        targetUnitUuid: canLink ? u.targetUnitUuid : undefined,
        externalPropertyId:
          effectiveInventorySource === 'GOOD_TENANTS' ? u.externalPropertyId?.trim() || undefined : undefined,
        externalUnitId:
          effectiveInventorySource === 'GOOD_TENANTS' ? u.externalUnitId?.trim() || undefined : undefined,
        externalPropertyLabel:
          effectiveInventorySource === 'GOOD_TENANTS' ? u.externalPropertyLabel?.trim() || undefined : undefined,
        externalUnitName:
          effectiveInventorySource === 'GOOD_TENANTS' ? u.externalUnitName?.trim() || undefined : undefined,
        inventoryOwnerPmId: effectiveInventoryPmId,
        settlementAccountId: resolvedSettlementAccountId,
        splitProfileId: resolvedSplitProfileId,
        subAgentCommissionRate: policy.isApprovedSubAgent ? 0 : u.subAgentCommissionRate,
        shareWithParent: publishUnderPrincipal ? true : false,
      };
    });

    // Auto-create/reuse canonical upward_pm_property for UPWARD_PM owners (including upgraded
    // sub-agents and listings published under an Upward PM Principal) so every listing has a
    // canonical unit for seamless My Home onboarding & future rent renewals — with zero duplicates.
    if (canLink) {
      const propertyUuidByKey = new Map<string, string>();
      const norm = (val?: string | null) => String(val || '').trim().toLowerCase();

      for (const unit of normalizedUnits) {
        if ((unit.intent || 'RENT') !== 'RENT') continue;
        if (unit.targetPropertyUuid) continue;

        const cleanAddress = unit.address?.trim() || '';
        const cleanCity = unit.city?.trim() || '';
        const cleanState = unit.state?.trim() || 'Lagos';
        const hasLocationKey = Boolean(norm(cleanAddress) || norm(cleanCity));
        const dedupeKey = hasLocationKey
          ? `${norm(cleanAddress)}|${norm(cleanCity)}|${norm(cleanState)}`
          : '__batch__';

        let resolvedPropUuid = propertyUuidByKey.get(dedupeKey);
        if (!resolvedPropUuid) {
          let existingProp: { uuid: string } | null = null;
          if (hasLocationKey) {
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
              select: { uuid: true },
            });
          }

          if (existingProp?.uuid) {
            resolvedPropUuid = existingProp.uuid;
          } else {
            const propName =
              cleanAddress ||
              (cleanCity ? `${cleanCity} Property` : unit.title.trim().slice(0, 120));
            const createdProp = await (this.prisma as any).upward_pm_property.create({
              data: {
                pmId: listingOwnerPmId,
                name: propName,
                address: cleanAddress || null,
                area: cleanCity || null,
                state: cleanState,
                country: unit.country?.trim() || 'Nigeria',
                propertyType: unit.propertyType?.trim() || 'Apartment',
                settlementAccountId: unit.settlementAccountId ?? null,
                splitProfileId: unit.splitProfileId ?? null,
              },
              select: { uuid: true },
            });
            resolvedPropUuid = createdProp.uuid as string;
          }
          propertyUuidByKey.set(dedupeKey, resolvedPropUuid);
        }

        unit.targetPropertyUuid = resolvedPropUuid;
        unit.sourceType = 'LINKED_INVENTORY';
      }
    }

    const total = normalizedUnits.length;
    const employeeId = actor.isEmployee ? actor.employeeId : undefined;
    const createdBySubAgentPmId = publishUnderPrincipal ? pmId : undefined;

    // Enqueue onto Redis BullMQ worker so large batches never block HTTP or time out.
    // Falls back gracefully to synchronous processing if Redis is unreachable in local dev.
    try {
      const job = await withTimeout(
        this.bulkQueue.add(
          ALLIANCE_BULK_LISTINGS_JOBS.CREATE_BATCH,
          { pmId: listingOwnerPmId, employeeId, createdBySubAgentPmId, units: normalizedUnits },
          {
            attempts: 1, // Avoid duplicating listings on retry; per-unit errors are captured cleanly
            removeOnComplete: { age: 3600, count: 500 },
            removeOnFail: { age: 3600, count: 500 },
          },
        ),
        REDIS_ENQUEUE_TIMEOUT_MS,
      );

      return {
        mode: 'QUEUED' as const,
        jobId: String(job.id),
        total,
        count: 0,
        failed: 0,
        errors: [] as BulkAllianceListingsJobError[],
        createdUuids: [] as string[],
      };
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Redis BullMQ unavailable for bulk alliance listings (${reason}); falling back to synchronous creation for ${total} unit(s).`,
      );
    }

    // Synchronous fallback (processes unit-by-unit so partial failures don't roll back valid units)
    const now = new Date();
    const createdUuids: string[] = [];
    const errors: BulkAllianceListingsJobError[] = [];

    for (let i = 0; i < normalizedUnits.length; i++) {
      const unit = normalizedUnits[i]!;
      try {
        const listing = await createSingleAllianceBulkListing(
          this.prisma,
          listingOwnerPmId,
          unit,
          now,
          employeeId,
          createdBySubAgentPmId,
        );
        createdUuids.push(listing.uuid);
      } catch (err: unknown) {
        errors.push({
          unitIndex: i,
          title: unit.title || `Unit #${i + 1}`,
          message:
            err instanceof Error ? err.message : 'Failed to create listing',
        });
      }
    }

    return {
      mode: 'SYNC' as const,
      jobId: null,
      total,
      count: createdUuids.length,
      failed: errors.length,
      errors,
      createdUuids,
    };
  }
}
