import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  ALLIANCE_BULK_LISTINGS_QUEUE,
  BulkAllianceListingsJobData,
  BulkAllianceListingsJobProgress,
} from '../../../shared/infrastructure/queue/queue.constants';

@Injectable()
export class GetBulkAllianceListingsJobUseCase {
  constructor(
    @InjectQueue(ALLIANCE_BULK_LISTINGS_QUEUE)
    private readonly bulkQueue: Queue<BulkAllianceListingsJobData>,
  ) {}

  async execute(jobId: string, actor: PmActorContext) {
    const job = await this.bulkQueue.getJob(jobId);
    if (!job) {
      throw new NotFoundException('Bulk upload job not found or expired');
    }

    if (job.data?.pmId !== actor.ownerPmId) {
      throw new ForbiddenException('You do not have access to this bulk upload job');
    }

    const state = await job.getState();
    const total = job.data?.units?.length ?? 0;

    const rawProgress =
      (state === 'completed' && job.returnvalue
        ? job.returnvalue
        : job.progress) as Partial<BulkAllianceListingsJobProgress> | undefined;

    return {
      jobId: String(job.id),
      status: state,
      total: rawProgress?.total ?? total,
      processed: rawProgress?.processed ?? 0,
      created: rawProgress?.created ?? 0,
      failed: rawProgress?.failed ?? 0,
      errors: rawProgress?.errors ?? [],
      createdUuids: rawProgress?.createdUuids ?? [],
      failedReason: job.failedReason ?? null,
    };
  }
}
