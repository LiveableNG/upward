import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'
import {
  buildRedisConnectionOptions,
  isQueueDisabledEnvironment,
  withTimeout,
} from '../../../infrastructure/queues/arm-operations/arm-operations.constants'
import {
  ConnectableCompanyDto,
  ResolvedCompanyConnectionDto,
} from './company-connection.dto'

interface CachedCodeEntry {
  payload: ResolvedCompanyConnectionDto
  expiresAtMs: number | null
}

const CODE_KEY_PREFIX = 'upward:cc:code:'
const COMPANIES_LIST_KEY = 'upward:cc:companies:v1'
const CACHE_OP_TIMEOUT_MS = 1_000
const DEFAULT_TTL_SEC = 120

/**
 * Short-TTL Redis cache for hot-path onboarding lookups (company codes and
 * decrypted company/manager search catalog). Fails open gracefully if Redis
 * is unavailable so requests always fall back to Postgres without errors.
 */
@Injectable()
export class CompanyConnectionCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CompanyConnectionCacheService.name)
  private client: Redis | null = null
  private initAttempted = false

  constructor(@Optional() private readonly configService?: ConfigService) {}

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
    if (!hasRedisConfig) {
      return null
    }

    try {
      const opts = buildRedisConnectionOptions(redisUrl, { role: 'producer' }) as any
      this.client = new Redis({
        ...opts,
        lazyConnect: true,
      })
      this.client.on('error', (err) => {
        this.logger.debug(`CompanyConnectionCache Redis error: ${err.message}`)
      })
      return this.client
    } catch {
      return null
    }
  }

  async getCodeResolution(
    normalizedCode: string,
  ): Promise<ResolvedCompanyConnectionDto | null> {
    const client = this.getClient()
    if (!client) return null

    try {
      const raw = await withTimeout(
        client.get(`${CODE_KEY_PREFIX}${normalizedCode}`),
        CACHE_OP_TIMEOUT_MS,
        'cc-cache-get-code',
      )
      if (!raw) return null
      const parsed = JSON.parse(raw) as CachedCodeEntry
      if (parsed.expiresAtMs !== null && parsed.expiresAtMs <= Date.now()) {
        return null
      }
      return parsed.payload
    } catch {
      return null
    }
  }

  async setCodeResolution(
    normalizedCode: string,
    payload: ResolvedCompanyConnectionDto,
    expiresAt: Date | null,
    ttlSec = DEFAULT_TTL_SEC,
  ): Promise<void> {
    const client = this.getClient()
    if (!client) return

    const effectiveTtl =
      expiresAt !== null
        ? Math.max(
            1,
            Math.min(
              ttlSec,
              Math.floor((expiresAt.getTime() - Date.now()) / 1000),
            ),
          )
        : ttlSec

    const entry: CachedCodeEntry = {
      payload,
      expiresAtMs: expiresAt ? expiresAt.getTime() : null,
    }

    try {
      await withTimeout(
        client.set(
          `${CODE_KEY_PREFIX}${normalizedCode}`,
          JSON.stringify(entry),
          'EX',
          effectiveTtl,
        ),
        CACHE_OP_TIMEOUT_MS,
        'cc-cache-set-code',
      )
    } catch {
      // Fail open
    }
  }

  async getConnectableCompanies(): Promise<ConnectableCompanyDto[] | null> {
    const client = this.getClient()
    if (!client) return null

    try {
      const raw = await withTimeout(
        client.get(COMPANIES_LIST_KEY),
        CACHE_OP_TIMEOUT_MS,
        'cc-cache-get-companies',
      )
      if (!raw) return null
      return JSON.parse(raw) as ConnectableCompanyDto[]
    } catch {
      return null
    }
  }

  async setConnectableCompanies(
    companies: ConnectableCompanyDto[],
    ttlSec = DEFAULT_TTL_SEC,
  ): Promise<void> {
    const client = this.getClient()
    if (!client) return

    try {
      await withTimeout(
        client.set(
          COMPANIES_LIST_KEY,
          JSON.stringify(companies),
          'EX',
          ttlSec,
        ),
        CACHE_OP_TIMEOUT_MS,
        'cc-cache-set-companies',
      )
    } catch {
      // Fail open
    }
  }

  async invalidateAll(): Promise<void> {
    const client = this.getClient()
    if (!client) return

    try {
      const codeKeys = await withTimeout(
        client.keys(`${CODE_KEY_PREFIX}*`),
        CACHE_OP_TIMEOUT_MS,
        'cc-cache-keys',
      )
      const keysToDelete = [COMPANIES_LIST_KEY, ...codeKeys]
      if (keysToDelete.length > 0) {
        await withTimeout(
          client.del(...keysToDelete),
          CACHE_OP_TIMEOUT_MS,
          'cc-cache-del',
        )
      }
    } catch {
      // Fail open
    }
  }
}
