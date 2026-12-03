import { RentSavingsCalculatorEngine } from '../domains/rent-savings/rent-savings-calculator.engine'
import { RentSavingsScheduler } from './rent-savings.scheduler'

describe('RentSavingsScheduler — Dual Ledger Daily NAV Accrual', () => {
  const buildScheduler = (
    vaults: any[],
    options?: {
      armAnnualYieldRate?: number
      uninvestedArmJobs?: Array<{ vaultId: number | null; amountKobo: bigint }>
    },
  ) => {
    const treasuryUpserts: any[] = []
    const ledgerCreates: any[] = []
    const customerTxs: any[] = []
    const customerTxByRef = new Map<string, any>()
    const balanceIncrements: any[] = []
    const armRate = options?.armAnnualYieldRate ?? 0.1655

    const prisma: any = {
      upward_rent_vault: {
        findMany: jest.fn().mockResolvedValue(vaults),
      },
      upward_arm_job: {
        findMany: jest.fn().mockImplementation(async (args?: any) => {
          const jobs = options?.uninvestedArmJobs ?? []
          const vaultIdFilter = args?.where?.vaultId
          return vaultIdFilter !== undefined
            ? jobs.filter((j) => j.vaultId === vaultIdFilter)
            : jobs
        }),
      },
      upward_rent_advance: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      upward_vault_treasury_summary: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async (args) => {
          treasuryUpserts.push(args.data)
          return args.data
        }),
        update: jest.fn().mockImplementation(async (args) => {
          treasuryUpserts.push(args.data)
          return args.data
        }),
      },
      upward_savings_internal_ledger: {
        create: jest.fn().mockImplementation(async (args) => {
          ledgerCreates.push(args.data)
          return args.data
        }),
      },
    }

    const rentVaultRepo: any = {
      findTransactionByReference: jest.fn().mockImplementation(async (ref: string) => {
        return customerTxByRef.get(ref) ?? null
      }),
      createTransaction: jest.fn().mockImplementation(async (tx) => {
        if (customerTxByRef.has(tx.reference)) {
          const err: any = new Error('Unique constraint failed')
          err.code = 'P2002'
          throw err
        }
        customerTxByRef.set(tx.reference, tx)
        customerTxs.push(tx)
        return tx
      }),
      incrementBalances: jest.fn().mockImplementation(async (id, p, y) => {
        balanceIncrements.push({ id, p, y })
      }),
      update: jest.fn().mockResolvedValue({}),
    }

    const rentAdvanceRepo: any = {}

    const providerRegistry: any = {
      getProvider: jest.fn().mockReturnValue({
        getYieldMetrics: jest.fn().mockResolvedValue({
          annualNetYieldRate: armRate,
          dailyYieldRate: RentSavingsCalculatorEngine.getEffectiveDailyRate(armRate),
        }),
      }),
    }

    const platformRates: any = {
      getRates: jest.fn().mockResolvedValue({
        savingsEnabled: true,
        savingsMode: 'LIVE',
        savingsAnnualRatePct: 16.0,
        rentProtecRatePct: 10.0,
        insurancePremiumPct: 2.0,
        savingsDailyRate: RentSavingsCalculatorEngine.getEffectiveDailyRate(0.16),
        rentProtecDailyRate: RentSavingsCalculatorEngine.getEffectiveDailyRate(0.1),
      }),
    }

    const scheduler = new RentSavingsScheduler(
      prisma,
      rentVaultRepo,
      rentAdvanceRepo,
      providerRegistry,
      platformRates,
    )

    return { scheduler, treasuryUpserts, ledgerCreates, customerTxs, balanceIncrements }
  }

  it('accrues RENT_PROTEC at 10% and SAVE_AND_EARN at 16% with separate internal treasury & 2% premium recovery', async () => {
    const vaults = [
      {
        id: 1,
        uuid: 'vault-rp-1',
        userId: 10,
        productOption: 'RENT_PROTEC',
        appliedAnnualRatePct: 10.0,
        targetAmountKobo: 200_000_000n, // NGN 2,000,000 -> 2% upfront premium = 4,000,000 kobo (NGN 40,000)
        currentPrincipalKobo: 100_000_000n, // NGN 1,000,000
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
      {
        id: 2,
        uuid: 'vault-se-2',
        userId: 20,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n, // NGN 1,000,000
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, treasuryUpserts, ledgerCreates, customerTxs } = buildScheduler(vaults)
    await scheduler.executeDailyNavAccrual()

    expect(customerTxs).toHaveLength(2)

    // 1. Customer Liability Ledger: Rent Protec earns 10% effective p.a. compounded daily, zero 2% deduction
    const rpTx = customerTxs.find((t) => t.vaultId === 1)
    const expectedRpDaily = BigInt(
      Math.round(100_000_000 * RentSavingsCalculatorEngine.getEffectiveDailyRate(0.1)),
    )
    expect(rpTx.type).toBe('YIELD_ACCRUAL')
    expect(rpTx.principalDeltaKobo).toBe(0n)
    expect(rpTx.yieldDeltaKobo).toBe(expectedRpDaily)
    expect(rpTx.narration).toContain('10.0% p.a.')

    // 2. Customer Liability Ledger: Save & Earn earns 16% effective p.a. compounded daily
    const seTx = customerTxs.find((t) => t.vaultId === 2)
    const expectedSeDaily = BigInt(
      Math.round(100_000_000 * RentSavingsCalculatorEngine.getEffectiveDailyRate(0.16)),
    )
    expect(seTx.yieldDeltaKobo).toBe(expectedSeDaily)
    expect(seTx.narration).toContain('16.0% p.a.')

    // 3. Internal Treasury Ledger: Rent Protec spread recovers upfront 2% premium first
    const rpTreasury = treasuryUpserts.find((t) => t.vaultId === 1)
    expect(rpTreasury.upfrontPremiumObligationKobo).toBe(4_000_000n)
    expect(rpTreasury.platformSpreadAccruedKobo).toBeGreaterThan(0n)
    expect(rpTreasury.premiumRecoveredKobo).toBe(rpTreasury.platformSpreadAccruedKobo)
    expect(rpTreasury.unrecoveredPremiumKobo).toBe(
      4_000_000n - rpTreasury.platformSpreadAccruedKobo,
    )
    expect(rpTreasury.netPlatformMarginKobo).toBe(0n)

    // 4. Internal Treasury Ledger: Save & Earn has 0 premium obligation, so spread goes straight to net margin
    const seTreasury = treasuryUpserts.find((t) => t.vaultId === 2)
    expect(seTreasury.upfrontPremiumObligationKobo).toBe(0n)
    expect(seTreasury.netPlatformMarginKobo).toBe(seTreasury.platformSpreadAccruedKobo)

    expect(ledgerCreates).toHaveLength(2)
  })

  it('does NOT book 2% upfront Rent Protec obligation while funded balance is below the 20% activation threshold', async () => {
    const vaults = [
      {
        id: 3,
        uuid: 'vault-rp-under-20',
        userId: 30,
        productOption: 'RENT_PROTEC',
        appliedAnnualRatePct: 10.0,
        targetAmountKobo: 200_000_000n, // NGN 2,000,000 -> 20% activation threshold = 40,000,000 kobo (NGN 400k)
        currentPrincipalKobo: 10_000_000n, // NGN 100,000 (5% < 20%)
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, treasuryUpserts } = buildScheduler(vaults)
    await scheduler.executeDailyNavAccrual()

    expect(treasuryUpserts).toHaveLength(1)
    expect(treasuryUpserts[0].upfrontPremiumObligationKobo).toBe(0n)
    expect(treasuryUpserts[0].unrecoveredPremiumKobo).toBe(0n)
  })

  it('blocks late-funding exploit: does NOT bind 2% obligation when remaining days are too short even if 20% is deposited late', async () => {
    const dueIn60Days = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
    const created300DaysAgo = new Date(Date.now() - 240 * 24 * 60 * 60 * 1000)
    const vaults = [
      {
        id: 31,
        uuid: 'vault-rp-late-deposit',
        userId: 31,
        productOption: 'RENT_PROTEC',
        appliedAnnualRatePct: 10.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 40_000_000n, // 20% deposited with only 60 days left to due date
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
        contractualDueDate: dueIn60Days,
        createdAt: created300DaysAgo,
      },
    ]

    const { scheduler, treasuryUpserts } = buildScheduler(vaults)
    await scheduler.executeDailyNavAccrual()

    expect(treasuryUpserts).toHaveLength(1)
    expect(treasuryUpserts[0].upfrontPremiumObligationKobo).toBe(0n)
    expect(treasuryUpserts[0].unrecoveredPremiumKobo).toBe(0n)
  })

  it('is strictly idempotent when triggered twice on the same UTC date (deterministic YLD_ reference)', async () => {
    const vaults = [
      {
        id: 4,
        uuid: 'vault-idemp-4',
        userId: 40,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n,
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, customerTxs, balanceIncrements, ledgerCreates } = buildScheduler(vaults)
    await scheduler.executeDailyNavAccrual()
    await scheduler.executeDailyNavAccrual()

    expect(customerTxs).toHaveLength(1)
    expect(customerTxs[0].reference).toMatch(/^YLD_4_\d{4}-\d{2}-\d{2}$/)
    expect(balanceIncrements).toHaveLength(1)
    expect(ledgerCreates).toHaveLength(1)
    expect(ledgerCreates[0].reference).toBe(`TREAS_${customerTxs[0].reference}`)
  })

  it('excludes principal still sitting in uninvested QUEUED/FAILED ARM SUBSCRIBE jobs from synthetic yield', async () => {
    const vaults = [
      {
        id: 5,
        uuid: 'vault-partial-arm',
        userId: 50,
        productOption: 'SAVE_AND_EARN',
        investmentProvider: 'ARM',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n, // NGN 1,000,000 total
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
      {
        id: 6,
        uuid: 'vault-zero-arm',
        userId: 60,
        productOption: 'SAVE_AND_EARN',
        investmentProvider: 'ARM',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 50_000_000n, // NGN 500,000 total, 100% failed ARM
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, customerTxs, ledgerCreates } = buildScheduler(vaults, {
      uninvestedArmJobs: [
        { vaultId: 5, amountKobo: 40_000_000n }, // NGN 400k stuck -> only NGN 600k compounds
        { vaultId: 6, amountKobo: 50_000_000n }, // NGN 500k stuck -> NGN 0 compounds
      ],
    })

    await scheduler.executeDailyNavAccrual()

    expect(customerTxs).toHaveLength(1)
    expect(customerTxs[0].vaultId).toBe(5)
    const expectedOn600k = BigInt(
      Math.round(60_000_000 * RentSavingsCalculatorEngine.getEffectiveDailyRate(0.16)),
    )
    expect(customerTxs[0].yieldDeltaKobo).toBe(expectedOn600k)
    expect(ledgerCreates[0].principalBaseKobo).toBe(60_000_000n)
  })

  it('caps customer payout rate at live ARM gross rate so Upward never credits imaginary yield when ARM drops below 16%', async () => {
    const vaults = [
      {
        id: 7,
        uuid: 'vault-rate-cap',
        userId: 70,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n,
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, treasuryUpserts, ledgerCreates, customerTxs } = buildScheduler(vaults, {
      armAnnualYieldRate: 0.14, // 14% ARM < 16% configured Full Lock
    })

    await scheduler.executeDailyNavAccrual()

    expect(treasuryUpserts).toHaveLength(1)
    expect(customerTxs).toHaveLength(1)
    const expectedAt14 = BigInt(
      Math.round(100_000_000 * RentSavingsCalculatorEngine.getEffectiveDailyRate(0.14)),
    )
    expect(customerTxs[0].yieldDeltaKobo).toBe(expectedAt14)
    expect(treasuryUpserts[0].platformSpreadAccruedKobo).toBe(0n)
    expect(treasuryUpserts[0].netPlatformMarginKobo).toBe(0n)
    expect(ledgerCreates[0].grossArmRatePct).toBeCloseTo(14.0, 2)
    expect(ledgerCreates[0].customerRatePct).toBeCloseTo(14.0, 2)
    expect(ledgerCreates[0].yieldSpreadKobo).toBe(0n)
  })

  it('credits true ARM /Portfolio deltas (splitting tier spread and prorating omnibus pool minus newly settled inflows)', async () => {
    const yesterday = new Date(Date.now() - 86_400_000)
    const vaults = [
      {
        id: 71,
        uuid: 'vault-ind-rp',
        userId: 71,
        productOption: 'RENT_PROTEC',
        appliedAnnualRatePct: 10.0,
        providerMembershipId: '3011111',
        armHoldingMembershipId: '3011111',
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100_000_000n,
        accruedYieldKobo: 500_000n,
        lockStatus: 'LOCKED',
      },
      {
        id: 72,
        uuid: 'vault-omni-fl',
        userId: 72,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 60_000_000n, // 60% of ₦1M omnibus pool
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
      {
        id: 73,
        uuid: 'vault-omni-fl-2',
        userId: 73,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 40_000_000n, // 40% of ₦1M omnibus pool
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const checkpoints = new Map<string, any>([
      [
        '3011111',
        {
          membershipId: '3011111',
          lastTotalValueKobo: 100_000_000n,
          lastSyncedAt: yesterday,
        },
      ],
      [
        '3005679',
        {
          membershipId: '3005679',
          lastTotalValueKobo: 80_000_000n, // yesterday ₦800k, +₦200k settled inflow today
          lastSyncedAt: yesterday,
        },
      ],
    ])

    const customerTxs: any[] = []
    const ledgerCreates: any[] = []
    const prisma: any = {
      upward_rent_vault: { findMany: jest.fn().mockResolvedValue(vaults) },
      upward_arm_job: {
        findMany: jest.fn().mockImplementation(async (args?: any) => {
          if (args?.where?.status === 'COMPLETED') {
            const ids: number[] = args?.where?.vaultId?.in ?? []
            if (ids.includes(72)) {
              return [{ jobType: 'SUBSCRIBE', amountKobo: 20_000_000n }] // ₦200k new settled inflow
            }
          }
          return []
        }),
      },
      upward_rent_advance: { findFirst: jest.fn().mockResolvedValue(null) },
      upward_arm_portfolio_checkpoint: {
        findUnique: jest.fn().mockImplementation(async ({ where }: any) => checkpoints.get(where.membershipId) ?? null),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      upward_vault_treasury_summary: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      upward_savings_internal_ledger: {
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          ledgerCreates.push(data)
          return data
        }),
      },
    }

    const rentVaultRepo: any = {
      findTransactionByReference: jest.fn().mockResolvedValue(null),
      createTransaction: jest.fn().mockImplementation(async (tx: any) => {
        customerTxs.push(tx)
        return tx
      }),
      incrementBalances: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    }

    const providerRegistry: any = {
      getProvider: jest.fn().mockReturnValue({
        getYieldMetrics: jest.fn().mockResolvedValue({
          annualNetYieldRate: 0.1655,
          isLive: true,
        }),
        getPortfolio: jest.fn().mockImplementation(async (memId: string) => {
          if (memId === '3011111') {
            // ₦1,000,000 -> +₦5,000 (500,000 kobo) real ARM gain
            return {
              membershipId: '3011111',
              units: 1_000_000,
              unitPrice: 1,
              marketValueKobo: 100_000_000n,
              currentBalanceKobo: 100_000_000n,
              accruedInterestKobo: 500_000n,
            }
          }
          // Omnibus 3005679: 80M + 20M inflow + 100,000 kobo (₦1,000) real pool gain
          return {
            membershipId: '3005679',
            units: 1_000_000,
            unitPrice: 1,
            marketValueKobo: 100_000_000n,
            currentBalanceKobo: 100_000_000n,
            accruedInterestKobo: 100_000n,
          }
        }),
      }),
    }

    const platformRates: any = {
      getRates: jest.fn().mockResolvedValue({
        savingsAnnualRatePct: 16.0,
        flexibleSavingsAnnualRatePct: 12.0,
        rentProtecRatePct: 10.0,
        insurancePremiumPct: 2.0,
        rentProtecMinMonths: 6,
      }),
    }

    const scheduler = new RentSavingsScheduler(
      prisma,
      rentVaultRepo,
      {} as any,
      providerRegistry,
      platformRates,
    )

    await scheduler.executeDailyNavAccrual()

    expect(customerTxs).toHaveLength(3)
    const tx71 = customerTxs.find((t) => t.vaultId === 71)
    const tx72 = customerTxs.find((t) => t.vaultId === 72)
    const tx73 = customerTxs.find((t) => t.vaultId === 73)

    // Vault 71 (Rent Protec 10% out of 16.55% ARM real 500,000 kobo gain)
    expect(tx71.metadata.yieldSource).toBe('ARM_PORTFOLIO_DELTA')
    expect(tx71.yieldDeltaKobo).toBe(BigInt(Math.round(500_000 * (10 / 16.55))))

    // Vault 72 (60% of 100,000 kobo = 60,000) & Vault 73 (40% = 40,000), split at 16 / 16.55
    expect(tx72.yieldDeltaKobo).toBe(BigInt(Math.round(60_000 * (16 / 16.55))))
    expect(tx73.yieldDeltaKobo).toBe(BigInt(Math.round(40_000 * (16 / 16.55))))
    expect(ledgerCreates.every((l) => l.yieldSpreadKobo > 0n)).toBe(true)
  })

  it('accrues 0 kobo on dust balances instead of inflating to 1 kobo/day', async () => {
    const vaults = [
      {
        id: 8,
        uuid: 'vault-dust',
        userId: 80,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 200_000_000n,
        currentPrincipalKobo: 100n, // NGN 1.00
        accruedYieldKobo: 0n,
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler, customerTxs, balanceIncrements } = buildScheduler(vaults)
    await scheduler.executeDailyNavAccrual()

    expect(customerTxs).toHaveLength(0)
    expect(balanceIncrements).toHaveLength(0)
  })

  it('dispatches Rent Goal Reached Early notification when daily interest pushes balance past target before unlockDate', async () => {
    const notifyUser = jest.fn().mockResolvedValue(undefined)
    const vaults = [
      {
        id: 9,
        uuid: 'vault-early-target',
        userId: 90,
        productOption: 'SAVE_AND_EARN',
        appliedAnnualRatePct: 16.0,
        targetAmountKobo: 100_020_000n,
        currentPrincipalKobo: 100_000_000n, // ₦200 below target -> ₦406.71 daily yield crosses target!
        accruedYieldKobo: 0n,
        unlockDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        lockStatus: 'LOCKED',
      },
    ]

    const { scheduler } = buildScheduler(vaults)
    ;(scheduler as any).notificationService = { notifyUser }
    await scheduler.executeDailyNavAccrual()

    expect(notifyUser).toHaveBeenCalledTimes(1)
    expect(notifyUser).toHaveBeenCalledWith(
      90,
      expect.objectContaining({
        title: 'Rent Goal Reached Early!',
        type: 'SAVINGS_TARGET_REACHED',
        url: '/dashboard/savings',
      }),
    )
  })

  it('ignores unsettled purchaseUnits/pendingInflow in portfolio sync and groups weekend rebalance by holding membershipId', async () => {
    const redeemedCalls: any[] = []
    const customerTxs: any[] = []
    const prevStrict = process.env.ARM_PORTFOLIO_STRICT_SYNC
    process.env.ARM_PORTFOLIO_STRICT_SYNC = 'true'

    try {
      const prisma: any = {
        upward_rent_vault: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 81,
              uuid: 'vault-unsettled',
              userId: 801,
              productOption: 'SAVE_AND_EARN',
              lockMode: 'LOCKED',
              appliedAnnualRatePct: 16.0,
              targetAmountKobo: 1_000_000n,
              currentPrincipalKobo: 10_000_000n,
              accruedYieldKobo: 0n,
              armHoldingMembershipId: '3005679',
              providerMembershipId: '3009999',
              contractualDueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
              lockStatus: 'LOCKED',
            },
          ]),
          update: jest.fn().mockResolvedValue({}),
        },
        upward_rent_vault_transaction: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
          create: jest.fn().mockImplementation(async ({ data }) => {
            customerTxs.push(data)
            return data
          }),
        },
        upward_rent_advance: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        upward_arm_job: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        upward_arm_vault_holding: {
          findMany: jest.fn().mockResolvedValue([
            { vaultId: 81, membershipId: '3005679', principalKobo: 6_000_000n, redeemedKobo: 0n },
            { vaultId: 81, membershipId: '3009999', principalKobo: 4_000_000n, redeemedKobo: 0n },
          ]),
        },
        upward_arm_portfolio_checkpoint: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 1 }),
          update: jest.fn().mockResolvedValue({ id: 1 }),
        },
        upward_vault_treasury_summary: {
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({}),
        },
        upward_savings_internal_ledger: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn(async (arg: any) => {
          if (typeof arg === 'function') return arg(prisma)
          return Promise.all(arg)
        }),
      }

      const provider = {
        getPortfolio: jest.fn(async (memId: string) => ({
          membershipId: memId,
          productCode: 'ARMMMF',
          accountNumber: `${memId}-ARMMMF-01`,
          // Strictly 0 settled units, only unsettled pendingInflow!
          units: 0,
          unitPrice: 1,
          marketValueKobo: 0n,
          currentBalanceKobo: 0n,
          accruedInterestKobo: 0n,
          pendingInflowUnits: memId === '3005679' ? 60000 : 40000,
          pendingInflowKobo: memId === '3005679' ? 6_000_000n : 4_000_000n,
        })),
        redeem: jest.fn(async (req: any) => {
          redeemedCalls.push(req)
          return { success: true, withdrawalId: `wdl-${req.membershipId}` }
        }),
      }

      const providerRegistry: any = {
        getProvider: jest.fn(() => provider),
        resolveArmGrossAnnualRatePct: jest.fn().mockResolvedValue(16.55),
      }
      const platformRates: any = {
        getRates: jest.fn().mockResolvedValue({
          savingsAnnualRatePct: 16.0,
          flexibleSavingsAnnualRatePct: 12.0,
          rentProtecRatePct: 10.0,
          rentProtecMinMonths: 6,
        }),
      }

      const scheduler = new RentSavingsScheduler(
        prisma,
        {} as any,
        {} as any,
        providerRegistry,
        platformRates,
      )

      // Strict sync with 0 settled units (only pendingInflow) credits 0 imaginary yield
      await scheduler.executeDailyNavAccrual()
      expect(customerTxs).toHaveLength(0)

      // Weekend float rebalance filters strictly to pending settlements / REDEEM jobs (leaves unwithdrawn T-30 vaults compounding)
      await scheduler.executeWeekendFloatRebalance()
      expect(prisma.upward_rent_vault.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            armWithdrawalId: null,
            OR: expect.any(Array),
          }),
        }),
      )
      expect(redeemedCalls).toHaveLength(2)
      expect(redeemedCalls).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            membershipId: '3005679',
            productAccountNumber: '3005679-ARMMMF-01',
            amountKobo: 6_000_000n,
          }),
          expect.objectContaining({
            membershipId: '3009999',
            productAccountNumber: '3009999-ARMMMF-01',
            amountKobo: 4_000_000n,
          }),
        ]),
      )
    } finally {
      if (prevStrict === undefined) delete process.env.ARM_PORTFOLIO_STRICT_SYNC
      else process.env.ARM_PORTFOLIO_STRICT_SYNC = prevStrict
    }
  })

  it('keeps idle unwithdrawn T-30 vaults compounding in ARM instead of auto-redeeming in weekend float', async () => {
    const findMany = jest.fn().mockResolvedValue([])
    const redeemSpy = jest.fn()
    const scheduler = new RentSavingsScheduler(
      { upward_rent_vault: { findMany } } as any,
      {} as any,
      {} as any,
      { getProvider: () => ({ redeem: redeemSpy }) } as any,
      {} as any,
    )

    await scheduler.executeWeekendFloatRebalance()

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          armWithdrawalId: null,
          OR: expect.arrayContaining([
            expect.objectContaining({ settlements: expect.anything() }),
            expect.objectContaining({ armJobs: expect.anything() }),
          ]),
        }),
      }),
    )
    expect(redeemSpy).not.toHaveBeenCalled()
  })
})
