import { Injectable, Logger, Inject, Optional } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../shared/infrastructure/prisma/prisma.service'
import {
  IRentVaultRepository,
  RENT_VAULT_REPOSITORY,
} from '../domains/rent-savings/rent-vault.repository'
import {
  IRentAdvanceRepository,
  RENT_ADVANCE_REPOSITORY,
} from '../domains/rent-savings/rent-advance.repository'
import { ARM_JOB_QUEUE, IArmJobQueue } from '../domains/rent-savings/arm-job.interface'
import { RentSavingsCalculatorEngine } from '../domains/rent-savings/rent-savings-calculator.engine'
import { AssetManagementProviderRegistry } from '../infrastructure/providers/asset-management/asset-management-provider.registry'
import { PlatformRatesService } from '../shared/infrastructure/common/platform-rates.service'
import { NotificationService } from '../shared/infrastructure/common/notification.service'

@Injectable()
export class RentSavingsScheduler {
  private readonly logger = new Logger(RentSavingsScheduler.name)

  constructor(
    private readonly prisma: PrismaService,
    @Inject(RENT_VAULT_REPOSITORY)
    private readonly rentVaultRepo: IRentVaultRepository,
    @Inject(RENT_ADVANCE_REPOSITORY)
    private readonly rentAdvanceRepo: IRentAdvanceRepository,
    private readonly providerRegistry: AssetManagementProviderRegistry,
    private readonly platformRates: PlatformRatesService,
    @Optional()
    @Inject(ARM_JOB_QUEUE)
    private readonly armJobQueue?: IArmJobQueue,
    @Optional()
    private readonly notificationService?: NotificationService,
  ) {}

  /**
   * Cron 1: Daily NAV Accrual Routine (06:00 AM WAT / 05:00 UTC)
   * Fetches latest NAV yield, calculates daily compound interest, and credits active vaults.
   */
  @Cron('0 5 * * *')
  async executeDailyNavAccrual() {
    this.logger.log('Starting Daily NAV Accrual routine for rent savings vaults...')
    const now = new Date()

    try {
      const activeVaults = await this.prisma.upward_rent_vault.findMany({
        where: {
          lockStatus: { in: ['LOCKED', 'SETTLEMENT_READY'] },
        },
      })

      this.logger.log(`Found ${activeVaults.length} active vaults for daily yield calculation.`)

      const armProvider = this.providerRegistry.getProvider('ARM')
      const platformRates = await this.platformRates.getRates()

      let grossArmAnnualRatePct = Math.max(
        platformRates.savingsAnnualRatePct,
        RentSavingsCalculatorEngine.DEFAULT_ARM_GROSS_ANNUAL_RATE_PCT,
      )
      if (typeof (this.providerRegistry as any)?.resolveArmGrossAnnualRatePct === 'function') {
        grossArmAnnualRatePct = await this.providerRegistry.resolveArmGrossAnnualRatePct(
          platformRates.savingsAnnualRatePct,
        )
      } else {
        try {
          const metrics = await armProvider.getYieldMetrics('ARMMMF')
          if (metrics?.isLive !== false) {
            if (metrics?.annualNetYieldRate > 0) {
              grossArmAnnualRatePct = Number((metrics.annualNetYieldRate * 100).toFixed(4))
            } else if (metrics?.dailyYieldRate > 0) {
              grossArmAnnualRatePct = Number((metrics.dailyYieldRate * 365 * 100).toFixed(4))
            }
          }
        } catch (rateErr: any) {
          this.logger.warn(
            `Could not fetch live ARM yield rate, using platform rate: ${rateErr?.message}`,
          )
        }
      }
      const grossArmDailyRate = RentSavingsCalculatorEngine.getEffectiveDailyRate(
        grossArmAnnualRatePct / 100,
      )
      const dateStamp = now.toISOString().split('T')[0]
      const omnibusMembershipId =
        process.env.ARM_OMNIBUS_MEMBERSHIP_ID || '3005679'

      const eligibleVaultEntries: Array<{
        vault: any
        totalBalance: bigint
        eligibleCompoundingBalance: bigint
        uninvestedArmKobo: bigint
        deterministicRef: string
        holdingMembershipId: string
      }> = []

      for (const vault of activeVaults) {
        const totalBalance = vault.currentPrincipalKobo + vault.accruedYieldKobo
        if (totalBalance <= 0n) continue

        // Hard Idempotency Guard: deterministic per-vault, per-day reference guarantees
        // duplicate cron runs or multi-replica schedules can NEVER double-credit interest.
        const deterministicRef = `YLD_${vault.id}_${dateStamp}`
        if (typeof this.rentVaultRepo.findTransactionByReference === 'function') {
          const alreadyAccruedToday =
            await this.rentVaultRepo.findTransactionByReference(deterministicRef)
          if (alreadyAccruedToday) {
            this.logger.log(
              `Skipping duplicate daily accrual for vault ${vault.uuid} (${deterministicRef})`,
            )
            continue
          }
        }

        // ARM-Backed Principal Guard: never accrue synthetic interest on deposits whose ARM
        // SUBSCRIBE job is still QUEUED/PROCESSING or terminally FAILED (funds parked on DVA).
        let uninvestedArmKobo = 0n
        if (vault.investmentProvider === 'ARM' && this.prisma?.upward_arm_job?.findMany) {
          const pendingArmJobs = await this.prisma.upward_arm_job
            .findMany({
              where: {
                vaultId: vault.id,
                jobType: 'SUBSCRIBE',
                status: { in: ['QUEUED', 'PROCESSING', 'FAILED'] },
              },
              select: { amountKobo: true },
            })
            .catch(() => [])
          for (const j of pendingArmJobs) {
            if (j?.amountKobo && j.amountKobo > 0n) {
              uninvestedArmKobo += j.amountKobo
            }
          }
        }

        const deployedPrincipalKobo =
          vault.currentPrincipalKobo > uninvestedArmKobo
            ? vault.currentPrincipalKobo - uninvestedArmKobo
            : 0n
        const eligibleCompoundingBalance = deployedPrincipalKobo + vault.accruedYieldKobo
        if (eligibleCompoundingBalance <= 0n) {
          this.logger.log(
            `Vault ${vault.uuid} has ₦0 ARM-deployed balance (uninvested=${Number(uninvestedArmKobo) / 100}); skipping accrual until ARM confirms.`,
          )
          continue
        }

        // Check if tenant has an overdue advance; if so, daily yield is frozen per spec
        const overdueAdvance = await this.prisma.upward_rent_advance.findFirst({
          where: {
            vaultId: vault.id,
            status: { in: ['ACTIVE', 'DEFAULTED'] },
            repaymentDueDate: { lt: now },
          },
        })

        if (overdueAdvance) {
          this.logger.warn(`Vault ${vault.uuid} has an overdue loan. Daily yield frozen.`)
          // Apply 0.1%/day late penalty to overdue advance
          const daysOverdue = Math.max(
            1,
            Math.floor(
              (now.getTime() - overdueAdvance.repaymentDueDate.getTime()) / (1000 * 60 * 60 * 24),
            ),
          )
          const latePenalty = RentSavingsCalculatorEngine.calculateAdvanceLatePenalty(
            overdueAdvance.totalRepayableKobo - overdueAdvance.amountRepaidKobo,
            daysOverdue,
          )
          await this.prisma.upward_rent_advance.update({
            where: { id: overdueAdvance.id },
            data: {
              status: 'DEFAULTED',
              latePenaltiesKobo: latePenalty,
            },
          })
          continue
        }

        const rawMembership =
          (vault as any).armHoldingMembershipId || vault.providerMembershipId || ''
        const holdingMembershipId = /^\d+$/.test(String(rawMembership).trim())
          ? String(rawMembership).trim()
          : omnibusMembershipId

        eligibleVaultEntries.push({
          vault,
          totalBalance,
          eligibleCompoundingBalance,
          uninvestedArmKobo,
          deterministicRef,
          holdingMembershipId,
        })
      }

      // Pass 2: Pull real ARM portfolio gains per settled membershipId (supporting both
      // individual B2B2C sub-accounts and pooled omnibus holdings via pro-rata allocation).
      const portfolioAllocations = await this.resolveArmPortfolioAllocations(
        eligibleVaultEntries,
        armProvider,
        now,
      )

      for (const entry of eligibleVaultEntries) {
        const {
          vault,
          totalBalance,
          eligibleCompoundingBalance,
          uninvestedArmKobo,
          deterministicRef,
          holdingMembershipId,
        } = entry

        // Rate-Truth Cap: configured tier rate NEVER exceeds ARM's live fund rate
        const isRentProtec = vault.productOption === 'RENT_PROTEC'
        const isFlexible = (vault as any).lockMode === 'FLEXIBLE' && !isRentProtec
        const configuredCustomerRatePct =
          vault.appliedAnnualRatePct && vault.appliedAnnualRatePct > 0
            ? vault.appliedAnnualRatePct
            : isRentProtec
              ? platformRates.rentProtecRatePct
              : isFlexible
                ? platformRates.flexibleSavingsAnnualRatePct
                : platformRates.savingsAnnualRatePct
        const customerAnnualRatePct = Math.min(configuredCustomerRatePct, grossArmAnnualRatePct)

        const portfolioAlloc = portfolioAllocations.get(vault.id)
        let dailyYieldKobo: bigint
        let grossArmYieldKobo: bigint
        let yieldSource: 'ARM_PORTFOLIO_DELTA' | 'LIVE_RATE_CAPPED'

        if (portfolioAlloc?.usePortfolioDelta) {
          yieldSource = 'ARM_PORTFOLIO_DELTA'
          grossArmYieldKobo = portfolioAlloc.armGainKobo
          const tierShareRatio =
            grossArmAnnualRatePct > 0
              ? Math.min(1, Math.max(0, customerAnnualRatePct / grossArmAnnualRatePct))
              : 1
          dailyYieldKobo = BigInt(Math.round(Number(grossArmYieldKobo) * tierShareRatio))
        } else {
          yieldSource = 'LIVE_RATE_CAPPED'
          const customerDailyRate = RentSavingsCalculatorEngine.getEffectiveDailyRate(
            customerAnnualRatePct / 100,
          )
          dailyYieldKobo = BigInt(
            Math.round(Number(eligibleCompoundingBalance) * customerDailyRate),
          )
          grossArmYieldKobo = BigInt(
            Math.round(Number(eligibleCompoundingBalance) * grossArmDailyRate),
          )
        }

        if (dailyYieldKobo <= 0n) continue

        const yieldSpreadKobo = grossArmYieldKobo - dailyYieldKobo
        if (yieldSpreadKobo < 0n) {
          this.logger.warn(
            `NEGATIVE SPREAD ALERT on vault ${vault.uuid}: ARM gross ${grossArmAnnualRatePct.toFixed(2)}% < customer ${customerAnnualRatePct.toFixed(2)}% (daily subsidy=${Number(-yieldSpreadKobo) / 100} NGN)`,
          )
        }

        const newBalance = totalBalance + dailyYieldKobo

        // 1. Customer Liability Ledger: Record daily yield accrual transaction (idempotent on deterministicRef)
        try {
          await this.rentVaultRepo.createTransaction({
            vaultId: vault.id,
            userId: vault.userId,
            type: 'YIELD_ACCRUAL',
            amountKobo: dailyYieldKobo,
            principalDeltaKobo: 0n,
            yieldDeltaKobo: dailyYieldKobo,
            balanceAfterKobo: newBalance,
            reference: deterministicRef,
            channel: 'SYSTEM_YIELD',
            narration: `Daily compound yield (${customerAnnualRatePct.toFixed(1)}% p.a.) credited to vault`,
            metadata: {
              eligibleCompoundingBalanceKobo: eligibleCompoundingBalance.toString(),
              uninvestedArmKobo: uninvestedArmKobo.toString(),
              configuredCustomerRatePct,
              grossArmAnnualRatePct,
              customerAnnualRatePct,
              yieldSpreadKobo: yieldSpreadKobo.toString(),
              yieldSource,
              armHoldingMembershipId: holdingMembershipId,
            },
          })
        } catch (createErr: any) {
          if (createErr?.code === 'P2002') {
            this.logger.log(
              `Concurrent duplicate accrual atomically blocked by DB unique key (${deterministicRef})`,
            )
            continue
          }
          throw createErr
        }

        // Increment accrued yield and update lastYieldSyncAt
        await this.rentVaultRepo.incrementBalances(vault.id, 0n, dailyYieldKobo)
        await this.rentVaultRepo.update(vault.id, {
          lastYieldSyncAt: now,
        })

        // Notify user once if daily compounding pushes their balance across the rent target early
        if (
          vault.targetAmountKobo > 0n &&
          totalBalance < vault.targetAmountKobo &&
          newBalance >= vault.targetAmountKobo &&
          vault.unlockDate &&
          now < vault.unlockDate
        ) {
          const targetNaira = Math.round(Number(vault.targetAmountKobo) / 100)
          const earlyPayload = {
            title: 'Rent Goal Reached Early!',
            message: `Your daily interest pushed your savings past your ₦${targetNaira.toLocaleString()} rent goal early. Your money keeps earning daily interest until rent day.`,
            type: 'SAVINGS_TARGET_REACHED',
            url: '/dashboard/savings',
          }
          if (this.notificationService) {
            await this.notificationService.notifyUser(vault.userId, earlyPayload).catch(() => {})
          } else if (this.prisma?.upward_notification) {
            await this.prisma.upward_notification
              .create({ data: { userId: vault.userId, ...earlyPayload } })
              .catch(() => {})
          }
        }

        // 2. Internal Treasury & Premium Recovery Ledger (separate from customer balance)
        if (this.prisma.upward_vault_treasury_summary && this.prisma.upward_savings_internal_ledger) {
          try {
            const existingSummary = await this.prisma.upward_vault_treasury_summary.findUnique({
              where: { vaultId: vault.id },
            })
            const remainingDaysToDue = vault.contractualDueDate
              ? RentSavingsCalculatorEngine.calculateDaysRemaining(vault.contractualDueDate, now)
              : 300
            const liveSpreadDecimal = (grossArmAnnualRatePct - customerAnnualRatePct) / 100
            const liveTargetCostDecimal =
              platformRates.insurancePremiumPct / 100 +
              RentSavingsCalculatorEngine.RENT_PROTEC_BUFFER_DECIMAL
            const rpEligibility = RentSavingsCalculatorEngine.assessRentProtecEligibility({
              rawDaysToDueDate: remainingDaysToDue,
              spreadRateDecimal: liveSpreadDecimal,
              targetCostDecimal: liveTargetCostDecimal,
              minMonths: platformRates.rentProtecMinMonths ?? 6,
            })
            const activationThresholdKobo =
              RentSavingsCalculatorEngine.getRentProtecActivationThresholdKobo(
                vault.targetAmountKobo,
                rpEligibility.activeCompoundingDays,
                liveSpreadDecimal,
                liveTargetCostDecimal,
              )
            const alreadyActivated = Boolean(
              existingSummary && existingSummary.upfrontPremiumObligationKobo > 0n,
            )
            const isCoverageActivated =
              isRentProtec &&
              (alreadyActivated ||
                (rpEligibility.eligible && vault.currentPrincipalKobo >= activationThresholdKobo))

            const defaultPremiumObligationKobo = isCoverageActivated
              ? BigInt(
                  Math.round(
                    Number(vault.targetAmountKobo) * (platformRates.insurancePremiumPct / 100),
                  ),
                )
              : 0n

            const currentUnrecovered = existingSummary
              ? existingSummary.upfrontPremiumObligationKobo > 0n
                ? existingSummary.unrecoveredPremiumKobo
                : defaultPremiumObligationKobo
              : defaultPremiumObligationKobo
            const positiveSpreadKobo = yieldSpreadKobo > 0n ? yieldSpreadKobo : 0n
            const premiumRecoveryAppliedKobo =
              currentUnrecovered > 0n && positiveSpreadKobo > 0n
                ? positiveSpreadKobo < currentUnrecovered
                  ? positiveSpreadKobo
                  : currentUnrecovered
                : 0n
            const netMarginDeltaKobo = yieldSpreadKobo - premiumRecoveryAppliedKobo
            const nextUnrecovered = currentUnrecovered - premiumRecoveryAppliedKobo

            if (existingSummary) {
              const needsActivationBackfill =
                existingSummary.upfrontPremiumObligationKobo === 0n &&
                defaultPremiumObligationKobo > 0n
              await this.prisma.upward_vault_treasury_summary.update({
                where: { vaultId: vault.id },
                data: {
                  ...(needsActivationBackfill
                    ? { upfrontPremiumObligationKobo: defaultPremiumObligationKobo }
                    : {}),
                  grossArmYieldAccruedKobo: { increment: grossArmYieldKobo },
                  customerYieldAccruedKobo: { increment: dailyYieldKobo },
                  platformSpreadAccruedKobo: { increment: yieldSpreadKobo },
                  premiumRecoveredKobo: { increment: premiumRecoveryAppliedKobo },
                  unrecoveredPremiumKobo: nextUnrecovered,
                  netPlatformMarginKobo: { increment: netMarginDeltaKobo },
                  lastAccrualDate: now,
                },
              })
            } else {
              await this.prisma.upward_vault_treasury_summary.create({
                data: {
                  vaultId: vault.id,
                  productOption: vault.productOption || 'SAVE_AND_EARN',
                  grossArmYieldAccruedKobo: grossArmYieldKobo,
                  customerYieldAccruedKobo: dailyYieldKobo,
                  platformSpreadAccruedKobo: yieldSpreadKobo,
                  upfrontPremiumObligationKobo: defaultPremiumObligationKobo,
                  premiumRecoveredKobo: premiumRecoveryAppliedKobo,
                  unrecoveredPremiumKobo: nextUnrecovered,
                  netPlatformMarginKobo: netMarginDeltaKobo,
                  lastAccrualDate: now,
                },
              })
            }

            await this.prisma.upward_savings_internal_ledger.create({
              data: {
                vaultId: vault.id,
                entryDate: now,
                entryType: 'DAILY_ACCRUAL',
                productOption: vault.productOption || 'SAVE_AND_EARN',
                principalBaseKobo: eligibleCompoundingBalance,
                grossArmRatePct: grossArmAnnualRatePct,
                customerRatePct: customerAnnualRatePct,
                grossArmYieldKobo,
                customerNetYieldKobo: dailyYieldKobo,
                yieldSpreadKobo,
                premiumObligationDeltaKobo: 0n,
                premiumRecoveryAppliedKobo,
                netMarginDeltaKobo,
                reference: `TREAS_${deterministicRef}`,
                metadata: {
                  yieldSource,
                  armHoldingMembershipId: holdingMembershipId,
                  configuredCustomerRatePct,
                },
                notes:
                  yieldSource === 'ARM_PORTFOLIO_DELTA'
                    ? `ARM Portfolio real-gain sync: ARM ${grossArmAnnualRatePct.toFixed(2)}% vs Customer ${customerAnnualRatePct.toFixed(1)}%`
                    : isRentProtec
                      ? `Daily accrual: ARM ${grossArmAnnualRatePct.toFixed(2)}% vs Customer ${customerAnnualRatePct.toFixed(1)}% (spread allocated to 2% premium recovery)`
                      : `Daily accrual: ARM ${grossArmAnnualRatePct.toFixed(2)}% vs Customer ${customerAnnualRatePct.toFixed(1)}%`,
              },
            })
          } catch (treasuryErr: any) {
            this.logger.warn(
              `Internal treasury ledger sync failed for vault ${vault.uuid}: ${treasuryErr?.message}`,
            )
          }
        }
      }

      this.logger.log('Daily NAV Accrual routine completed successfully.')
    } catch (err) {
      this.logger.error('Failed to execute Daily NAV Accrual routine', err)
    }
  }

  /**
   * Queries ARM `GET /Product/MutualFunds/Portfolio?membershipId=...` once per distinct holding
   * membership (individual or pooled omnibus) and computes true daily portfolio gain deltas minus
   * net settled SUBSCRIBE/REDEEM cash flows since the previous checkpoint.
   */
  /**
   * Apportions vault weights across actual active ARM holdings (`upward_arm_vault_holding`),
   * falling back to the vault's primary `holdingMembershipId` when no split rows exist.
   */
  private async groupVaultWeightsByHolding<T extends { vault: any; holdingMembershipId: string }>(
    entries: T[],
    getWeight: (entry: T) => bigint,
  ): Promise<Map<string, Array<{ vault: any; weightKobo: bigint; holdingMembershipId: string }>>> {
    const holdingsRepo = (this.prisma as any)?.upward_arm_vault_holding
    const holdingRowsByVault = new Map<
      number,
      Array<{ membershipId: string; netPrincipalKobo: bigint }>
    >()
    if (holdingsRepo?.findMany && entries.length > 0) {
      const vaultIds = entries.map((e) => e.vault.id)
      const rows: any[] = await holdingsRepo
        .findMany({
          where: { vaultId: { in: vaultIds } },
          select: { vaultId: true, membershipId: true, principalKobo: true, redeemedKobo: true },
        })
        .catch(() => [])
      for (const r of rows) {
        const net = BigInt(r.principalKobo ?? 0n) - BigInt(r.redeemedKobo ?? 0n)
        if (net <= 0n || !r.membershipId) continue
        const arr = holdingRowsByVault.get(r.vaultId) || []
        arr.push({ membershipId: String(r.membershipId), netPrincipalKobo: net })
        holdingRowsByVault.set(r.vaultId, arr)
      }
    }

    const byMembership = new Map<
      string,
      Array<{ vault: any; weightKobo: bigint; holdingMembershipId: string }>
    >()
    for (const item of entries) {
      const weight = getWeight(item)
      if (weight <= 0n) continue
      const splits = holdingRowsByVault.get(item.vault.id)
      if (splits && splits.length > 0) {
        const totalSplitPrincipal = splits.reduce((acc, s) => acc + s.netPrincipalKobo, 0n)
        let assignedWeight = 0n
        for (let i = 0; i < splits.length; i++) {
          const sp = splits[i]!
          const sliceWeight =
            i === splits.length - 1
              ? weight - assignedWeight
              : totalSplitPrincipal > 0n
                ? BigInt(
                    Math.round(
                      (Number(weight) * Number(sp.netPrincipalKobo)) /
                        Number(totalSplitPrincipal),
                    ),
                  )
                : 0n
          assignedWeight += sliceWeight
          const group = byMembership.get(sp.membershipId) || []
          group.push({
            vault: item.vault,
            weightKobo: sliceWeight,
            holdingMembershipId: sp.membershipId,
          })
          byMembership.set(sp.membershipId, group)
        }
      } else {
        const group = byMembership.get(item.holdingMembershipId) || []
        group.push({
          vault: item.vault,
          weightKobo: weight,
          holdingMembershipId: item.holdingMembershipId,
        })
        byMembership.set(item.holdingMembershipId, group)
      }
    }

    return byMembership
  }

  private async resolveArmPortfolioAllocations(
    entries: Array<{
      vault: any
      eligibleCompoundingBalance: bigint
      holdingMembershipId: string
    }>,
    armProvider: any,
    now: Date,
  ): Promise<Map<number, { usePortfolioDelta: boolean; armGainKobo: bigint }>> {
    const allocations = new Map<number, { usePortfolioDelta: boolean; armGainKobo: bigint }>()
    const checkpointRepo = (this.prisma as any)?.upward_arm_portfolio_checkpoint
    if (
      entries.length === 0 ||
      !checkpointRepo ||
      typeof armProvider?.getPortfolio !== 'function'
    ) {
      return allocations
    }

    const strictPortfolioSync = process.env.ARM_PORTFOLIO_STRICT_SYNC === 'true'
    const byMembership = await this.groupVaultWeightsByHolding(
      entries,
      (e) => e.eligibleCompoundingBalance,
    )

    for (const [membershipId, group] of byMembership.entries()) {
      try {
        const portfolio = await armProvider.getPortfolio(membershipId)
        // Note: strictly ignore pendingInflow / purchaseUnits when determining settled portfolio value
        const settledUnits = Number(portfolio?.units || 0)
        const marketValueKobo = BigInt(portfolio?.marketValueKobo ?? 0n)
        const accruedInterestKobo = BigInt(portfolio?.accruedInterestKobo ?? 0n)
        const currentBalanceKobo = BigInt(portfolio?.currentBalanceKobo ?? 0n)
        const currentTotalValueKobo =
          marketValueKobo > 0n || accruedInterestKobo > 0n
            ? marketValueKobo + accruedInterestKobo
            : currentBalanceKobo
        const hasSettledPortfolio =
          settledUnits > 0 ||
          marketValueKobo > 0n ||
          accruedInterestKobo > 0n ||
          currentBalanceKobo > 0n

        const existingCheckpoint = await checkpointRepo.findUnique({
          where: { membershipId },
        })

        let realPoolGainKobo = 0n
        let usePortfolioDelta = strictPortfolioSync

        if (!existingCheckpoint) {
          const allVaultsZeroAccrued = group.every(
            (g) => BigInt(g.vault.accruedYieldKobo ?? 0n) === 0n,
          )
          const baselineTotalKobo =
            allVaultsZeroAccrued && accruedInterestKobo > 0n && currentTotalValueKobo >= accruedInterestKobo
              ? currentTotalValueKobo - accruedInterestKobo
              : currentTotalValueKobo

          await checkpointRepo.create({
            data: {
              membershipId,
              accountNumber: portfolio?.accountNumber || null,
              lastUnits: Number(portfolio?.units || 0),
              lastUnitPrice: Number(portfolio?.unitPrice || 1.0),
              lastMarketValueKobo: marketValueKobo,
              lastCurrentBalanceKobo: currentBalanceKobo,
              lastAccruedInterestKobo: accruedInterestKobo,
              lastTotalValueKobo: currentTotalValueKobo,
              lastSyncedAt: now,
            },
          })

          if (allVaultsZeroAccrued && accruedInterestKobo > 0n) {
            realPoolGainKobo = currentTotalValueKobo - baselineTotalKobo
            usePortfolioDelta = true
          } else if (hasSettledPortfolio && strictPortfolioSync) {
            realPoolGainKobo = 0n
            usePortfolioDelta = true
          }
        } else if (hasSettledPortfolio || strictPortfolioSync) {
          let netSettledFlowsKobo = 0n
          if (existingCheckpoint.lastSyncedAt && this.prisma?.upward_arm_job?.findMany) {
            const vaultIds = group.map((g) => g.vault.id)
            const settledJobs = await this.prisma.upward_arm_job
              .findMany({
                where: {
                  vaultId: { in: vaultIds },
                  status: 'COMPLETED',
                  jobType: { in: ['SUBSCRIBE', 'REDEEM'] },
                  completedAt: { gt: existingCheckpoint.lastSyncedAt, lte: now },
                },
                select: { jobType: true, amountKobo: true },
              })
              .catch(() => [])
            for (const j of settledJobs) {
              const amt = BigInt(j?.amountKobo ?? 0n)
              if (amt <= 0n) continue
              netSettledFlowsKobo += j.jobType === 'REDEEM' ? -amt : amt
            }
          }

          const baselinePlusFlows = BigInt(existingCheckpoint.lastTotalValueKobo) + netSettledFlowsKobo
          realPoolGainKobo =
            currentTotalValueKobo > baselinePlusFlows
              ? currentTotalValueKobo - baselinePlusFlows
              : 0n
          usePortfolioDelta = true

          await checkpointRepo.update({
            where: { membershipId },
            data: {
              accountNumber: portfolio?.accountNumber || existingCheckpoint.accountNumber,
              lastUnits: Number(portfolio?.units || 0),
              lastUnitPrice: Number(portfolio?.unitPrice || 1.0),
              lastMarketValueKobo: marketValueKobo,
              lastCurrentBalanceKobo: currentBalanceKobo,
              lastAccruedInterestKobo: accruedInterestKobo,
              lastTotalValueKobo: currentTotalValueKobo,
              lastSyncedAt: now,
            },
          })
        }

        if (!usePortfolioDelta) {
          continue
        }

        const totalPoolWeight = group.reduce((acc, g) => acc + g.weightKobo, 0n)
        let distributedKobo = 0n
        for (let i = 0; i < group.length; i++) {
          const item = group[i]!
          let shareKobo = 0n
          if (realPoolGainKobo > 0n && totalPoolWeight > 0n) {
            shareKobo =
              i === group.length - 1
                ? realPoolGainKobo - distributedKobo
                : BigInt(
                    Math.round(
                      (Number(realPoolGainKobo) * Number(item.weightKobo)) /
                        Number(totalPoolWeight),
                    ),
                  )
            if (shareKobo < 0n) shareKobo = 0n
            distributedKobo += shareKobo
          }
          const existingAlloc = allocations.get(item.vault.id)
          allocations.set(item.vault.id, {
            usePortfolioDelta: true,
            armGainKobo: (existingAlloc?.armGainKobo ?? 0n) + shareKobo,
          })
        }
      } catch (portfolioErr: any) {
        this.logger.warn(
          `ARM portfolio lookup failed for membership=${membershipId}: ${portfolioErr?.message}`,
        )
      }
    }

    return allocations
  }

  /**
   * Cron 2: Durable ARM Outbox Safety-Net Reconciler (Every 2 minutes)
   * Re-enqueues any `upward_arm_job` stuck in QUEUED (e.g. brief Redis blip during commit)
   * and recovers stale PROCESSING locks (>10m). Never double-subscribes already processed deposits.
   */
  @Cron('*/2 * * * *')
  async reconcileArmBackgroundJobs() {
    if (!this.armJobQueue) return
    try {
      await this.armJobQueue.reconcilePendingJobs()
    } catch (err) {
      this.logger.error('Failed to reconcile pending ARM background jobs', err)
    }
  }

  /**
   * Retained for backward compatibility with external schedulers.
   * Delegates strictly to the idempotent outbox reconciler so deposits are NEVER double-invested.
   */
  @Cron('30 14 * * *')
  async executeOmnibusSweep() {
    this.logger.log('Running daily ARM outbox reconciliation check...')
    await this.reconcileArmBackgroundJobs()
  }

  /**
   * Cron 3: Weekend Float Rebalance Routine (Thursdays 11:00 AM WAT / 10:00 UTC)
   * Pre-redeems liquidity ONLY for vaults with pending payout/settlement requests (or when
   * ARM_WEEKEND_AUTO_REBALANCE=true), leaving unwithdrawn T-30 vaults invested in ARM so they keep
   * earning daily compound interest until the tenant explicitly withdraws or pays rent.
   */
  @Cron('0 10 * * 4')
  async executeWeekendFloatRebalance() {
    this.logger.log('Starting Weekend Float Rebalance routine...')
    const fourDaysAhead = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)

    try {
      const includeIdleMaturingVaults = process.env.ARM_WEEKEND_AUTO_REBALANCE === 'true'
      const maturingVaults = await this.prisma.upward_rent_vault.findMany({
        where: {
          lockStatus: { in: ['LOCKED', 'SETTLEMENT_READY'] },
          contractualDueDate: { lte: fourDaysAhead },
          armWithdrawalId: null,
          ...(includeIdleMaturingVaults
            ? {}
            : {
                OR: [
                  {
                    settlements: {
                      some: { settlementStatus: 'DISBURSED_PENDING_PM_APPROVAL' },
                    },
                  },
                  {
                    armJobs: {
                      some: { jobType: 'REDEEM', status: { in: ['QUEUED', 'FAILED'] } },
                    },
                  },
                ],
              }),
        },
      })

      if (maturingVaults.length === 0) {
        this.logger.log('No vaults maturing over the upcoming weekend window.')
        return
      }

      const totalRequiredKobo = maturingVaults.reduce(
        (sum, v) => sum + (v.currentPrincipalKobo + v.accruedYieldKobo),
        0n,
      )

      const omnibusMembershipId =
        process.env.ARM_OMNIBUS_MEMBERSHIP_ID || '3005679'
      const weightedVaults = maturingVaults.map((v) => {
        const rawMem = (v as any).armHoldingMembershipId || v.providerMembershipId || ''
        const memId = /^\d+$/.test(String(rawMem).trim())
          ? String(rawMem).trim()
          : omnibusMembershipId
        return { vault: v, holdingMembershipId: memId }
      })
      const groupedHoldings = await this.groupVaultWeightsByHolding(
        weightedVaults,
        (item) => item.vault.currentPrincipalKobo + item.vault.accruedYieldKobo,
      )

      this.logger.log(
        `Pre-redeeming ₦${Number(totalRequiredKobo) / 100} for ${maturingVaults.length} maturing weekend vaults across ${groupedHoldings.size} ARM holding(s)...`,
      )

      const provider = this.providerRegistry.getProvider('ARM')
      const dateSlug = new Date().toISOString().slice(0, 10)
      for (const [memId, group] of groupedHoldings.entries()) {
        const groupAmountKobo = group.reduce((sum, g) => sum + g.weightKobo, 0n)
        if (groupAmountKobo <= 0n) continue
        const rebalanceRef = `FLOAT-REBAL-${dateSlug}-${memId}`
        await provider.redeem({
          membershipId: memId,
          productCode: 'ARMMMF',
          productAccountNumber: `${memId}-ARMMMF-01`,
          amountKobo: groupAmountKobo,
          reference: rebalanceRef,
        })
        this.logger.log(
          `Weekend Float Rebalance routine executed for membership ${memId} (₦${Number(groupAmountKobo) / 100}). Reference: ${rebalanceRef}`,
        )
      }
    } catch (err) {
      this.logger.error('Failed to execute Weekend Float Rebalance routine', err)
    }
  }
}
