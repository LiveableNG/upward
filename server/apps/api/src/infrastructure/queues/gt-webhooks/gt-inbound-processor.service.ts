import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { HandleGtCompanyEnabledUseCase } from '../../../application/use-cases/company-connection/handle-gt-company-enabled.use-case'
import { HandleGtUnitApprovedUseCase } from '../../../application/use-cases/company-connection/handle-gt-unit-approved.use-case'
import { HandleGtUnitRejectedUseCase } from '../../../application/use-cases/company-connection/handle-gt-unit-rejected.use-case'
import { GT_WEBHOOK_MAX_ATTEMPTS } from './gt-webhooks.constants'

export interface InboundProcessResult {
  status: 'processed' | 'ignored' | 'already_handled' | 'not_found'
  result?: any
}

@Injectable()
export class GtInboundProcessorService {
  private readonly logger = new Logger(GtInboundProcessorService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly handleCompanyEnabled: HandleGtCompanyEnabledUseCase,
    private readonly handleUnitApproved: HandleGtUnitApprovedUseCase,
    private readonly handleUnitRejected: HandleGtUnitRejectedUseCase,
  ) {}

  async processInboundLog(logId: string): Promise<InboundProcessResult> {
    const now = new Date()

    const claimed = await this.prisma.upward_webhook_log.updateMany({
      where: {
        id: logId,
        direction: 'INCOMING',
        status: { in: ['QUEUED', 'FAILED'] },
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
      return { status: 'already_handled' }
    }

    if (!log.platformId) {
      await this.prisma.upward_webhook_log.update({
        where: { id: log.id },
        data: {
          status: 'DEAD_LETTER',
          errorMessage: 'Inbound webhook log missing platformId',
          lockedAt: null,
          lastTriedAt: new Date(),
        },
      })
      return { status: 'already_handled' }
    }

    const payloadObj =
      log.payload && typeof log.payload === 'object'
        ? (log.payload as Record<string, any>)
        : {}
    const eventData =
      payloadObj.data && typeof payloadObj.data === 'object'
        ? (payloadObj.data as Record<string, any>)
        : payloadObj

    try {
      let handlerResult: any = null

      switch (log.event) {
        case 'company.collect_rent_enabled':
          handlerResult = await this.handleCompanyEnabled.execute(
            log.platformId,
            eventData as any,
          )
          break
        case 'unit.approved':
          handlerResult = await this.handleUnitApproved.execute(
            log.platformId,
            eventData as any,
          )
          break
        case 'unit.rejected':
        case 'unit.disapproved':
          handlerResult = await this.handleUnitRejected.execute(
            log.platformId,
            eventData as any,
          )
          break
        default:
          await this.prisma.upward_webhook_log.update({
            where: { id: log.id },
            data: {
              status: 'IGNORED',
              responseCode: 200,
              errorMessage: `Unhandled event '${log.event}'`,
              lockedAt: null,
              lastTriedAt: new Date(),
            },
          })
          return { status: 'ignored' }
      }

      await this.prisma.upward_webhook_log.update({
        where: { id: log.id },
        data: {
          status: 'PROCESSED',
          responseCode: 200,
          responseBody: handlerResult ?? undefined,
          errorMessage: null,
          lockedAt: null,
          lastTriedAt: new Date(),
        },
      })

      return { status: 'processed', result: handlerResult }
    } catch (error: any) {
      const isPermanentValidation = error instanceof BadRequestException
      const nextRetries = log.retries + 1
      const exhausted = isPermanentValidation || nextRetries >= GT_WEBHOOK_MAX_ATTEMPTS
      const errMsg = error?.message || 'Inbound webhook processing error'

      await this.prisma.upward_webhook_log.update({
        where: { id: log.id },
        data: {
          status: exhausted ? 'DEAD_LETTER' : 'FAILED',
          errorMessage: errMsg,
          retries: nextRetries,
          lockedAt: null,
          lastTriedAt: new Date(),
        },
      })

      if (isPermanentValidation) {
        this.logger.warn(
          `Inbound GT webhook ${log.id} (${log.event}) permanent validation error: ${errMsg}`,
        )
        return { status: 'already_handled' }
      }

      throw error
    }
  }
}
