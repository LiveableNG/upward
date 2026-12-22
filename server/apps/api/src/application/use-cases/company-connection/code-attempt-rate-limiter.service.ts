import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'
import {
  buildRedisConnectionOptions,
  isQueueDisabledEnvironment,
  withTimeout,
} from '../../../infrastructure/queues/arm-operations/arm-operations.constants'

export const CODE_RATE_LIMITER_OPTIONS = Symbol('CODE_RATE_LIMITER_OPTIONS')

interface AttemptWindow {
  timestamps: number[]
  blockedUntil: number | null
}

const RL_FAIL_PREFIX = 'upward:cc:rl:fail:'
const RL_BLOCK_PREFIX = 'upward:cc:rl:block:'
const REDIS_TIMEOUT_MS = 1_000

/**
 * Distributed sliding/fixed-window rate limiter for company code & link
 * resolution attempts. Uses Redis (`INCR`/`PEXPIRE` + `SET PX`) when
 * configured so limits are shared across all API replicas, with automatic
 * fallback to an in-memory Map when Redis is unavailable.
 */
@Injectable()
export class CodeAttemptRateLimiterService implements OnModuleDestroy {
  private readonly logger = new Logger(CodeAttemptRateLimiterService.name)
  private readonly maxFailedAttempts: number
  private readonly windowMs: number
  private readonly blockDurationMs: number
  private readonly store = new Map<string, AttemptWindow>()
  private client: Redis | null = null
  private initAttempted = false

  constructor(
    @Optional()
    @Inject(CODE_RATE_LIMITER_OPTIONS)
    options?: {
      maxFailedAttempts?: number
      windowMs?: number
      blockDurationMs?: number
    },
    @Optional() private readonly configService?: ConfigService,
  ) {
    this.maxFailedAttempts = options?.maxFailedAttempts ?? 5
    this.windowMs = options?.windowMs ?? 15 * 60 * 1000
    this.blockDurationMs = options?.blockDurationMs ?? 15 * 60 * 1000
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined)
      this.client = null
    }
  }

  private getClient(): Redis | null {
    if (isQueueDisabledEnvironment()) return null
    if (this.client) return this.client
    if (this.initAttempted) return null

    this.initAttempted = true
    const redisUrl =
      this.configService?.get<string>('REDIS_URL') || process.env['REDIS_URL']
    const hasRedisConfig = Boolean(
      redisUrl || process.env['REDIS_HOST'] || process.env['REDIS_PORT'],
    )
    if (!hasRedisConfig) return null

    try {
      const opts = buildRedisConnectionOptions(redisUrl, { role: 'producer' }) as any
      this.client = new Redis({
        ...opts,
        lazyConnect: true,
      })
      this.client.on('error', (err) => {
        this.logger.debug(`CodeAttemptRateLimiter Redis error: ${err.message}`)
      })
      return this.client
    } catch {
      return null
    }
  }

  async assertNotBlocked(key: string, now = Date.now()): Promise<void> {
    const client = this.getClient()
    if (client) {
      try {
        const pttl = await withTimeout(
          client.pttl(`${RL_BLOCK_PREFIX}${key}`),
          REDIS_TIMEOUT_MS,
          'cc-rl-check',
        )
        if (pttl > 0) {
          this.throwRateLimited(Math.max(1, Math.ceil(pttl / 1000)))
        }
        return
      } catch (err) {
        if (err instanceof HttpException) throw err
        // Fall through to in-memory fallback on Redis outage
      }
    }

    const entry = this.store.get(key)
    if (!entry) return

    if (entry.blockedUntil && entry.blockedUntil > now) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.blockedUntil - now) / 1000),
      )
      this.throwRateLimited(retryAfterSeconds)
    }

    if (entry.blockedUntil && entry.blockedUntil <= now) {
      this.store.delete(key)
    }
  }

  async recordFailure(key: string, now = Date.now()): Promise<void> {
    const client = this.getClient()
    if (client) {
      try {
        const failKey = `${RL_FAIL_PREFIX}${key}`
        const count = await withTimeout(
          client.incr(failKey),
          REDIS_TIMEOUT_MS,
          'cc-rl-incr',
        )
        if (count === 1) {
          await withTimeout(
            client.pexpire(failKey, this.windowMs),
            REDIS_TIMEOUT_MS,
            'cc-rl-expire',
          )
        }
        if (count >= this.maxFailedAttempts) {
          await withTimeout(
            client.set(
              `${RL_BLOCK_PREFIX}${key}`,
              '1',
              'PX',
              this.blockDurationMs,
            ),
            REDIS_TIMEOUT_MS,
            'cc-rl-block',
          )
        }
        return
      } catch {
        // Fall through to in-memory fallback
      }
    }

    const cutoff = now - this.windowMs
    const existing = this.store.get(key)
    const timestamps = (existing?.timestamps ?? []).filter((ts) => ts > cutoff)
    timestamps.push(now)

    const blockedUntil =
      timestamps.length >= this.maxFailedAttempts
        ? now + this.blockDurationMs
        : null

    this.store.set(key, { timestamps, blockedUntil })
  }

  async reset(key: string): Promise<void> {
    const client = this.getClient()
    if (client) {
      try {
        await withTimeout(
          client.del(`${RL_FAIL_PREFIX}${key}`, `${RL_BLOCK_PREFIX}${key}`),
          REDIS_TIMEOUT_MS,
          'cc-rl-reset',
        )
      } catch {
        // Ignore Redis error
      }
    }

    this.store.delete(key)
  }

  private throwRateLimited(retryAfterSeconds: number): never {
    throw new HttpException(
      {
        code: 'RATE_LIMITED',
        message:
          'Too many invalid attempts. Please wait a few minutes and try again.',
        retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    )
  }
}
