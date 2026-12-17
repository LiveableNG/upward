import { HttpException, HttpStatus, Inject, Injectable, Optional } from '@nestjs/common'

export const CODE_RATE_LIMITER_OPTIONS = Symbol('CODE_RATE_LIMITER_OPTIONS')

interface AttemptWindow {
  timestamps: number[]
  blockedUntil: number | null
}

/**
 * Sliding-window rate limiter for company code & link resolution attempts.
 * Prevents brute-force code guessing by temporarily blocking keys after
 * repeated failed attempts.
 */
@Injectable()
export class CodeAttemptRateLimiterService {
  private readonly maxFailedAttempts: number
  private readonly windowMs: number
  private readonly blockDurationMs: number
  private readonly store = new Map<string, AttemptWindow>()

  constructor(
    @Optional()
    @Inject(CODE_RATE_LIMITER_OPTIONS)
    options?: {
      maxFailedAttempts?: number
      windowMs?: number
      blockDurationMs?: number
    },
  ) {
    this.maxFailedAttempts = options?.maxFailedAttempts ?? 5
    this.windowMs = options?.windowMs ?? 15 * 60 * 1000
    this.blockDurationMs = options?.blockDurationMs ?? 15 * 60 * 1000
  }

  assertNotBlocked(key: string, now = Date.now()): void {
    const entry = this.store.get(key)
    if (!entry) return

    if (entry.blockedUntil && entry.blockedUntil > now) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.blockedUntil - now) / 1000),
      )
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

    if (entry.blockedUntil && entry.blockedUntil <= now) {
      this.store.delete(key)
    }
  }

  recordFailure(key: string, now = Date.now()): void {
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

  reset(key: string): void {
    this.store.delete(key)
  }
}
