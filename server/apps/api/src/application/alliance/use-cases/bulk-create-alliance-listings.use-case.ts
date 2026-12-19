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

    if (!dto.units || dto.units.length === 0 || dto.units.length > MAX_BULK_UNITS) {
      throw new BadRequestException(
        `Bulk upload supports between 1 and ${MAX_BULK_UNITS} units per batch`,
      );
    }

    // Enforce Principal-locked settlement account for supervised sub-agents
    // and strip LINKED_INVENTORY attempts from non-Upward-PM accounts.
    const normalizedUnits = dto.units.map((u) => {
      const canLink = policy.source === 'UPWARD_PM' && !policy.isSupervisedSubAgent;
      return {
        ...u,
        sourceType: canLink ? u.sourceType : ('INDEPENDENT' as const),
        targetPropertyUuid: canLink ? u.targetPropertyUuid : undefined,
        targetUnitUuid: canLink ? u.targetUnitUuid : undefined,
        settlementAccountId: policy.isSupervisedSubAgent
          ? policy.lockedSettlementAccountId
          : (u.settlementAccountId ?? null),
        splitProfileId: policy.isSupervisedSubAgent
          ? null
          : (u.splitProfileId ?? null),
      };
    });

    const total = normalizedUnits.length;

    // Enqueue onto Redis BullMQ worker so large batches never block HTTP or time out.
    // Falls back gracefully to synchronous processing if Redis is unreachable in local dev.
    try {
      const job = await withTimeout(
        this.bulkQueue.add(
          ALLIANCE_BULK_LISTINGS_JOBS.CREATE_BATCH,
          { pmId, units: normalizedUnits },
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
          pmId,
          unit,
          now,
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
