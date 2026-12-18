import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Worker } from 'bullmq'
import {
  buildRedisConnectionOptions,
  isWorkerDisabledEnvironment,
} from '../arm-operations/arm-operations.constants'
import {
  GT_INBOUND_CONCURRENCY,
  GT_INBOUND_WEBHOOKS_QUEUE,
  GT_OUTBOUND_CONCURRENCY,
  GT_OUTBOUND_RATE_LIMIT_DURATION_MS,
  GT_OUTBOUND_RATE_LIMIT_MAX,
  GT_OUTBOUND_WEBHOOKS_QUEUE,
  GtWebhookJobPayload,
} from './gt-webhooks.constants'
import { GtOutboundProcessorService } from './gt-outbound-processor.service'
import { GtInboundProcessorService } from './gt-inbound-processor.service'

@Injectable()
export class GtWebhookWorkersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GtWebhookWorkersService.name)
  private outboundWorker: Worker<GtWebhookJobPayload> | null = null
  private inboundWorker: Worker<GtWebhookJobPayload> | null = null

  constructor(
    private readonly configService: ConfigService,
    private readonly outboundProcessor: GtOutboundProcessorService,
    private readonly inboundProcessor: GtInboundProcessorService,
  ) {}

  onModuleInit() {
    if (isWorkerDisabledEnvironment()) {
      this.logger.log(
        'GT webhook BullMQ workers disabled in current environment',
      )
      return
    }

    const redisUrl =
      this.configService.get<string>('REDIS_URL') || process.env['REDIS_URL']
    const connection = buildRedisConnectionOptions(redisUrl, {
      role: 'worker',
    })

    this.outboundWorker = new Worker<GtWebhookJobPayload>(
      GT_OUTBOUND_WEBHOOKS_QUEUE,
      async (job) => {
        await this.outboundProcessor.processOutboundLog(job.data.webhookLogId)
      },
      {
        connection,
        concurrency: GT_OUTBOUND_CONCURRENCY,
        limiter: {
          max: GT_OUTBOUND_RATE_LIMIT_MAX,
          duration: GT_OUTBOUND_RATE_LIMIT_DURATION_MS,
        },
        lockDuration: 30_000,
      },
    )

    this.inboundWorker = new Worker<GtWebhookJobPayload>(
      GT_INBOUND_WEBHOOKS_QUEUE,
      async (job) => {
        await this.inboundProcessor.processInboundLog(job.data.webhookLogId)
      },
      {
        connection,
        concurrency: GT_INBOUND_CONCURRENCY,
        lockDuration: 30_000,
      },
    )

    this.outboundWorker.on('error', (err) =>
      this.logger.error(`GT outbound worker error: ${err.message}`),
    )
    this.inboundWorker.on('error', (err) =>
      this.logger.error(`GT inbound worker error: ${err.message}`),
    )

    this.logger.log(
      `GT webhook workers started (outbound concurrency=${GT_OUTBOUND_CONCURRENCY}, rate=${GT_OUTBOUND_RATE_LIMIT_MAX}/${GT_OUTBOUND_RATE_LIMIT_DURATION_MS}ms; inbound concurrency=${GT_INBOUND_CONCURRENCY})`,
    )
  }

  async onModuleDestroy() {
    await Promise.all([
      this.outboundWorker?.close().catch(() => undefined),
      this.inboundWorker?.close().catch(() => undefined),
    ])
    this.outboundWorker = null
    this.inboundWorker = null
  }
}
