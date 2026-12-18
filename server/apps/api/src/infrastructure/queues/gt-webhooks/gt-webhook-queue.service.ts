import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Queue } from 'bullmq'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import {
  buildRedisConnectionOptions,
  isQueueDisabledEnvironment,
  toBullMqJobId,
  withTimeout,
} from '../arm-operations/arm-operations.constants'
import {
  GT_FALLBACK_BATCH_SIZE,
  GT_FALLBACK_RETRY_COOLDOWN_MS,
  GT_INBOUND_WEBHOOKS_QUEUE,
  GT_OUTBOUND_WEBHOOKS_QUEUE,
  GT_OUTBOX_GRACE_MS,
  GT_QUEUE_ENQUEUE_TIMEOUT_MS,
  GT_REDIS_PING_TIMEOUT_MS,
  GT_STALE_LOCK_MS,
  GT_WEBHOOK_INITIAL_BACKOFF_MS,
  GT_WEBHOOK_MAX_ATTEMPTS,
  GtWebhookJobPayload,
} from './gt-webhooks.constants'
import { GtOutboundProcessorService } from './gt-outbound-processor.service'
import { GtInboundProcessorService } from './gt-inbound-processor.service'

export interface GtWebhookReconcileSummary {
  recoveredStale: number
  requeuedOutbound: number
  requeuedInbound: number
  fallbackOutbound: number
  fallbackInbound: number
  redisReachable: boolean
}

@Injectable()
export class GtWebhookQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GtWebhookQueueService.name)
  private outboundQueue: Queue<GtWebhookJobPayload> | null = null
  private inboundQueue: Queue<GtWebhookJobPayload> | null = null

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    @Optional() private readonly outboundProcessor?: GtOutboundProcessorService,
    @Optional() private readonly inboundProcessor?: GtInboundProcessorService,
  ) {}

  onModuleInit() {
    if (isQueueDisabledEnvironment()) {
      this.logger.log('BullMQ GT webhook queues disabled in test environment')
      return
    }
    this.ensureQueues()
  }

  async onModuleDestroy() {
    await Promise.all([
      this.outboundQueue?.close().catch(() => undefined),
      this.inboundQueue?.close().catch(() => undefined),
    ])
    this.outboundQueue = null
    this.inboundQueue = null
  }

  private ensureQueues(): {
    outbound: Queue<GtWebhookJobPayload>
    inbound: Queue<GtWebhookJobPayload>
  } | null {
    if (isQueueDisabledEnvironment()) return null
    if (this.outboundQueue && this.inboundQueue) {
      return { outbound: this.outboundQueue, inbound: this.inboundQueue }
    }

    const redisUrl =
      this.configService.get<string>('REDIS_URL') || process.env['REDIS_URL']
    const connection = buildRedisConnectionOptions(redisUrl, {
      role: 'producer',
    })

    const defaultJobOptions = {
      attempts: GT_WEBHOOK_MAX_ATTEMPTS,
      backoff: {
        type: 'exponential' as const,
        delay: GT_WEBHOOK_INITIAL_BACKOFF_MS,
      },
      removeOnComplete: {
        count: 1000,
        age: 3 * 24 * 60 * 60,
      },
      removeOnFail: false,
    }

    this.outboundQueue = new Queue<GtWebhookJobPayload>(
      GT_OUTBOUND_WEBHOOKS_QUEUE,
      { connection, defaultJobOptions },
    )
    this.inboundQueue = new Queue<GtWebhookJobPayload>(
      GT_INBOUND_WEBHOOKS_QUEUE,
      { connection, defaultJobOptions },
    )

    this.outboundQueue.on('error', (err) =>
      this.logger.error(`BullMQ error (${GT_OUTBOUND_WEBHOOKS_QUEUE}): ${err.message}`),
    )
    this.inboundQueue.on('error', (err) =>
      this.logger.error(`BullMQ error (${GT_INBOUND_WEBHOOKS_QUEUE}): ${err.message}`),
    )

    return { outbound: this.outboundQueue, inbound: this.inboundQueue }
  }

  async isRedisReachable(): Promise<boolean> {
    const queues = this.ensureQueues()
    if (!queues) return false
    try {
      await withTimeout(
        queues.outbound.isPaused(),
        GT_REDIS_PING_TIMEOUT_MS,
        'gt-webhook-redis-ping',
      )
      return true
    } catch {
      return false
    }
  }

  async enqueueOutbound(
    webhookLogId: string,
    idempotencyKey?: string | null,
    options?: { allowReplaceFailed?: boolean },
  ): Promise<boolean> {
    const queues = this.ensureQueues()
    if (!queues) return false
    return this.enqueueToQueue(
      queues.outbound,
      'gt-outbound',
      webhookLogId,
      idempotencyKey || `out_${webhookLogId}`,
      options,
    )
  }

  async enqueueInbound(
    webhookLogId: string,
    idempotencyKey?: string | null,
    options?: { allowReplaceFailed?: boolean },
  ): Promise<boolean> {
    const queues = this.ensureQueues()
    if (!queues) return false
    return this.enqueueToQueue(
      queues.inbound,
      'gt-inbound',
      webhookLogId,
      idempotencyKey || `in_${webhookLogId}`,
      options,
    )
  }

  private async enqueueToQueue(
    queue: Queue<GtWebhookJobPayload>,
    jobName: string,
    webhookLogId: string,
    idempotencyKey: string,
    options?: { allowReplaceFailed?: boolean },
  ): Promise<boolean> {
    const bullJobId = toBullMqJobId(idempotencyKey)

    try {
      return await withTimeout(
        (async () => {
          const existing = await queue.getJob(bullJobId)
          if (existing) {
            const state = await existing.getState()
            if (
              state === 'waiting' ||
              state === 'active' ||
              state === 'delayed' ||
              state === 'prioritized' ||
              state === 'completed'
            ) {
              return true
            }
            if (state === 'failed') {
              if (options?.allowReplaceFailed) {
                await existing.remove()
              } else {
                return false
              }
            }
          }

          await queue.add(
            jobName,
            { webhookLogId, idempotencyKey },
            { jobId: bullJobId },
          )
          return true
        })(),
        GT_QUEUE_ENQUEUE_TIMEOUT_MS,
        `enqueue(${jobName}:${bullJobId})`,
      )
    } catch (err: any) {
      this.logger.warn(
        `Failed to enqueue ${jobName} log=${webhookLogId} to Redis (outbox will recover): ${err?.message}`,
      )
      return false
    }
  }

  async reconcilePendingWebhooks(): Promise<GtWebhookReconcileSummary> {
    const now = new Date()
    const staleCutoff = new Date(now.getTime() - GT_STALE_LOCK_MS)
    const outboxCutoff = new Date(now.getTime() - GT_OUTBOX_GRACE_MS)
    const cooldownCutoff = new Date(now.getTime() - GT_FALLBACK_RETRY_COOLDOWN_MS)

    let recoveredStale = 0
    let requeuedOutbound = 0
    let requeuedInbound = 0
    let fallbackOutbound = 0
    let fallbackInbound = 0

    // 1. Recover stale PROCESSING locks from crashed workers
    const staleReset = await this.prisma.upward_webhook_log.updateMany({
      where: {
        status: 'PROCESSING',
        lockedAt: { lt: staleCutoff },
      },
      data: {
        status: 'QUEUED',
        lockedAt: null,
      },
    })
    recoveredStale = staleReset.count

    const redisReachable = await this.isRedisReachable()

    if (redisReachable) {
      const pendingOutbound = await this.prisma.upward_webhook_log.findMany({
        where: {
          direction: 'OUTGOING',
          event: 'tenant.created',
          status: 'QUEUED',
          createdAt: { lt: outboxCutoff },
        },
        take: 50,
        orderBy: { createdAt: 'asc' },
      })

      for (const row of pendingOutbound) {
        const ok = await this.enqueueOutbound(row.id, row.idempotencyKey, {
          allowReplaceFailed: true,
        })
        if (ok) requeuedOutbound++
      }

      const pendingInbound = await this.prisma.upward_webhook_log.findMany({
        where: {
          direction: 'INCOMING',
          status: 'QUEUED',
          createdAt: { lt: outboxCutoff },
        },
        take: 50,
        orderBy: { createdAt: 'asc' },
      })

      for (const row of pendingInbound) {
        const ok = await this.enqueueInbound(row.id, row.idempotencyKey, {
          allowReplaceFailed: true,
        })
        if (ok) requeuedInbound++
      }
    } else {
      // Redis unreachable: drain bounded batches directly from Postgres outbox
      if (this.outboundProcessor) {
        const outboundRows = await this.prisma.upward_webhook_log.findMany({
          where: {
            direction: 'OUTGOING',
            event: 'tenant.created',
            status: { in: ['QUEUED', 'FAILED'] },
            retries: { lt: GT_WEBHOOK_MAX_ATTEMPTS },
          },
          take: GT_FALLBACK_BATCH_SIZE * 2,
          orderBy: { createdAt: 'asc' },
        })

        const eligibleOutbound = outboundRows
          .filter(
            (r) =>
              r.retries === 0 ||
              !r.lastTriedAt ||
              r.lastTriedAt < cooldownCutoff,
          )
          .slice(0, GT_FALLBACK_BATCH_SIZE)

        for (const row of eligibleOutbound) {
          await this.outboundProcessor
            .processOutboundLog(row.id)
            .then((res) => {
              if (res.status === 'sent') fallbackOutbound++
            })
            .catch(() => undefined)
        }
      }

      if (this.inboundProcessor) {
        const inboundRows = await this.prisma.upward_webhook_log.findMany({
          where: {
            direction: 'INCOMING',
            status: { in: ['QUEUED', 'FAILED'] },
            retries: { lt: GT_WEBHOOK_MAX_ATTEMPTS },
          },
          take: GT_FALLBACK_BATCH_SIZE * 2,
          orderBy: { createdAt: 'asc' },
        })

        const eligibleInbound = inboundRows
          .filter(
            (r) =>
              r.retries === 0 ||
              !r.lastTriedAt ||
              r.lastTriedAt < cooldownCutoff,
          )
          .slice(0, GT_FALLBACK_BATCH_SIZE)

        for (const row of eligibleInbound) {
          await this.inboundProcessor
            .processInboundLog(row.id)
            .then((res) => {
              if (res.status === 'processed') fallbackInbound++
            })
            .catch(() => undefined)
        }
      }
    }

    if (
      recoveredStale > 0 ||
      requeuedOutbound > 0 ||
      requeuedInbound > 0 ||
      fallbackOutbound > 0 ||
      fallbackInbound > 0
    ) {
      this.logger.log(
        `GT webhook reconciler (redisReachable=${redisReachable}): recoveredStale=${recoveredStale}, requeuedOut=${requeuedOutbound}, requeuedIn=${requeuedInbound}, fallbackOut=${fallbackOutbound}, fallbackIn=${fallbackInbound}`,
      )
    }

    return {
      recoveredStale,
      requeuedOutbound,
      requeuedInbound,
      fallbackOutbound,
      fallbackInbound,
      redisReachable,
    }
  }
}
