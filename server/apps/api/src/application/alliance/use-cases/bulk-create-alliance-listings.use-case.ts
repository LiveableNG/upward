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

    // Allow Upward PM Principals AND approved sub-agents under an Upward PM Principal to link
    // canonical properties. For sub-agents, strictly validate any settlementAccountId against
    // their Principal's accounts (and never allow overriding a Principal's property payout).
    const effectiveInventoryPmId = policy.isSupervisedSubAgent
      ? (policy.principalPmId as number)
      : pmId;
    const effectiveInventorySource = policy.isSupervisedSubAgent
      ? policy.principalSource
      : policy.source;
    const canLink = effectiveInventorySource === 'UPWARD_PM';

    let principalValidAccountIds: Set<number> | null = null;
    if (policy.isSupervisedSubAgent && policy.principalPmId) {
      const principalAccounts = await (this.prisma as any).upward_settlement_account.findMany({
        where: { pmId: policy.principalPmId },
        select: { id: true },
      });
      principalValidAccountIds = new Set(principalAccounts.map((a: any) => a.id as number));
    }

    const normalizedUnits = dto.units.map((u) => {
      let resolvedSettlementAccountId: number | null = u.settlementAccountId ?? null;
      let resolvedSplitProfileId: number | null = u.splitProfileId ?? null;

      if (policy.isSupervisedSubAgent) {
        // Sub-agents linking an existing Principal property inherit its payout config cleanly;
        // for independent listings they can only pick from their Principal's accounts.
        if (canLink && u.targetPropertyUuid) {
          resolvedSettlementAccountId = null;
          resolvedSplitProfileId = null;
        } else if (
          resolvedSettlementAccountId &&
          principalValidAccountIds?.has(resolvedSettlementAccountId)
        ) {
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
        inventoryOwnerPmId: canLink ? effectiveInventoryPmId : undefined,
        settlementAccountId: resolvedSettlementAccountId,
        splitProfileId: resolvedSplitProfileId,
      };
    });

    const total = normalizedUnits.length;
    const employeeId = actor.isEmployee ? actor.employeeId : undefined;

    // Enqueue onto Redis BullMQ worker so large batches never block HTTP or time out.
    // Falls back gracefully to synchronous processing if Redis is unreachable in local dev.
    try {
      const job = await withTimeout(
        this.bulkQueue.add(
          ALLIANCE_BULK_LISTINGS_JOBS.CREATE_BATCH,
          { pmId, employeeId, units: normalizedUnits },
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
          employeeId,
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
