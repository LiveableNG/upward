export const GT_OUTBOUND_WEBHOOKS_QUEUE = 'gt-outbound-webhooks'
export const GT_INBOUND_WEBHOOKS_QUEUE = 'gt-inbound-webhooks'

export const GT_OUTBOUND_CONCURRENCY =
  parseInt(process.env['GT_OUTBOUND_CONCURRENCY'] || '10', 10) || 10

export const GT_OUTBOUND_RATE_LIMIT_MAX =
  parseInt(process.env['GT_OUTBOUND_RATE_LIMIT_MAX'] || '20', 10) || 20

export const GT_OUTBOUND_RATE_LIMIT_DURATION_MS =
  parseInt(process.env['GT_OUTBOUND_RATE_LIMIT_DURATION_MS'] || '1000', 10) || 1000

export const GT_INBOUND_CONCURRENCY =
  parseInt(process.env['GT_INBOUND_CONCURRENCY'] || '10', 10) || 10

export const GT_WEBHOOK_MAX_ATTEMPTS =
  parseInt(process.env['GT_WEBHOOK_MAX_ATTEMPTS'] || '8', 10) || 8

export const GT_WEBHOOK_INITIAL_BACKOFF_MS =
  parseInt(process.env['GT_WEBHOOK_INITIAL_BACKOFF_MS'] || '3000', 10) || 3000

export const GT_HTTP_TIMEOUT_MS =
  parseInt(process.env['GT_HTTP_TIMEOUT_MS'] || '10000', 10) || 10000

export const GT_OUTBOX_GRACE_MS = 60_000
export const GT_STALE_LOCK_MS = 5 * 60 * 1000
export const GT_FALLBACK_BATCH_SIZE = 25
export const GT_FALLBACK_RETRY_COOLDOWN_MS = 30_000
export const GT_QUEUE_ENQUEUE_TIMEOUT_MS = 3_000
export const GT_REDIS_PING_TIMEOUT_MS = 1_500

export interface GtWebhookJobPayload {
  webhookLogId: string
  idempotencyKey?: string
}
