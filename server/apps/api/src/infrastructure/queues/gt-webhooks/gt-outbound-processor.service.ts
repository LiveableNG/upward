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
    const propertyUuid =
      typeof eventData.property_uuid === 'string'
        ? eventData.property_uuid
        : undefined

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

        if (log.event === 'alliance.tenant_onboarded') {
          const allianceDealUuid =
            typeof payloadObj.alliance_deal_uuid === 'string'
              ? payloadObj.alliance_deal_uuid
              : undefined
          const upwardPropertyUuid =
            typeof payloadObj.upward_property_uuid === 'string'
              ? payloadObj.upward_property_uuid
              : undefined
          const returnedUnitIdRaw =
            parsedBody?.data?.unit_id ?? parsedBody?.unit_id
          const returnedPropertyIdRaw =
            parsedBody?.data?.property_id ?? parsedBody?.property_id
          const returnedUnitId =
            returnedUnitIdRaw !== undefined && returnedUnitIdRaw !== null
              ? String(returnedUnitIdRaw).trim()
              : null
          const returnedPropertyId =
            returnedPropertyIdRaw !== undefined && returnedPropertyIdRaw !== null
              ? String(returnedPropertyIdRaw).trim()
              : null

          if (allianceDealUuid) {
            await (this.prisma as any).upward_alliance_offer
              .updateMany({
                where: { uuid: allianceDealUuid },
                data: { handoverStatus: 'GT_SYNCED' },
              })
              .catch((err: any) =>
                this.logger.warn(
                  `Failed updating alliance offer ${allianceDealUuid} handoverStatus=GT_SYNCED: ${err?.message}`,
                ),
              )
          }

          if (upwardPropertyUuid) {
            await this.prisma.upward_user_property
              .updateMany({
                where: { uuid: upwardPropertyUuid },
                data: {
                  gtSyncStatus: 'SENT',
                  isVerified: true,
                  verificationStatus: 'VERIFIED',
                  ...(returnedUnitId ? { externalUnitId: returnedUnitId } : {}),
                  ...(returnedPropertyId
                    ? { externalPropertyId: returnedPropertyId }
                    : {}),
                },
              })
              .catch((err: any) =>
                this.logger.warn(
                  `Failed updating GT onboarded property ${upwardPropertyUuid}: ${err?.message}`,
                ),
              )
          }
        } else if (propertyUuid) {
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
        await this.prisma.upward_webhook_log.update({
          where: { id: log.id },
          data: {
            status: 'DEAD_LETTER',
            responseCode: response.status,
            responseBody: parsedBody ?? undefined,
            errorMessage: `Permanent ${response.status} response from downstream webhook`,
            lockedAt: null,
            lastTriedAt: new Date(),
          },
        })

        if (propertyUuid) {
          await this.prisma.upward_user_property
            .updateMany({
              where: { uuid: propertyUuid },
              data: { gtSyncStatus: 'FAILED' },
            })
            .catch(() => undefined)
        }

        this.logger.warn(
          `Outbound GT webhook ${log.id} (${log.event}) permanent ${response.status}; marked DEAD_LETTER`,
        )
        return { status: 'dead_letter' }
      }

      const nextRetries = log.retries + 1
      const exhausted = nextRetries >= GT_WEBHOOK_MAX_ATTEMPTS
      const errMsg = `Downstream returned HTTP ${response.status}`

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
        await this.prisma.upward_user_property
          .updateMany({
            where: { uuid: propertyUuid },
            data: { gtSyncStatus: 'FAILED' },
          })
          .catch(() => undefined)
      }

      throw new Error(errMsg)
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
        await this.prisma.upward_user_property
          .updateMany({
            where: { uuid: propertyUuid },
            data: { gtSyncStatus: 'FAILED' },
          })
          .catch(() => undefined)
      }

      throw error
    }
  }
}
