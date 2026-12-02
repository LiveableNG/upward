import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { UnrecoverableError } from 'bullmq'
import * as fs from 'fs/promises'
import * as path from 'path'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service'
import { AssetManagementProviderRegistry } from '../../providers/asset-management/asset-management-provider.registry'
import { ArmConnectInvestmentProvider } from '../../providers/asset-management/arm-connect-investment.provider'
import {
  ArmOperationError,
  InvestorOnboardingRequest,
  OnboardingDocumentAsset,
} from '../../../domains/rent-savings/asset-management.provider'
import {
  ARM_NOTIFICATION_QUEUE,
  IArmNotificationQueue,
} from '../../../domains/rent-savings/arm-job.interface'
import { ArmNotificationProcessorService } from './arm-notification-processor.service'

export interface ArmJobProcessResult {
  status: 'completed' | 'already_completed' | 'skipped_locked_or_done' | 'not_found'
  armInstructionId?: string | null
  reconciledExisting?: boolean
}

@Injectable()
export class ArmJobProcessorService {
  private readonly logger = new Logger(ArmJobProcessorService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRegistry: AssetManagementProviderRegistry,
    @Optional()
    @Inject(ARM_NOTIFICATION_QUEUE)
    private readonly notificationQueue?: IArmNotificationQueue,
    @Optional()
    private readonly notificationProcessor?: ArmNotificationProcessorService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  /**
   * Atomically claims and executes a durable ARM job from `upward_arm_job`.
   * Guarantees:
   * 1. Never executes if `armInstructionId` is already persisted or status is `COMPLETED`.
   * 2. Only ONE concurrent worker can transition `QUEUED -> PROCESSING` via Postgres CAS lock.
   * 3. On retries (attempt > 1), queries ARM `GET /product/Transactions?TransactionId=...`
   *    (both primary and omnibus-fallback deterministic UUIDs) BEFORE ever re-submitting.
   * 4. On success -> enqueues independent `USER_SUCCESS` + `ADMIN_SUCCESS` jobs onto `arm-notifications`
   *    (so email outages retry independently and NEVER re-run ARM).
   * 5. On terminal failure -> enqueues `ADMIN_FAILURE` ONLY onto `arm-notifications` (never alarms user).
   */
  async processArmJob(
    armJobId: number,
    options?: { isFinalBullMqAttempt?: boolean },
  ): Promise<ArmJobProcessResult> {
    const job = await this.prisma.upward_arm_job.findUnique({
      where: { id: armJobId },
    })

    if (!job) {
      this.logger.warn(`ARM job ID ${armJobId} not found in database; skipping.`)
      return { status: 'not_found' }
    }

    // Hard Guard #1: Never re-execute an already-completed or instruction-assigned job
    if (job.status === 'COMPLETED' || job.armInstructionId) {
      this.logger.log(
        `ARM job ${job.uuid} (${job.idempotencyKey}) already completed with instructionId=${job.armInstructionId}; skipping duplicate execution.`,
      )
      await this.dispatchSuccessNotifications(job)
      return {
        status: 'already_completed',
        armInstructionId: job.armInstructionId,
      }
    }

    // Hard Guard #2: Atomic Postgres Compare-And-Swap lock (QUEUED -> PROCESSING)
    const claim = await this.prisma.upward_arm_job.updateMany({
      where: {
        id: job.id,
        status: 'QUEUED',
        armInstructionId: null,
      },
      data: {
        status: 'PROCESSING',
        attempts: { increment: 1 },
        lockedAt: new Date(),
      },
    })

    if (claim.count === 0) {
      this.logger.warn(
        `ARM job ${job.uuid} (${job.idempotencyKey}) could not be claimed (already PROCESSING, COMPLETED, or FAILED); skipping.`,
      )
      return { status: 'skipped_locked_or_done' }
    }

    const currentAttempt = job.attempts + 1
    const payload = (job.payload as Record<string, any>) || {}
    const providerKey = String(payload.provider || 'ARM')
    const provider = this.providerRegistry.getProvider(providerKey)

    this.logger.log(
      `Processing ARM job ${job.uuid} [${job.jobType}] ref=${job.reference} attempt=${currentAttempt}/${job.maxAttempts} armTxId=${job.armTransactionId}`,
    )

    try {
      // Hard Guard #3: Before retrying a SUBSCRIBE or REDEEM call, verify with ARM whether
      // the previous attempt already succeeded before crashing/timing out!
      if (
        currentAttempt > 1 &&
        (job.jobType === 'SUBSCRIBE' || job.jobType === 'REDEEM') &&
        provider.getTransactionStatus
      ) {
        const recovered = await this.checkExistingArmExecution(
          provider,
          job.jobType,
          job.armTransactionId,
        )
        if (recovered) {
          this.logger.log(
            `Recovered already-executed ARM instruction for job ${job.uuid} on retry (instructionId=${recovered.armInstructionId}); avoiding duplicate ARM call!`,
          )
          await this.finalizeSuccess(job, {
            armInstructionId: recovered.armInstructionId,
            armTransactionId: recovered.armTransactionId,
            result: {
              reconciledOnRetry: true,
              ...recovered,
            },
          })
          return {
            status: 'completed',
            armInstructionId: recovered.armInstructionId,
            reconciledExisting: true,
          }
        }
      }

      // Execute the authoritative ARM call using the pre-committed armTransactionId
      if (job.jobType === 'SUBSCRIBE') {
        const amountKobo = job.amountKobo ?? BigInt(payload.amountKobo || 0)
        if (amountKobo <= 0n) {
          throw new ArmOperationError('Invalid subscription amount (<= 0)', 400, false)
        }

        const purchaseRes = await provider.subscribe({
          membershipId: String(payload.membershipId || 'OMNIBUS_MASTER'),
          productCode: String(payload.productCode || 'ARMMMF'),
          amountKobo,
          reference: String(payload.armReference || `ARM-${job.reference}`),
          reInvestDividends: payload.reInvestDividends !== false,
          transactionId: job.armTransactionId,
        })

        const instructionId =
          purchaseRes.purchaseId || purchaseRes.transactionId || job.armTransactionId
        await this.finalizeSuccess(job, {
          armInstructionId: instructionId,
          armTransactionId: purchaseRes.transactionId || job.armTransactionId,
          result: {
            purchaseId: purchaseRes.purchaseId || null,
            transactionId: purchaseRes.transactionId || job.armTransactionId,
            membershipId: purchaseRes.membershipId || null,
            accountNumber: purchaseRes.accountNumber || null,
            unitsAllocated: purchaseRes.unitsAllocated ?? null,
            message: purchaseRes.message || 'ARM subscription completed',
          },
        })

        return {
          status: 'completed',
          armInstructionId: instructionId,
        }
      }

      if (job.jobType === 'REDEEM') {
        const amountKobo = job.amountKobo ?? BigInt(payload.amountKobo || 0)
        if (amountKobo <= 0n) {
          throw new ArmOperationError('Invalid redemption amount (<= 0)', 400, false)
        }

        const holdingsRepo = (this.prisma as any)?.upward_arm_vault_holding
        const openHoldings: Array<{
          id: number
          membershipId: string
          productCode: string
          productAccountNumber: string | null
          principalKobo: bigint
          redeemedKobo: bigint
        }> =
          job.vaultId && holdingsRepo?.findMany
            ? (
                await holdingsRepo
                  .findMany({
                    where: { vaultId: job.vaultId },
                    orderBy: { id: 'asc' },
                  })
                  .catch(() => [])
              ).filter((h: any) => BigInt(h.principalKobo ?? 0n) > BigInt(h.redeemedKobo ?? 0n))
            : []

        let redeemRes: any
        const holdingSplits: Array<{ holdingId: number; membershipId: string; amountKobo: string }> = []

        if (openHoldings.length > 1) {
          let remainingToRedeem = amountKobo
          const perHoldingRes: any[] = []
          for (let i = 0; i < openHoldings.length && remainingToRedeem > 0n; i++) {
            const h = openHoldings[i]!
            const available = BigInt(h.principalKobo) - BigInt(h.redeemedKobo)
            if (available <= 0n) continue
            const sliceKobo =
              i === openHoldings.length - 1 || remainingToRedeem <= available
                ? remainingToRedeem
                : available
            const sliceTxId =
              i === 0
                ? job.armTransactionId
                : ArmConnectInvestmentProvider.deriveOmnibusTransactionId(
                    `${job.armTransactionId}:${h.membershipId}:${i}`,
                  )
            const r = await provider.redeem({
              membershipId: h.membershipId,
              productCode: h.productCode || String(payload.productCode || 'ARMMMF'),
              productAccountNumber:
                h.productAccountNumber || `${h.membershipId}-${h.productCode || 'ARMMMF'}-01`,
              amountKobo: sliceKobo,
              reference: `${payload.armReference || `RED-${job.reference}`}-H${i + 1}`,
              transactionId: sliceTxId,
            })
            perHoldingRes.push(r)
            holdingSplits.push({
              holdingId: h.id,
              membershipId: r.membershipId || h.membershipId,
              amountKobo: sliceKobo.toString(),
            })
            remainingToRedeem -= sliceKobo
          }
          redeemRes = perHoldingRes[0] || {
            success: true,
            transactionId: job.armTransactionId,
            membershipId: openHoldings[0]!.membershipId,
          }
        } else {
          const singleHolding = openHoldings[0]
          const targetMembershipId =
            singleHolding?.membershipId || String(payload.membershipId || 'OMNIBUS_MASTER')
          const targetProductCode =
            singleHolding?.productCode || String(payload.productCode || 'ARMMMF')
          const targetAccountNumber =
            singleHolding?.productAccountNumber ||
            String(payload.productAccountNumber || 'OMNIBUS_FLOAT_01')

          redeemRes = await provider.redeem({
            membershipId: targetMembershipId,
            productCode: targetProductCode,
            productAccountNumber: targetAccountNumber,
            amountKobo,
            reference: String(payload.armReference || `RED-${job.reference}`),
            transactionId: job.armTransactionId,
          })
          if (singleHolding) {
            holdingSplits.push({
              holdingId: singleHolding.id,
              membershipId: redeemRes.membershipId || singleHolding.membershipId,
              amountKobo: amountKobo.toString(),
            })
          }
        }

        const instructionId =
          redeemRes.withdrawalId || redeemRes.transactionId || job.armTransactionId
        await this.finalizeSuccess(job, {
          armInstructionId: instructionId,
          armTransactionId: redeemRes.transactionId || job.armTransactionId,
          result: {
            withdrawalId: redeemRes.withdrawalId || null,
            transactionId: redeemRes.transactionId || job.armTransactionId,
            membershipId: redeemRes.membershipId || null,
            accountNumber: redeemRes.accountNumber || null,
            holdingSplits: holdingSplits.length > 0 ? holdingSplits : undefined,
            message: redeemRes.message || 'ARM redemption completed',
            reason: payload.reason || 'SETTLEMENT',
          },
        })

        return {
          status: 'completed',
          armInstructionId: instructionId,
        }
      }

      if (job.jobType === 'ONBOARD') {
        if (!provider.onboardInvestor) {
          throw new ArmOperationError(
            `Provider ${provider.providerName} does not support investor onboarding`,
            400,
            false,
          )
        }
        const onboardingPayload = payload.onboardingRequest as InvestorOnboardingRequest
        if (!onboardingPayload) {
          throw new ArmOperationError('Missing onboardingRequest payload on ARM job', 400, false)
        }

        let hydratedPayload = await this.hydrateOnboardingDocuments(onboardingPayload)
        hydratedPayload = await this.hydrateOnboardingBankDetails(job.userId, hydratedPayload)
        const onboardRes = await provider.onboardInvestor(hydratedPayload)
        if (!onboardRes.success) {
          const reason = onboardRes.failureReason || 'ARM onboarding rejected'
          const httpStatus = onboardRes.httpStatus || 400
          const isTransient =
            httpStatus === 408 ||
            httpStatus === 429 ||
            httpStatus >= 500 ||
            /timeout|temporar|unavailable|rate limit|502|503|504|network|unable to verify merchant|try again/i.test(
              reason,
            )
          throw new ArmOperationError(reason, isTransient ? 503 : httpStatus, isTransient)
        }

        const instructionId =
          onboardRes.customerMembershipId || onboardRes.customerId || job.armTransactionId
        await this.finalizeSuccess(job, {
          armInstructionId: instructionId,
          armTransactionId: job.armTransactionId,
          result: {
            status: onboardRes.status,
            customerId: onboardRes.customerId || null,
            trackingId: onboardRes.trackingId || null,
            customerMembershipId: onboardRes.customerMembershipId || null,
            crmAccountNumber: onboardRes.crmAccountNumber || null,
            completedSections: onboardRes.completedSections ?? 63,
          },
        })

        return {
          status: 'completed',
          armInstructionId: instructionId,
        }
      }

      throw new ArmOperationError(`Unsupported ARM jobType: ${job.jobType}`, 400, false)
    } catch (err: any) {
      const errorMessage = err?.message || String(err)
      const isNonRetryable = err instanceof ArmOperationError && !err.retryable
      const exhausted =
        isNonRetryable ||
        currentAttempt >= job.maxAttempts ||
        Boolean(options?.isFinalBullMqAttempt)

      if (!exhausted) {
        this.logger.warn(
          `Transient failure on ARM job ${job.uuid} (attempt ${currentAttempt}/${job.maxAttempts}); releasing lock to QUEUED for backoff retry: ${errorMessage}`,
        )
        await this.prisma.upward_arm_job.updateMany({
          where: {
            id: job.id,
            status: 'PROCESSING',
            armInstructionId: null,
          },
          data: {
            status: 'QUEUED',
            lockedAt: null,
            lastError: errorMessage,
          },
        })
        throw err
      }

      this.logger.error(
        `ARM job ${job.uuid} [${job.jobType}] terminally FAILED after attempt ${currentAttempt}/${job.maxAttempts} (nonRetryable=${isNonRetryable}): ${errorMessage}`,
      )

      await this.finalizeFailure(job, currentAttempt, errorMessage)

      if (isNonRetryable) {
        throw new UnrecoverableError(errorMessage)
      }
      throw err
    }
  }

  private async hydrateOnboardingDocuments(
    request: InvestorOnboardingRequest,
  ): Promise<InvestorOnboardingRequest> {
    if (!request.documents) return request

    const hydrateOne = async (
      doc?: string | OnboardingDocumentAsset,
    ): Promise<string | OnboardingDocumentAsset | undefined> => {
      if (!doc || typeof doc === 'string') return doc
      if (doc.base64) return doc
      if (!doc.s3Key) return doc

      if (doc.s3Key.startsWith('local:')) {
        const relPath = doc.s3Key.slice('local:'.length).replace(/^\/+/, '')
        const absPath = path.resolve(process.cwd(), '.uploads', relPath)
        const buf = await fs.readFile(absPath)
        return { ...doc, base64: buf.toString('base64') }
      }

      if (!this.s3Service) {
        throw new ArmOperationError(
          `Cannot hydrate ARM onboarding document (${doc.s3Key}): S3Service unavailable`,
          500,
          true,
        )
      }
      const buf = await this.s3Service.getFileBuffer(doc.s3Key)
      return { ...doc, base64: buf.toString('base64') }
    }

    const [passport, bvn_passport, id_card, utility_bill] = await Promise.all([
      hydrateOne(request.documents.passport),
      hydrateOne(request.documents.bvn_passport),
      hydrateOne(request.documents.id_card),
      hydrateOne(request.documents.utility_bill),
    ])

    return {
      ...request,
      documents: {
        passport,
        bvn_passport,
        id_card,
        utility_bill,
      },
    }
  }

  private async hydrateOnboardingBankDetails(
    userId: number | null | undefined,
    request: InvestorOnboardingRequest,
  ): Promise<InvestorOnboardingRequest> {
    if (request.bankDetails?.bankCode && request.bankDetails?.accountNumber) {
      return request
    }
    if (!userId || !this.prisma) return request

    // Prefer the user's generated Paystack-Titan DVA for ARM onboarding
    if (this.prisma.upward_rent_vault?.findFirst) {
      const vaultWithDva = await this.prisma.upward_rent_vault
        .findFirst({
          where: { userId, dvaAccountNumber: { not: null } },
          orderBy: { createdAt: 'desc' },
          select: { dvaAccountNumber: true, dvaAccountName: true, dvaBankName: true },
        })
        .catch(() => null)
      if (vaultWithDva?.dvaAccountNumber) {
        const titanCode = process.env.ARM_PAYSTACK_TITAN_BANK_CODE?.trim() || '100039'
        const fallbackName =
          `Upward / ${request.personalDetails?.firstName || ''} ${request.personalDetails?.surname || ''}`
            .replace(/\s+/g, ' ')
            .trim()
        return {
          ...request,
          bankDetails: {
            bankCode: titanCode,
            nibbsCode: titanCode,
            bankName: vaultWithDva.dvaBankName || 'Paystack-Titan',
            accountNumber: vaultWithDva.dvaAccountNumber,
            accountName: vaultWithDva.dvaAccountName || fallbackName,
          },
        }
      }
    }

    if (!this.prisma.upward_user_bank_details?.findUnique) return request
    const savedBank = await this.prisma.upward_user_bank_details.findUnique({
      where: { userId },
    })
    if (!savedBank?.bankCode || !savedBank?.accountNumber) return request
    return {
      ...request,
      bankDetails: {
        bankCode: savedBank.bankCode,
        bankName: savedBank.bankName || 'Commercial Bank',
        accountNumber: savedBank.accountNumber,
        accountName:
          savedBank.accountName ||
          `${request.personalDetails?.firstName || ''} ${request.personalDetails?.surname || ''}`.trim() ||
          'Account Holder',
      },
    }
  }

  private async checkExistingArmExecution(
    provider: ReturnType<AssetManagementProviderRegistry['getProvider']>,
    jobType: string,
    primaryTransactionId: string,
  ): Promise<{ armInstructionId: string; armTransactionId: string; message?: string } | null> {
    if (!provider.getTransactionStatus) return null

    const candidateTxIds = [
      primaryTransactionId,
      ArmConnectInvestmentProvider.deriveOmnibusTransactionId(primaryTransactionId),
    ]

    for (const txId of candidateTxIds) {
      try {
        const items = await provider.getTransactionStatus({ transactionId: txId })
        for (const item of items) {
          const instructionId = jobType === 'SUBSCRIBE' ? item.purchaseId : item.withdrawalId
          if (instructionId) {
            return {
              armInstructionId: instructionId,
              armTransactionId: item.transactionId || txId,
              message: item.message,
            }
          }
        }
      } catch (err: any) {
        this.logger.warn(
          `Pre-retry ARM status lookup failed for txId=${txId} (will proceed carefully): ${err?.message}`,
        )
      }
    }

    return null
  }

  private async finalizeSuccess(
    job: {
      id: number
      uuid: string
      idempotencyKey: string
      jobType: string
      vaultId: number | null
      userId: number | null
      transactionId: number | null
      amountKobo: bigint | null
      reference: string
      armTransactionId: string
      payload: unknown
      notifiedUserAt: Date | null
      notifiedAdminAt: Date | null
    },
    outcome: {
      armInstructionId: string
      armTransactionId: string
      result: Record<string, unknown>
    },
  ) {
    const completedAt = new Date()

    await this.prisma.$transaction(async (tx) => {
      await tx.upward_arm_job.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          armInstructionId: outcome.armInstructionId,
          result: outcome.result as any,
          completedAt,
          lockedAt: null,
          lastError: null,
        },
      })

      const resolvedMembershipId =
        typeof outcome.result.membershipId === 'string' && /^\d+$/.test(outcome.result.membershipId)
          ? outcome.result.membershipId
          : null
      const resolvedAccountNumber =
        typeof outcome.result.accountNumber === 'string' && outcome.result.accountNumber.trim()
          ? outcome.result.accountNumber.trim()
          : null

      if (job.jobType === 'SUBSCRIBE') {
        if (job.vaultId) {
          const currentVault = await tx.upward_rent_vault
            .findUnique({
              where: { id: job.vaultId },
              select: { providerMembershipId: true, providerAccountNumber: true },
            })
            .catch(() => null)
          const needsMembershipBackfill =
            resolvedMembershipId &&
            (!currentVault?.providerMembershipId || !/^\d+$/.test(currentVault.providerMembershipId))

          await tx.upward_rent_vault.update({
            where: { id: job.vaultId },
            data: {
              armPurchaseId: outcome.armInstructionId,
              ...(resolvedMembershipId ? { armHoldingMembershipId: resolvedMembershipId } : {}),
              ...(needsMembershipBackfill
                ? {
                    providerMembershipId: resolvedMembershipId,
                    providerAccountNumber:
                      resolvedAccountNumber || `${resolvedMembershipId}-ARMMMF-01`,
                    providerCrmStatus: 'Approved',
                  }
                : {}),
            },
          })

          const txHoldingsRepo = (tx as any)?.upward_arm_vault_holding
          const subscribedAmountKobo = job.amountKobo ?? BigInt((job.payload as any)?.amountKobo || 0)
          const holdingProductCode = String((job.payload as any)?.productCode || 'ARMMMF')
          if (txHoldingsRepo?.upsert && resolvedMembershipId && subscribedAmountKobo > 0n) {
            await txHoldingsRepo
              .upsert({
                where: {
                  vaultId_membershipId_productCode: {
                    vaultId: job.vaultId,
                    membershipId: resolvedMembershipId,
                    productCode: holdingProductCode,
                  },
                },
                create: {
                  vaultId: job.vaultId,
                  membershipId: resolvedMembershipId,
                  productCode: holdingProductCode,
                  productAccountNumber:
                    resolvedAccountNumber || `${resolvedMembershipId}-${holdingProductCode}-01`,
                  principalKobo: subscribedAmountKobo,
                  redeemedKobo: 0n,
                },
                update: {
                  principalKobo: { increment: subscribedAmountKobo },
                  ...(resolvedAccountNumber ? { productAccountNumber: resolvedAccountNumber } : {}),
                },
              })
              .catch(() => {})
          }
        }
        if (job.transactionId) {
          const existingTx = await tx.upward_rent_vault_transaction.findUnique({
            where: { id: job.transactionId },
            select: { metadata: true },
          })
          const prevMeta = (existingTx?.metadata as Record<string, unknown>) || {}
          await tx.upward_rent_vault_transaction.update({
            where: { id: job.transactionId },
            data: {
              metadata: {
                ...prevMeta,
                fundingType: 'ARM_SUBSCRIPTION',
                holdingLocation: 'ARM_MMF',
                routingTarget: 'HOLD_IN_DVA',
                routingStatus: 'ROUTED',
                armSyncStatus: 'COMPLETED',
                armPurchaseId: outcome.armInstructionId,
                armTransactionId: outcome.armTransactionId,
                ...(resolvedMembershipId ? { armMembershipId: resolvedMembershipId } : {}),
                ...(resolvedAccountNumber ? { armAccountNumber: resolvedAccountNumber } : {}),
                armCompletedAt: completedAt.toISOString(),
              } as any,
            },
          })
        }

        // If this SUBSCRIBE job previously failed and parked funds in the user's DVA holding wallet,
        // release the hold now that ARM confirmed the investment.
        if (job.userId && tx.upward_wallet && tx.upward_wallet_transaction) {
          const holdRef = `ARM_HOLD_${job.reference}`
          const sweepRef = `ARM_SWEEP_${job.reference}`
          const heldTx = await tx.upward_wallet_transaction.findUnique({
            where: { reference: holdRef },
          })
          const alreadySwept = await tx.upward_wallet_transaction.findUnique({
            where: { reference: sweepRef },
          })
          if (heldTx && !alreadySwept) {
            const wallet = await tx.upward_wallet.findUnique({
              where: { userId: job.userId },
            })
            if (wallet) {
              const releaseAmount = Math.min(wallet.balance, heldTx.amount)
              if (releaseAmount > 0) {
                await tx.upward_wallet.update({
                  where: { id: wallet.id },
                  data: {
                    balance: Math.max(0, Number((wallet.balance - releaseAmount).toFixed(2))),
                  },
                })
              }
              const heldMeta = (heldTx.metadata as Record<string, unknown>) || {}
              await tx.upward_wallet_transaction.update({
                where: { id: heldTx.id },
                data: {
                  metadata: {
                    ...heldMeta,
                    routingStatus: 'ROUTED',
                    routedAt: completedAt.toISOString(),
                    routedReference: sweepRef,
                    armInstructionId: outcome.armInstructionId,
                  } as any,
                },
              })
              await tx.upward_wallet_transaction.create({
                data: {
                  walletId: wallet.id,
                  userId: job.userId,
                  type: 'SWEEP_TO_ARM',
                  status: 'SUCCESS',
                  amount: -Math.abs(heldTx.amount),
                  reference: sweepRef,
                  narration: `Retried rent savings deposit invested into ARM Money Market Fund`,
                  metadata: {
                    fundingType: 'SWEEP_TO_ARM',
                    holdingLocation: 'ARM_MMF',
                    routingTarget: 'HOLD_IN_DVA',
                    routingStatus: 'ROUTED',
                    sourceReference: holdRef,
                    armJobId: job.id,
                    armJobUuid: job.uuid,
                    armInstructionId: outcome.armInstructionId,
                  } as any,
                },
              })
            }
          }
        }
      } else if (job.jobType === 'REDEEM') {
        if (job.vaultId) {
          const currentVault = await tx.upward_rent_vault
            .findUnique({
              where: { id: job.vaultId },
              select: { providerMembershipId: true },
            })
            .catch(() => null)
          const needsMembershipBackfill =
            resolvedMembershipId &&
            (!currentVault?.providerMembershipId || !/^\d+$/.test(currentVault.providerMembershipId))

          await tx.upward_rent_vault.update({
            where: { id: job.vaultId },
            data: {
              armWithdrawalId: outcome.armInstructionId,
              ...(needsMembershipBackfill
                ? {
                    providerMembershipId: resolvedMembershipId,
                    providerAccountNumber:
                      resolvedAccountNumber || `${resolvedMembershipId}-ARMMMF-01`,
                    providerCrmStatus: 'Approved',
                  }
                : {}),
            },
          })

          const txHoldingsRepo = (tx as any)?.upward_arm_vault_holding
          const splits = Array.isArray(outcome.result.holdingSplits)
            ? (outcome.result.holdingSplits as Array<{ holdingId?: number; amountKobo?: string }>)
            : null
          if (txHoldingsRepo?.update && splits && splits.length > 0) {
            for (const sp of splits) {
              if (sp.holdingId && sp.amountKobo) {
                await txHoldingsRepo
                  .update({
                    where: { id: sp.holdingId },
                    data: { redeemedKobo: { increment: BigInt(sp.amountKobo) } },
                  })
                  .catch(() => {})
              }
            }
          } else if (txHoldingsRepo?.updateMany && resolvedMembershipId && job.amountKobo && job.amountKobo > 0n) {
            await txHoldingsRepo
              .updateMany({
                where: {
                  vaultId: job.vaultId,
                  membershipId: resolvedMembershipId,
                  productCode: String((job.payload as any)?.productCode || 'ARMMMF'),
                },
                data: { redeemedKobo: { increment: job.amountKobo } },
              })
              .catch(() => {})
          }
        }
        if (job.transactionId) {
          const existingTx = await tx.upward_rent_vault_transaction.findUnique({
            where: { id: job.transactionId },
            select: { metadata: true },
          })
          const prevMeta = (existingTx?.metadata as Record<string, unknown>) || {}
          await tx.upward_rent_vault_transaction.update({
            where: { id: job.transactionId },
            data: {
              metadata: {
                ...prevMeta,
                armSyncStatus: 'COMPLETED',
                ...(prevMeta.payoutStatus === 'PROCESSING_REDEMPTION'
                  ? { payoutStatus: 'DISBURSED' }
                  : {}),
                armWithdrawalId: outcome.armInstructionId,
                armTransactionId: outcome.armTransactionId,
                ...(resolvedMembershipId ? { armMembershipId: resolvedMembershipId } : {}),
                ...(resolvedAccountNumber ? { armAccountNumber: resolvedAccountNumber } : {}),
                armCompletedAt: completedAt.toISOString(),
              } as any,
            },
          })
        }
        // Mark any pending bank payout ledger row for this redemption as SUCCESS / ROUTED
        if (job.reference && tx.upward_wallet_transaction) {
          const payoutRef = `PAYOUT_${job.reference}`
          const pendingPayout = await tx.upward_wallet_transaction
            .findUnique({ where: { reference: payoutRef } })
            .catch(() => null)
          if (pendingPayout) {
            const pMeta = (pendingPayout.metadata as Record<string, unknown>) || {}
            await tx.upward_wallet_transaction
              .update({
                where: { id: pendingPayout.id },
                data: {
                  status: 'SUCCESS',
                  metadata: {
                    ...pMeta,
                    routingStatus: 'ROUTED',
                    routedAt: completedAt.toISOString(),
                    armWithdrawalId: outcome.armInstructionId,
                  } as any,
                },
              })
              .catch(() => {})
          }
        }
      } else if (job.jobType === 'ONBOARD') {
        const membershipId = outcome.result.customerMembershipId
          ? String(outcome.result.customerMembershipId)
          : outcome.result.customerId
            ? String(outcome.result.customerId)
            : null
        const crmAccount = outcome.result.crmAccountNumber
          ? String(outcome.result.crmAccountNumber)
          : null
        const statusStr = outcome.result.status ? String(outcome.result.status) : 'Submitted'

        if (job.userId) {
          await tx.upward_kyc_verification.updateMany({
            where: { userId: job.userId },
            data: {
              armCustomerMembershipId: membershipId,
              armCrmAccountNumber: crmAccount,
              armSyncStatus: statusStr,
              armFailureReason: null,
              armCompletedSections: Number(outcome.result.completedSections ?? 63),
            },
          })
        }
        if (job.vaultId) {
          await tx.upward_rent_vault.update({
            where: { id: job.vaultId },
            data: {
              investmentProvider: 'ARM',
              providerMembershipId: membershipId,
              providerAccountNumber: crmAccount,
              providerCrmStatus: statusStr,
            },
          })
        }
      }
    })

    // Dispatch decoupled notifications AFTER DB commit — notification errors can NEVER fail ARM!
    await this.dispatchSuccessNotifications(job)
  }

  private async dispatchSuccessNotifications(job: {
    id: number
    uuid: string
    jobType: string
    userId: number | null
    notifiedUserAt: Date | null
    notifiedAdminAt: Date | null
  }) {
    // 1. User notification (for SUBSCRIBE & REDEEM)
    if (!job.notifiedUserAt && job.userId && (job.jobType === 'SUBSCRIBE' || job.jobType === 'REDEEM')) {
      const payload = {
        armJobId: job.id,
        armJobUuid: job.uuid,
        kind: 'USER_SUCCESS' as const,
      }
      if (this.notificationQueue) {
        await this.notificationQueue.enqueueNotification(payload).catch((err) => {
          this.logger.warn(
            `Could not enqueue USER_SUCCESS notification for job ${job.uuid} (reconciler will retry): ${err?.message}`,
          )
        })
      } else if (this.notificationProcessor) {
        await this.notificationProcessor.processNotification(payload).catch((err) => {
          this.logger.error(
            `Direct USER_SUCCESS notification failed for job ${job.uuid}: ${err?.message}`,
          )
        })
      }
    } else if (!job.notifiedUserAt && job.jobType === 'ONBOARD') {
      await this.prisma.upward_arm_job
        .updateMany({
          where: { id: job.id, notifiedUserAt: null },
          data: { notifiedUserAt: new Date() },
        })
        .catch(() => {})
    }

    // 2. Admin success alert
    if (!job.notifiedAdminAt) {
      const payload = {
        armJobId: job.id,
        armJobUuid: job.uuid,
        kind: 'ADMIN_SUCCESS' as const,
      }
      if (this.notificationQueue) {
        await this.notificationQueue.enqueueNotification(payload).catch((err) => {
          this.logger.warn(
            `Could not enqueue ADMIN_SUCCESS notification for job ${job.uuid} (reconciler will retry): ${err?.message}`,
          )
        })
      } else if (this.notificationProcessor) {
        await this.notificationProcessor.processNotification(payload).catch((err) => {
          this.logger.error(
            `Direct ADMIN_SUCCESS notification failed for job ${job.uuid}: ${err?.message}`,
          )
        })
      }
    }
  }

  private async finalizeFailure(
    job: {
      id: number
      uuid: string
      jobType?: string
      userId?: number | null
      vaultId?: number | null
      amountKobo?: bigint | null
      reference?: string
      transactionId: number | null
      notifiedAdminAt: Date | null
    },
    attemptCount: number,
    errorMessage: string,
  ) {
    const failedAt = new Date()

    await this.prisma.$transaction(async (tx) => {
      await tx.upward_arm_job.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          failedAt,
          lockedAt: null,
          lastError: errorMessage,
        },
      })

      if (job.jobType === 'ONBOARD' && job.userId) {
        await tx.upward_kyc_verification
          .updateMany({
            where: { userId: job.userId, armSyncStatus: { in: ['PENDING', 'SUBMITTED'] } },
            data: {
              armSyncStatus: 'FAILED',
              armFailureReason: errorMessage,
            },
          })
          .catch(() => {})
      }

      if (job.transactionId) {
        const existingTx = await tx.upward_rent_vault_transaction.findUnique({
          where: { id: job.transactionId },
          select: { metadata: true },
        })
        const prevMeta = (existingTx?.metadata as Record<string, unknown>) || {}
        await tx.upward_rent_vault_transaction.update({
          where: { id: job.transactionId },
          data: {
            metadata: {
              ...prevMeta,
              ...(job.jobType === 'SUBSCRIBE'
                ? {
                    fundingType: 'ARM_SUBSCRIPTION_FALLBACK',
                    holdingLocation: 'USER_DVA_WALLET',
                    routingTarget: 'RETRY_ARM_SUBSCRIPTION',
                    routingStatus: 'FAILED_PENDING_RETRY',
                  }
                : {}),
              armSyncStatus: 'FAILED',
              armLastError: errorMessage,
              armFailedAt: failedAt.toISOString(),
            } as any,
          },
        })
      }

      // When funding ARM fails terminally on a SUBSCRIBE job, record an explicit holding entry
      // on the user's DVA wallet so operations and reconciliation know the exact funds remain
      // parked safely on the user's DVA pending ARM retry/redistribution.
      if (
        job.jobType === 'SUBSCRIBE' &&
        job.userId &&
        job.amountKobo &&
        job.amountKobo > 0n &&
        job.reference &&
        tx.upward_wallet &&
        tx.upward_wallet_transaction
      ) {
        const holdRef = `ARM_HOLD_${job.reference}`
        const existingHold = await tx.upward_wallet_transaction.findUnique({
          where: { reference: holdRef },
        })
        if (!existingHold) {
          const amountNaira = Number(job.amountKobo) / 100
          const userWallet = await tx.upward_wallet.upsert({
            where: { userId: job.userId },
            create: { userId: job.userId, balance: 0, isActive: true },
            update: { isActive: true },
          })
          await tx.upward_wallet.update({
            where: { id: userWallet.id },
            data: { balance: { increment: amountNaira } },
          })
          await tx.upward_wallet_transaction.create({
            data: {
              walletId: userWallet.id,
              userId: job.userId,
              type: 'ARM_SUBSCRIPTION_FALLBACK',
              status: 'SUCCESS',
              amount: amountNaira,
              reference: holdRef,
              narration: `Rent savings deposit held safely in your Upward DVA pending investment sync`,
              metadata: {
                fundingType: 'ARM_SUBSCRIPTION_FALLBACK',
                holdingLocation: 'USER_DVA_WALLET',
                routingTarget: 'RETRY_ARM_SUBSCRIPTION',
                routingStatus: 'FAILED_PENDING_RETRY',
                sourceVaultId: job.vaultId || null,
                sourceReference: job.reference,
                armJobId: job.id,
                armJobUuid: job.uuid,
                armLastError: errorMessage,
              } as any,
            },
          })
        }
      }
    })

    // Notify ADMIN ONLY onto independent `arm-notifications` queue — NEVER notify the user!
    if (!job.notifiedAdminAt) {
      const payload = {
        armJobId: job.id,
        armJobUuid: job.uuid,
        kind: 'ADMIN_FAILURE' as const,
        errorMessage,
        attemptCount,
      }
      if (this.notificationQueue) {
        await this.notificationQueue.enqueueNotification(payload).catch((err) => {
          this.logger.warn(
            `Could not enqueue ADMIN_FAILURE alert for job ${job.uuid} (reconciler will retry): ${err?.message}`,
          )
        })
      } else if (this.notificationProcessor) {
        await this.notificationProcessor.processNotification(payload).catch((err) => {
          this.logger.error(
            `Direct ADMIN_FAILURE alert failed for job ${job.uuid}: ${err?.message}`,
          )
        })
      }
    }
  }
}
