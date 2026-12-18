import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Optional,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import * as crypto from 'crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { ApiKeyGuard } from './api-key.guard'
import { GtWebhookEnvelopeDto } from '../../../application/use-cases/company-connection/gt-webhook.dto'
import { GtWebhookQueueService } from '../../../infrastructure/queues/gt-webhooks/gt-webhook-queue.service'
import { GtInboundProcessorService } from '../../../infrastructure/queues/gt-webhooks/gt-inbound-processor.service'

@Controller('platform/webhooks/good-tenant')
@UseGuards(ApiKeyGuard)
export class GoodTenantWebhookController {
  private readonly logger = new Logger(GoodTenantWebhookController.name)

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly gtWebhookQueueService?: GtWebhookQueueService,
    @Optional() private readonly gtInboundProcessor?: GtInboundProcessorService,
  ) {}

  @Post()
  async handleWebhook(
    @Body() payload: GtWebhookEnvelopeDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('x-idempotency-key') idempotencyHeader?: string,
    @Headers('x-gt-signature') gtSignature?: string,
    @Query('sync') sync?: string,
  ) {
    const platformId: number = req.platformId

    if (!payload?.event || !payload?.data || typeof payload.data !== 'object') {
      throw new BadRequestException('Invalid webhook payload: event and data are required.')
    }

    const secret = process.env['GOODTENANT_WEBHOOK_SECRET']
    if (secret) {
      const rawBody = req.rawBody ?? JSON.stringify(payload)
      const expected = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex')
      if (!gtSignature || gtSignature !== expected) {
        throw new UnauthorizedException('Invalid webhook signature')
      }
    }

    const idempotencyKey = this.computeIdempotencyKey(
      platformId,
      payload,
      idempotencyHeader,
    )

    let log: { id: string; idempotencyKey: string | null }
    try {
      log = await this.prisma.upward_webhook_log.create({
        data: {
          platformId,
          event: payload.event,
          url: '/api/v1/platform/webhooks/good-tenant',
          payload: {
            event: payload.event,
            event_id: payload.event_id ?? null,
            data: payload.data,
          },
          status: 'QUEUED',
          retries: 0,
          direction: 'INCOMING',
          idempotencyKey,
        },
        select: {
          id: true,
          idempotencyKey: true,
        },
      })
    } catch (err: any) {
      if (err?.code === 'P2002') {
        res?.status?.(HttpStatus.OK)
        return {
          success: true,
          accepted: true,
          duplicate: true,
        }
      }
      throw err
    }

    // Low-volume admin event may request synchronous response (e.g. to receive signupCode)
    if (
      payload.event === 'company.collect_rent_enabled' &&
      sync === 'true' &&
      this.gtInboundProcessor
    ) {
      const processed = await this.gtInboundProcessor.processInboundLog(log.id)
      res?.status?.(HttpStatus.OK)
      return {
        success: true,
        accepted: true,
        webhookLogId: log.id,
        data: processed.result ?? null,
      }
    }

    if (this.gtWebhookQueueService) {
      void this.gtWebhookQueueService
        .enqueueInbound(log.id, log.idempotencyKey)
        .catch((err: any) =>
          this.logger.warn(
            `Non-blocking GT inbound enqueue failed for log=${log.id}: ${err?.message || err}`,
          ),
        )
    }

    res?.status?.(HttpStatus.ACCEPTED)
    return {
      success: true,
      accepted: true,
      webhookLogId: log.id,
    }
  }

  private computeIdempotencyKey(
    platformId: number,
    payload: GtWebhookEnvelopeDto,
    idempotencyHeader?: string,
  ): string {
    const explicit = idempotencyHeader?.trim() || payload.event_id?.trim()
    if (explicit) {
      return `gt_in:${platformId}:${payload.event}:${explicit}`
    }

    const digest = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          platformId,
          event: payload.event,
          data: payload.data,
        }),
      )
      .digest('hex')

    return `gt_in:${platformId}:${payload.event}:${digest}`
  }
}
