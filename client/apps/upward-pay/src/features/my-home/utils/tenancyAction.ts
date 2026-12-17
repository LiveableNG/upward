import { isProofUnderReview } from '@/features/dashboard/components/payment/propertyPayDisplay'
import type { PendingPayment } from '@/features/dashboard/types'
import type { RentVaultData } from '@/features/savings/services/savingsService'
import { formatCurrency } from '@/lib/utils'
import type { RentInfo } from './rentInfo'

export const RENT_DUE_SOON_DAYS = 30

export type TenancyActionTone = 'save' | 'progress' | 'success' | 'urgent' | 'neutral'
export type TenancyActionIcon =
  | 'piggy-bank'
  | 'credit-card'
  | 'check-circle'
  | 'clock'
  | 'alert-circle'

export interface TenancyAction {
  id:
    | 'payment_under_review'
    | 'partial_rent_balance'
    | 'rent_overdue_settle_vault'
    | 'rent_overdue_pay'
    | 'rent_due_soon_settle_vault'
    | 'rent_due_soon_view_vault'
    | 'rent_due_soon_pay'
    | 'vault_covered'
    | 'vault_behind'
    | 'vault_on_track_fulfilled'
    | 'vault_on_track'
    | 'vault_empty'
    | 'start_saving'
    | 'estate_bills_due'
  tone: TenancyActionTone
  icon: TenancyActionIcon
  title: string
  subtitle?: string
  ctaLabel: string
  ctaStyle: 'pill' | 'link'
  href: string
  /** Optional 0-100 progress bar for active savings states */
  progressPct?: number
}

export interface ResolveTenancyActionInput {
  propertyUuid: string
  residentType?: 'TENANT' | 'LANDLORD'
  pendingBillsCount?: number
  rentInfo: RentInfo | null
  rentAmount?: number
  vault?: RentVaultData | null
  isSavingsDisabled: boolean
  pendingPayments?: PendingPayment[]
  now?: Date
}

function getRemainingAmount(payment: PendingPayment): number {
  const total = Number(payment.total_amount || 0)
  const paid = Number(payment.amountPaid || 0)
  return Math.max(0, total - paid)
}

function getPaymentDueDate(payment: PendingPayment): Date | null {
  const raw = payment.due_date || payment.dueDate
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function isPaymentOverdue(payment: PendingPayment, now: Date): boolean {
  const due = getPaymentDueDate(payment)
  return Boolean(due && due.getTime() < now.getTime())
}

function isVaultMatured(vault: RentVaultData | null | undefined): boolean {
  if (!vault) return false
  const lockUpper = String(vault.lock_status || '').toUpperCase()
  return (
    vault.days_to_unlock <= 0 ||
    lockUpper === 'MATURED' ||
    lockUpper === 'UNLOCKED'
  )
}

function getDueSoonTitle(rentInfo: RentInfo | null): string {
  if (rentInfo && rentInfo.daysLeft !== null) {
    if (rentInfo.daysLeft <= 0) return 'Rent due today'
    if (rentInfo.daysLeft === 1) return 'Rent due tomorrow'
    return `Rent due in ${rentInfo.daysLeft} days`
  }
  return 'Rent payment due'
}

/**
 * Picks at most one contextual action strip for TenancyCard based on lease
 * timeline, property-scoped rent requests, and Rent Vault savings status.
 */
export function resolveTenancyAction({
  propertyUuid,
  residentType = 'TENANT',
  pendingBillsCount = 0,
  rentInfo,
  rentAmount,
  vault,
  isSavingsDisabled,
  pendingPayments = [],
  now = new Date(),
}: ResolveTenancyActionInput): TenancyAction | null {
  if (residentType === 'LANDLORD') {
    if (pendingBillsCount > 0) {
      return {
        id: 'estate_bills_due',
        tone: 'urgent',
        icon: 'credit-card',
        title: `${pendingBillsCount} ${pendingBillsCount === 1 ? 'estate bill' : 'estate bills'} due`,
        ctaLabel: 'Pay bills',
        ctaStyle: 'pill',
        href: '/dashboard/my-home/payments',
      }
    }
    return null
  }

  const propertyPayments = pendingPayments.filter(
    (p) => p.type !== 'refund_alert' && p.userPropertyUuid === propertyUuid,
  )

  // 1. Rent payment proof under review
  if (propertyPayments.some((p) => isProofUnderReview(p))) {
    return {
      id: 'payment_under_review',
      tone: 'neutral',
      icon: 'clock',
      title: 'Rent payment under review',
      ctaLabel: 'View',
      ctaStyle: 'link',
      href: '/dashboard/pay-rent',
    }
  }

  // 2. Partial rent balance in progress
  const partialPayment = propertyPayments.find((p) => {
    if (isProofUnderReview(p)) return false
    const paid = Number(p.amountPaid || 0)
    const total = Number(p.total_amount || 0)
    return (p.status === 'PARTIAL' || paid > 0) && total > paid
  })

  if (partialPayment) {
    const remaining = getRemainingAmount(partialPayment)
    return {
      id: 'partial_rent_balance',
      tone: 'urgent',
      icon: 'credit-card',
      title: `${formatCurrency(remaining, 'NGN')} rent balance left`,
      ctaLabel: 'Pay balance',
      ctaStyle: 'pill',
      href: '/dashboard/pay-rent',
    }
  }

  const vaultBalanceNgn =
    !isSavingsDisabled && vault?.current_balance_kobo
      ? vault.current_balance_kobo / 100
      : 0
  const vaultTargetNgn = vault?.target_amount_kobo
    ? vault.target_amount_kobo / 100
    : rentAmount ?? 0
  const rawVaultPct =
    vault?.target_completion_percentage !== undefined &&
    vault?.target_completion_percentage !== null &&
    Number.isFinite(vault.target_completion_percentage)
      ? Math.round(vault.target_completion_percentage)
      : vaultTargetNgn > 0
        ? Math.round((vaultBalanceNgn / vaultTargetNgn) * 100)
        : 0
  const vaultPct = Math.min(100, Math.max(0, rawVaultPct))

  const unpaidPayments = propertyPayments.filter((p) => getRemainingAmount(p) > 0)
  const overduePayment = unpaidPayments.find((p) => isPaymentOverdue(p, now))
  const firstUnpaid = overduePayment ?? unpaidPayments[0] ?? null
  const unpaidRemaining = firstUnpaid ? getRemainingAmount(firstUnpaid) : 0

  // 3. Rent expired or overdue invoice
  if (rentInfo?.expired || overduePayment) {
    if (vaultBalanceNgn > 0) {
      return {
        id: 'rent_overdue_settle_vault',
        tone: 'urgent',
        icon: 'alert-circle',
        title: `Rent overdue · ${formatCurrency(vaultBalanceNgn, 'NGN')} saved`,
        ctaLabel: 'Settle rent',
        ctaStyle: 'pill',
        href: '/dashboard/savings',
      }
    }

    const overdueAmount = overduePayment
      ? getRemainingAmount(overduePayment)
      : unpaidRemaining
    return {
      id: 'rent_overdue_pay',
      tone: 'urgent',
      icon: 'alert-circle',
      title:
        overdueAmount > 0
          ? `Rent overdue · ${formatCurrency(overdueAmount, 'NGN')}`
          : 'Rent is overdue',
      ctaLabel: 'Pay rent',
      ctaStyle: 'pill',
      href: '/dashboard/pay-rent',
    }
  }

  // 4. Rent due within threshold OR active unpaid rent invoice
  const isDueSoonByDate = Boolean(
    rentInfo &&
      !rentInfo.expired &&
      rentInfo.daysLeft !== null &&
      rentInfo.daysLeft <= RENT_DUE_SOON_DAYS,
  )

  if (isDueSoonByDate || unpaidPayments.length > 0) {
    const dueTitle = getDueSoonTitle(rentInfo)

    if (vaultBalanceNgn > 0) {
      if (isVaultMatured(vault)) {
        return {
          id: 'rent_due_soon_settle_vault',
          tone: 'save',
          icon: 'piggy-bank',
          title: `${formatCurrency(vaultBalanceNgn, 'NGN')} ready in vault`,
          ctaLabel: 'Settle rent',
          ctaStyle: 'pill',
          href: '/dashboard/savings',
        }
      }

      return {
        id: 'rent_due_soon_view_vault',
        tone: 'progress',
        icon: 'piggy-bank',
        title: `${formatCurrency(vaultBalanceNgn, 'NGN')} saved (${vaultPct}%)`,
        ctaLabel: 'View vault',
        ctaStyle: 'link',
        href: '/dashboard/savings',
        progressPct: vaultPct,
      }
    }

    return {
      id: 'rent_due_soon_pay',
      tone: 'urgent',
      icon: 'credit-card',
      title: dueTitle,
      ctaLabel: 'Pay rent',
      ctaStyle: 'pill',
      href: '/dashboard/pay-rent',
    }
  }

  // Remaining rules only apply when savings is active
  if (isSavingsDisabled) {
    return null
  }

  // 5. Rent not due soon & already saving
  if (vault && vaultBalanceNgn > 0) {
    if (
      vaultPct >= 100 ||
      vault.on_track_status === 'TARGET_REACHED' ||
      vault.is_target_reached_early
    ) {
      return {
        id: 'vault_covered',
        tone: 'success',
        icon: 'check-circle',
        title: `Next rent covered · ${formatCurrency(vaultBalanceNgn, 'NGN')}`,
        ctaLabel: 'View',
        ctaStyle: 'link',
        href: '/dashboard/savings',
      }
    }

    if (vault.on_track_status === 'BEHIND') {
      return {
        id: 'vault_behind',
        tone: 'save',
        icon: 'piggy-bank',
        title: `Rent savings · ${vaultPct}% (behind)`,
        ctaLabel: 'Catch up',
        ctaStyle: 'link',
        href: '/dashboard/savings',
        progressPct: vaultPct,
      }
    }

    if (vault.current_month_fulfilled === true) {
      return {
        id: 'vault_on_track_fulfilled',
        tone: 'progress',
        icon: 'piggy-bank',
        title: `On track · ${formatCurrency(vaultBalanceNgn, 'NGN')} (${vaultPct}%)`,
        ctaLabel: 'View',
        ctaStyle: 'link',
        href: '/dashboard/savings',
        progressPct: vaultPct,
      }
    }

    return {
      id: 'vault_on_track',
      tone: 'progress',
      icon: 'piggy-bank',
      title: `Rent savings · ${formatCurrency(vaultBalanceNgn, 'NGN')} (${vaultPct}%)`,
      ctaLabel: 'Top up',
      ctaStyle: 'link',
      href: '/dashboard/savings',
      progressPct: vaultPct,
    }
  }

  // 6. Vault exists but still ₦0 funded
  if (vault && vaultBalanceNgn === 0) {
    return {
      id: 'vault_empty',
      tone: 'save',
      icon: 'piggy-bank',
      title: 'Rent vault ready',
      ctaLabel: 'Fund vault',
      ctaStyle: 'link',
      href: '/dashboard/savings',
    }
  }

  // 7. Not saving yet (long runway or no lease dates)
  return {
    id: 'start_saving',
    tone: 'save',
    icon: 'piggy-bank',
    title: 'Save for your next rent',
    ctaLabel: 'Start saving',
    ctaStyle: 'link',
    href: '/dashboard/savings',
  }
}
