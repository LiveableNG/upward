import { Injectable, Logger } from '@nestjs/common'
import * as crypto from 'crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import {
  GT_HTTP_TIMEOUT_MS,
  GT_WEBHOOK_MAX_ATTEMPTS,
} from './gt-webhooks.constants'

export interface OutboundProcessResult {
  status: 'sent' | 'dead_letter' | 'already_handled' | 'not_found'
  registrationId?: string | null
}

@Injectable()
export class GtOutboundProcessorService {
  private readonly logger = new Logger(GtOutboundProcessorService.name)

  constructor(private readonly prisma: PrismaService) {}

  async processOutboundLog(logId: string): Promise<OutboundProcessResult> {
    const now = new Date()

    const claimed = await this.prisma.upward_webhook_log.updateMany({
      where: {
        id: logId,
        direction: 'OUTGOING',
        status: { in: ['QUEUED', 'FAILED', 'PENDING'] },
      },
      data: {
        status: 'PROCESSING',
        lockedAt: now,
      },
    })

    const log = await this.prisma.upward_webhook_log.findUnique({
      where: { id: logId },
    })

    if (!log) {
      return { status: 'not_found' }
    }

    if (claimed.count === 0) {
      if (log.status === 'SENT' || log.status === 'DEAD_LETTER') {
        return { status: 'already_handled' }
      }
      return { status: 'already_handled' }
    }

    const payloadObj =
      log.payload && typeof log.payload === 'object'
        ? (log.payload as Record<string, any>)
        : {}
    const eventData =
      payloadObj.data && typeof payloadObj.data === 'object'
        ? (payloadObj.data as Record<string, any>)
        : {}
    const propertyUuid = this.extractPropertyUuid(eventData, log.idempotencyKey)

    const bodyString = JSON.stringify(log.payload)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    }

    if (log.idempotencyKey) {
      headers['Idempotency-Key'] = log.idempotencyKey
    }

    const gtBaseUrl = (process.env['GOODTENANT_API_BASE_URL'] || '').replace(/\/$/, '')
    const gtToken = process.env['GOODTENANT_API_TOKEN']
    if (gtBaseUrl && gtToken && log.url.startsWith(gtBaseUrl)) {
      headers['Authorization'] = `Bearer ${gtToken}`
    }

    const signingSecret = process.env['UPWARD_WEBHOOK_SIGNING_SECRET']
    if (signingSecret) {
      headers['X-Upward-Signature'] = crypto
        .createHmac('sha256', signingSecret)
        .update(bodyString)
        .digest('hex')
    }

    try {
      const response = await fetch(log.url, {
        method: 'POST',
        headers,
        body: bodyString,
        signal: AbortSignal.timeout(GT_HTTP_TIMEOUT_MS),
      })

      const rawText = await response.text()
      let parsedBody: any = null
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText)
        } catch {
          parsedBody = { raw: rawText.slice(0, 1000) }
        }
      }

      if (response.ok) {
        const regIdRaw =
          parsedBody?.registration_id ?? parsedBody?.data?.registration_id
        const registrationId =
          regIdRaw !== undefined && regIdRaw !== null
            ? String(regIdRaw).trim()
            : null

        await this.prisma.upward_webhook_log.update({
          where: { id: log.id },
          data: {
            status: 'SENT',
            responseCode: response.status,
            responseBody: parsedBody ?? undefined,
            errorMessage: null,
            lockedAt: null,
            lastTriedAt: new Date(),
          },
        })

        if (propertyUuid) {
          await this.prisma.upward_user_property
            .updateMany({
              where: { uuid: propertyUuid },
              data: {
                gtSyncStatus: 'SENT',
                ...(registrationId ? { externalRegistrationId: registrationId } : {}),
              },
            })
            .catch((err: any) =>
              this.logger.warn(
                `Failed updating property ${propertyUuid} gtSyncStatus/externalRegistrationId: ${err?.message}`,
              ),
            )
        }

        return { status: 'sent', registrationId }
      }

      const isPermanent4xx =
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 429

      if (isPermanent4xx) {
        const downstreamError = this.extractDownstreamErrorMessage(
          parsedBody,
          `Permanent ${response.status} response from downstream webhook`,
        )

        await this.prisma.upward_webhook_log.update({
          where: { id: log.id },
          data: {
            status: 'DEAD_LETTER',
            responseCode: response.status,
            responseBody: parsedBody ?? undefined,
            errorMessage: downstreamError,
            lockedAt: null,
            lastTriedAt: new Date(),
          },
        })

        if (propertyUuid) {
          await this.markPropertySyncFailed(
            propertyUuid,
            log.event,
            downstreamError,
          )
        }

        this.logger.warn(
          `Outbound GT webhook ${log.id} (${log.event}) permanent ${response.status}; marked DEAD_LETTER: ${downstreamError}`,
        )
        return { status: 'dead_letter' }
      }

      const nextRetries = log.retries + 1
      const exhausted = nextRetries >= GT_WEBHOOK_MAX_ATTEMPTS
      const errMsg = this.extractDownstreamErrorMessage(
        parsedBody,
        `Downstream returned HTTP ${response.status}`,
      )

      await this.prisma.upward_webhook_log.update({
        where: { id: log.id },
        data: {
          status: exhausted ? 'DEAD_LETTER' : 'FAILED',
          responseCode: response.status,
          responseBody: parsedBody ?? undefined,
          errorMessage: errMsg,
          retries: nextRetries,
          lockedAt: null,
          lastTriedAt: new Date(),
        },
      })

      if (exhausted && propertyUuid) {
        await this.markPropertySyncFailed(propertyUuid, log.event, errMsg)
      }

      throw new Error(`Downstream returned HTTP ${response.status}`)
    } catch (error: any) {
      const nextRetries = log.retries + 1
      const exhausted = nextRetries >= GT_WEBHOOK_MAX_ATTEMPTS
      const errMsg = error?.message || 'Outbound webhook delivery error'

      // Ensure log isn't left stuck in PROCESSING on network/timeout errors
      await this.prisma.upward_webhook_log
        .updateMany({
          where: { id: log.id, status: 'PROCESSING' },
          data: {
            status: exhausted ? 'DEAD_LETTER' : 'FAILED',
            errorMessage: errMsg,
            retries: nextRetries,
            lockedAt: null,
            lastTriedAt: new Date(),
          },
        })
        .catch(() => undefined)

      if (exhausted && propertyUuid) {
        await this.markPropertySyncFailed(propertyUuid, log.event, errMsg)
      }

      throw error
    }
  }

  private extractPropertyUuid(
    eventData: Record<string, any>,
    idempotencyKey?: string | null,
  ): string | undefined {
    if (
      typeof eventData.property_uuid === 'string' &&
      eventData.property_uuid.trim()
    ) {
      return eventData.property_uuid.trim()
    }
    if (typeof idempotencyKey === 'string') {
      const match = idempotencyKey.match(/^tenant\.created:([^:]+):/)
      if (match?.[1]?.trim()) {
        return match[1].trim()
      }
    }
    return undefined
  }

  private extractDownstreamErrorMessage(
    parsedBody: any,
    fallback: string,
  ): string {
    const candidate =
      typeof parsedBody?.error?.message === 'string'
        ? parsedBody.error.message
        : Array.isArray(parsedBody?.message)
          ? parsedBody.message.join(', ')
          : typeof parsedBody?.message === 'string'
            ? parsedBody.message
            : typeof parsedBody?.error === 'string'
              ? parsedBody.error
              : null

    const trimmed = candidate?.trim()
    if (trimmed) {
      return trimmed.slice(0, 500)
    }
    return fallback
  }

  private async markPropertySyncFailed(
    propertyUuid: string,
    event: string,
    errorMessage: string,
  ): Promise<void> {
    await this.prisma.upward_user_property
      .updateMany({
        where: {
          uuid: propertyUuid,
          isVerified: false,
          externalUnitId: null,
        },
        data: {
          gtSyncStatus: 'FAILED',
          ...(event === 'tenant.created'
            ? {
                verificationStatus: 'FAILED',
                rejectionReason: errorMessage,
              }
            : {}),
        },
      })
      .catch(() => undefined)
  }
}
