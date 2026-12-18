import { Injectable, Inject, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHmac } from 'node:crypto'
import { WebhookService } from '../../../shared/infrastructure/common/webhook/webhook.service'
import { ProcessPaymentWebhookUseCase } from '../payments/payment.use-cases'
import { WEBHOOK_REPOSITORY, IWebhookRepository } from '../../../domains/payments/payment.repository'
import { GtWebhookQueueService } from '../../../infrastructure/queues/gt-webhooks/gt-webhook-queue.service'

@Injectable()
export class RetryWebhookUseCase {
  constructor(
    private readonly webhookService: WebhookService,
    private readonly processPaymentWebhookUc: ProcessPaymentWebhookUseCase,
    @Inject(WEBHOOK_REPOSITORY) private readonly webhookRepo: IWebhookRepository,
    private readonly configService: ConfigService,
    @Optional() private readonly gtWebhookQueueService?: GtWebhookQueueService,
  ) {}

  async execute(id: string) {
    const log = await this.webhookRepo.findById(id)
    if (!log) throw new Error('Webhook log not found')

    if (
      log.direction === 'INCOMING' &&
      (log.url?.includes('good-tenant') ||
        log.event === 'company.collect_rent_enabled' ||
        log.event === 'unit.approved' ||
        log.event === 'unit.rejected')
    ) {
      await this.webhookRepo.update(id, {
        status: 'QUEUED',
        errorMessage: undefined,
      })
      await this.gtWebhookQueueService?.enqueueInbound(id, (log as any).idempotencyKey, {
        allowReplaceFailed: true,
      })
      return { success: true }
    }

    if (log.direction === 'OUTGOING' && log.event === 'tenant.created') {
      await this.webhookRepo.update(id, {
        status: 'QUEUED',
        errorMessage: undefined,
      })
      await this.gtWebhookQueueService?.enqueueOutbound(id, (log as any).idempotencyKey, {
        allowReplaceFailed: true,
      })
      return { success: true }
    }

    if (log.direction === 'INCOMING') {
      const secret = this.configService.get<string>('PAYSTACK_SECRET_KEY') || ''
      const bodyString = JSON.stringify(log.payload)
      const signature = createHmac('sha512', secret).update(bodyString).digest('hex')

      try {
        await this.processPaymentWebhookUc.execute(log.payload, signature)
        await this.webhookRepo.update(id, {
          status: 'SUCCESS',
          errorMessage: undefined,
          retries: log.retries + 1,
          lastTriedAt: new Date()
        })
        return { success: true }
      } catch (error: any) {
        await this.webhookRepo.update(id, {
          status: 'FAILED',
          errorMessage: error.message || String(error),
          retries: log.retries + 1,
          lastTriedAt: new Date()
        })
        throw error
      }
    } else {
      return this.webhookService.retryWebhook(id)
    }
  }
}
