/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'crypto';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';

export interface ResolvedBankAccount {
  manualAccountId: number | null;
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
  title: string;
}

export interface AllianceSplitRowInput {
  uuid: string;
  manualAccountId: number | null;
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
  title: string;
  lineItemName: string;
  percentage: number;
  amount: number;
  settlementStatus: 'PENDING';
}

function safeDecrypt(encryption: EncryptionService, value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  if (!trimmed.includes(':')) return trimmed;
  try {
    return encryption.decrypt(trimmed).trim();
  } catch {
    return trimmed;
  }
}

function safeEncrypt(encryption: EncryptionService, value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  if (trimmed.includes(':')) return trimmed;
  return encryption.encrypt(trimmed);
}

function extractManualAccount(
  encryption: EncryptionService,
  acc: any,
  fallbackTitle?: string,
): ResolvedBankAccount | null {
  if (!acc) return null;
  const accountNumber = safeDecrypt(encryption, acc.accountNumber);
  const bankCode = String(acc.bankCode || '').trim();
  if (!accountNumber || !bankCode) return null;

  const accountName = safeDecrypt(encryption, acc.accountName) || fallbackTitle || 'Account Holder';
  const bankName = String(acc.bankName || 'Bank').trim();
  const title = String(acc.title || fallbackTitle || accountName).trim();

  return {
    manualAccountId: acc.id ?? null,
    accountNumber,
    accountName,
    bankName,
    bankCode,
    title,
  };
}

/**
 * Resolves a PM or Agent's payout bank account in strict priority order:
 * 1. Explicit settlementAccountId (if provided)
 * 2. Primary upward_settlement_account
 * 3. Primary upward_manual_account
 * 4. Direct bank details on upward_property_manager
 */
export async function resolvePmBankAccount(
  tx: any,
  encryption: EncryptionService,
  pmId: number,
  preferredSettlementAccountId?: number | null,
): Promise<ResolvedBankAccount | null> {
  if (preferredSettlementAccountId) {
    const preferred = await tx.upward_settlement_account.findUnique({
      where: { id: preferredSettlementAccountId },
      include: { manualAccount: true },
    });
    const resolved = extractManualAccount(
      encryption,
      preferred?.manualAccount,
      preferred?.title || undefined,
    );
    if (resolved) return resolved;
  }

  const primarySettlement = await tx.upward_settlement_account.findFirst({
    where: { pmId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    include: { manualAccount: true },
  });
  const fromSettlement = extractManualAccount(
    encryption,
    primarySettlement?.manualAccount,
    primarySettlement?.title || undefined,
  );
  if (fromSettlement) return fromSettlement;

  const primaryManual = await tx.upward_manual_account.findFirst({
    where: { pmId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });
  const fromManual = extractManualAccount(encryption, primaryManual);
  if (fromManual) return fromManual;

  const pm = await tx.upward_property_manager.findUnique({
    where: { id: pmId },
    select: {
      accountNumber: true,
      accountName: true,
      bankName: true,
      bankCode: true,
      businessName: true,
      firstName: true,
      lastName: true,
    },
  });
  if (!pm) return null;

  const accountNumber = safeDecrypt(encryption, pm.accountNumber);
  const bankCode = String(pm.bankCode || '').trim();
  if (!accountNumber || !bankCode) return null;

  const pmFallbackName =
    safeDecrypt(encryption, pm.businessName) ||
    `${safeDecrypt(encryption, pm.firstName)} ${safeDecrypt(encryption, pm.lastName)}`.trim() ||
    'Agent Account';

  return {
    manualAccountId: null,
    accountNumber,
    accountName: safeDecrypt(encryption, pm.accountName) || pmFallbackName,
    bankName: String(pm.bankName || 'Bank').trim(),
    bankCode,
    title: pmFallbackName,
  };
}

/**
 * Builds transparent, admin-readable `upward_transaction_settlement_split` rows for an Alliance Total Package:
 * 1. Base Rent (minus embedded agent commission for new offers) -> Split according to listing/property's split profile or settlement rules (else 100% to Principal).
 * 2. Other Custom Line Items (Caution, Service Charge, Legal, etc.) -> 100% remitted to Principal's settlement account.
 * 3. Agent Commission Fee -> Carved out of Base Rent for embedded offers (or passed through for legacy offers that include a COMMISSION line item), remitted directly to the referring agent's payout account.
 */
export async function buildAllianceTotalPackageSplits(
  tx: any,
  encryption: EncryptionService,
  params: {
    principalPmId: number;
    referringPmId?: number | null;
    listingSettlementAccountId?: number | null;
    listingSplitProfileId?: number | null;
    targetPropertyId?: number | null;
    totalPackageAmount: number;
    baseRent: number;
    commissionAmount: number;
    offerItems: Array<{ label: string; amount: number; category?: string | null; type?: string | null }>;
  },
): Promise<{
  splits: AllianceSplitRowInput[];
  agentPayoutMissing: boolean;
  principalPayoutMissing: boolean;
}> {
  const splits: AllianceSplitRowInput[] = [];
  const totalPackage = Math.max(1, Number(params.totalPackageAmount || 0));
  const baseRent = Math.max(0, Math.round(Number(params.baseRent || 0)));
  const commissionAmount = Math.max(0, Math.round(Number(params.commissionAmount || 0)));

  // Legacy offers included a separate COMMISSION line item added on top of base rent.
  // New offers embed agent commission inside base rent (never shown as a separate tenant line item).
  const commissionIsAddedOnTop = (params.offerItems || []).some(
    (item) =>
      String(item.category || item.type || '').toUpperCase() === 'COMMISSION' &&
      Number(item.amount) > 0,
  );
  const hasAgentCommission = commissionAmount > 0 && Boolean(params.referringPmId);
  const effectiveCommission = hasAgentCommission
    ? commissionIsAddedOnTop
      ? commissionAmount
      : Math.min(commissionAmount, baseRent)
    : 0;
  const rentToAllocate = commissionIsAddedOnTop
    ? baseRent
    : Math.max(0, baseRent - effectiveCommission);

  // Look up property-level fallback routing if linked to Upward PM inventory
  let propertySettlementAccountId: number | null = null;
  let propertySplitProfileId: number | null = null;
  if (params.targetPropertyId) {
    const prop = await tx.upward_pm_property.findUnique({
      where: { id: params.targetPropertyId },
      select: { settlementAccountId: true, splitProfileId: true },
    });
    propertySettlementAccountId = prop?.settlementAccountId ?? null;
    propertySplitProfileId = prop?.splitProfileId ?? null;
  }

  const effectiveSettlementAccountId =
    params.listingSettlementAccountId ?? propertySettlementAccountId ?? null;
  const effectiveSplitProfileId =
    params.listingSplitProfileId ?? propertySplitProfileId ?? null;

  const principalAccount = await resolvePmBankAccount(
    tx,
    encryption,
    params.principalPmId,
    effectiveSettlementAccountId,
  );

  // ── 1. BASE RENT: split according to listing/property split config, else 100% to Principal ──
  let rentSplitRules: Array<{ percentage: number; account: ResolvedBankAccount }> = [];

  if (effectiveSplitProfileId) {
    const profileItems = await tx.upward_pm_split_profile_item.findMany({
      where: { profileId: effectiveSplitProfileId },
      include: { manualAccount: true },
      orderBy: { id: 'asc' },
    });
    const rentItems = profileItems.filter(
      (i: any) => !i.lineItemName || i.lineItemName.toLowerCase() === 'rent',
    );
    const chosen = rentItems.length > 0 ? rentItems : profileItems;
    for (const item of chosen) {
      const acc = extractManualAccount(encryption, item.manualAccount);
      if (acc && Number(item.percentage) > 0) {
        rentSplitRules.push({ percentage: Number(item.percentage), account: acc });
      }
    }
  } else if (params.targetPropertyId) {
    const propRules = await tx.upward_settlement_split_rule.findMany({
      where: { propertyId: params.targetPropertyId },
      include: { manualAccount: true },
      orderBy: { id: 'asc' },
    });
    const rentRules = propRules.filter(
      (r: any) => !r.lineItemName || r.lineItemName.toLowerCase() === 'rent',
    );
    const chosen = rentRules.length > 0 ? rentRules : propRules;
    for (const rule of chosen) {
      const acc = extractManualAccount(encryption, rule.manualAccount);
      if (acc && Number(rule.percentage) > 0) {
        rentSplitRules.push({ percentage: Number(rule.percentage), account: acc });
      }
    }
  }

  let principalPayoutMissing = false;

  if (rentToAllocate > 0) {
    const totalRulePct = rentSplitRules.reduce((sum, r) => sum + r.percentage, 0);
    if (rentSplitRules.length > 0 && totalRulePct > 0) {
      let allocated = 0;
      rentSplitRules.forEach((rule, idx) => {
        const isLast = idx === rentSplitRules.length - 1;
        const normalizedShare = rule.percentage / totalRulePct;
        const amount = isLast
          ? Math.max(0, rentToAllocate - allocated)
          : Math.round(rentToAllocate * normalizedShare);
        allocated += amount;

        if (amount > 0) {
          splits.push({
            uuid: randomUUID(),
            manualAccountId: rule.account.manualAccountId,
            accountNumber: safeEncrypt(encryption, rule.account.accountNumber),
            accountName: safeEncrypt(encryption, rule.account.accountName),
            bankName: rule.account.bankName,
            bankCode: rule.account.bankCode,
            title: `Alliance Rent Split - ${rule.account.title}`,
            lineItemName: `Alliance Base Rent (${rule.percentage}% - ${rule.account.title})`,
            percentage: Number(((amount / totalPackage) * 100).toFixed(2)),
            amount,
            settlementStatus: 'PENDING',
          });
        }
      });
    } else if (principalAccount) {
      splits.push({
        uuid: randomUUID(),
        manualAccountId: principalAccount.manualAccountId,
        accountNumber: safeEncrypt(encryption, principalAccount.accountNumber),
        accountName: safeEncrypt(encryption, principalAccount.accountName),
        bankName: principalAccount.bankName,
        bankCode: principalAccount.bankCode,
        title: `Alliance Base Rent - ${principalAccount.title}`,
        lineItemName: 'Alliance Base Rent (Principal)',
        percentage: Number(((rentToAllocate / totalPackage) * 100).toFixed(2)),
        amount: rentToAllocate,
        settlementStatus: 'PENDING',
      });
    } else {
      principalPayoutMissing = true;
    }
  }

  // ── 2. OTHER CUSTOM LINE ITEMS (Caution, Service Charge, Legal, etc.) -> 100% to Principal ──
  const customItems = (params.offerItems || []).filter((item) => {
    const kind = String(item.category || item.type || '').toUpperCase();
    return (
      kind !== 'RENT' &&
      kind !== 'BASE_RENT' &&
      kind !== 'COMMISSION' &&
      Number(item.amount) > 0
    );
  });
  const customFeesTotal = Math.round(
    customItems.reduce((sum, item) => sum + Number(item.amount || 0), 0),
  );

  if (customFeesTotal > 0) {
    if (principalAccount) {
      const labelsSummary = customItems.map((i) => i.label).join(', ');
      const lineItemLabel =
        labelsSummary.length > 85
          ? `Alliance Package Fees (${labelsSummary.slice(0, 82)}...)`
          : `Alliance Package Fees (${labelsSummary})`;

      splits.push({
        uuid: randomUUID(),
        manualAccountId: principalAccount.manualAccountId,
        accountNumber: safeEncrypt(encryption, principalAccount.accountNumber),
        accountName: safeEncrypt(encryption, principalAccount.accountName),
        bankName: principalAccount.bankName,
        bankCode: principalAccount.bankCode,
        title: `Principal Package Fees — ${principalAccount.title}`,
        lineItemName: lineItemLabel,
        percentage: Number(((customFeesTotal / totalPackage) * 100).toFixed(2)),
        amount: customFeesTotal,
        settlementStatus: 'PENDING',
      });
    } else {
      principalPayoutMissing = true;
    }
  }

  // ── 3. AGENT COMMISSION FEE -> 100% directly to Referring Agent's payout account ──
  let agentPayoutMissing = false;
  if (effectiveCommission > 0 && params.referringPmId) {
    const agentAccount = await resolvePmBankAccount(tx, encryption, params.referringPmId);
    const agentProfile = await tx.upward_alliance_pm_profile.findUnique({
      where: { pmId: params.referringPmId },
      select: { displayName: true },
    });
    const agentLabel = agentProfile?.displayName || agentAccount?.title || 'Referring Agent';

    if (agentAccount) {
      splits.push({
        uuid: randomUUID(),
        manualAccountId: agentAccount.manualAccountId,
        accountNumber: safeEncrypt(encryption, agentAccount.accountNumber),
        accountName: safeEncrypt(encryption, agentAccount.accountName),
        bankName: agentAccount.bankName,
        bankCode: agentAccount.bankCode,
        title: `Alliance Commission - ${agentLabel}`,
        lineItemName: `Alliance Commission (${agentLabel})`,
        percentage: Number(((effectiveCommission / totalPackage) * 100).toFixed(2)),
        amount: effectiveCommission,
        settlementStatus: 'PENDING',
      });
    } else {
      agentPayoutMissing = true;
    }
  }

  // Hard invariant guard: never allow total queued settlement splits to exceed the paid package amount
  const totalAllocated = splits.reduce((sum, s) => sum + Number(s.amount || 0), 0);
  const maxAllowed = Math.round(Number(params.totalPackageAmount || 0));
  if (totalAllocated > maxAllowed) {
    throw new Error(
      `Settlement split over-allocation detected: allocated ${totalAllocated} exceeds total package ${maxAllowed}`,
    );
  }

  return { splits, agentPayoutMissing, principalPayoutMissing };
}

/**
 * When an agent adds or updates their payout bank account in Alliance Settings,
 * automatically queue any previously EARNED commissions that don't yet have a settlement split
 * so the very next hourly settlement cron pays them out cleanly.
 */
export async function queuePendingAgentCommissionSplits(
  prisma: any,
  encryption: EncryptionService,
  agentPmId: number,
  bank: {
    manualAccountId?: number | null;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
  },
): Promise<number> {
  const earnedCommissions = await prisma.upward_alliance_commission.findMany({
    where: {
      referringPmId: agentPmId,
      status: 'EARNED',
      sourceTransactionId: { not: null },
      commissionAmount: { gt: 0 },
    },
    select: {
      id: true,
      sourceTransactionId: true,
      commissionAmount: true,
    },
  });

  if (!earnedCommissions.length) return 0;

  const agentProfile = await prisma.upward_alliance_pm_profile.findUnique({
    where: { pmId: agentPmId },
    select: { displayName: true },
  });
  const agentLabel = agentProfile?.displayName || bank.accountName || 'Referring Agent';

  let queued = 0;
  for (const comm of earnedCommissions) {
    const txId = comm.sourceTransactionId as number;
    const existingSplit = await prisma.upward_transaction_settlement_split.findFirst({
      where: {
        transactionId: txId,
        lineItemName: { startsWith: 'Alliance Commission' },
      },
      select: { id: true },
    });
    if (existingSplit) continue;

    const tx = await prisma.upward_transaction.findUnique({
      where: { id: txId },
      select: { id: true, amount: true, status: true },
    });
    if (!tx || tx.status !== 'SUCCESS') continue;

    const totalAmt = Math.max(1, Number(tx.amount || comm.commissionAmount));
    await prisma.$transaction([
      prisma.upward_transaction_settlement_split.create({
        data: {
          uuid: randomUUID(),
          transactionId: tx.id,
          manualAccountId: bank.manualAccountId ?? null,
          accountNumber: safeEncrypt(encryption, bank.accountNumber),
          accountName: safeEncrypt(encryption, bank.accountName),
          bankName: bank.bankName.trim(),
          bankCode: bank.bankCode.trim(),
          title: `Alliance Commission — ${agentLabel}`,
          lineItemName: `Alliance Commission (${agentLabel})`,
          percentage: Number(((comm.commissionAmount / totalAmt) * 100).toFixed(2)),
          amount: Math.round(Number(comm.commissionAmount)),
          settlementStatus: 'PENDING',
        },
      }),
      prisma.upward_transaction.update({
        where: { id: tx.id },
        data: { settlementStatus: 'VERIFIED' },
      }),
    ]);
    queued++;
  }

  return queued;
}
