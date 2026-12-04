'use client'

import React, { useState } from 'react'
import {
  Wallet,
  ShieldCheck,
  Plus,
  ArrowDownLeft,
  CheckCircle2,
  Lock,
  Loader2,
  Ticket,
  Info,
} from 'lucide-react'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import { useToast } from '@/components/common/Toast'
import {
  useCommerceWallet,
  useInitializeCommerceWalletFunding,
  useVerifyCommerceWalletFunding,
  useUserVoucher,
} from '../hooks/useCommerceOrders'
import { openPaystackInline } from '../utils/paystackInline'
import type { CommerceWalletLedgerEntryDto } from '../types/commerce.types'
import '../styles/commerce-wallet.css'

interface CommerceWalletSheetProps {
  isOpen: boolean
  onClose: () => void
}

const PRESET_AMOUNTS = [5000, 10000, 25000, 50000]

function formatKoboNgn(koboStr?: string | null): string {
  const naira = Number(koboStr || 0) / 100
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(naira)
}

function formatLedgerDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function getLedgerVisuals(entry: CommerceWalletLedgerEntryDto): {
  kind: 'credit' | 'escrow' | 'settled'
  prefix: string
  badge: string
} {
  switch (entry.type) {
    case 'FUND_PAYSTACK':
      return { kind: 'credit', prefix: '+', badge: 'Wallet Funded' }
    case 'ESCROW_REFUND_TO_WALLET':
      return { kind: 'credit', prefix: '+', badge: 'Refunded to Wallet' }
    case 'ESCROW_LOCK_FROM_WALLET':
      return { kind: 'escrow', prefix: '', badge: 'Moved to Escrow' }
    case 'ESCROW_LOCK_FROM_PAYSTACK':
      return { kind: 'escrow', prefix: '', badge: 'Held in Escrow' }
    case 'ESCROW_RELEASE_TO_VENDOR':
      return { kind: 'settled', prefix: '', badge: 'Confirmed & Settled' }
    default:
      return { kind: 'settled', prefix: '', badge: 'Wallet Update' }
  }
}

export function CommerceWalletSheet({ isOpen, onClose }: CommerceWalletSheetProps) {
  const toast = useToast()
  const { data: wallet, isLoading } = useCommerceWallet(isOpen)
  const { data: voucherSummary } = useUserVoucher(isOpen)
  const initializeFunding = useInitializeCommerceWalletFunding()
  const verifyFunding = useVerifyCommerceWalletFunding()

  const orderVouchers = voucherSummary?.orderVouchers
  const orderVoucherItems = orderVouchers?.items || []
  const pooledVoucherNaira = voucherSummary?.wallet?.availableBalanceNaira ?? 0
  const hasAnyVouchers = (orderVouchers?.totalCount ?? 0) > 0 || pooledVoucherNaira > 0

  const [amountInput, setAmountInput] = useState<string>('10000')
  const [isFunding, setIsFunding] = useState(false)

  const numericAmount = Number(amountInput.replace(/[^0-9]/g, '')) || 0
  const availableKobo = wallet?.availableBalanceKobo || '0'
  const escrowKobo = wallet?.escrowBalanceKobo || '0'
  const lifetimeFundedKobo = wallet?.lifetimeFundedKobo || '0'
  const activeOrdersCount = wallet?.activeEscrowOrdersCount || 0
  const isFirstTopUp = !isLoading && Number(lifetimeFundedKobo) <= 0 && Number(availableKobo) <= 0
  const minFundingNaira = isFirstTopUp ? 10000 : 100
  const isBelowMinimum = numericAmount > 0 && numericAmount < minFundingNaira

  const handleFundWallet = async () => {
    if (numericAmount < minFundingNaira) {
      toast.error(
        isFirstTopUp
          ? 'Minimum first wallet top-up is ₦10,000. Top up at least ₦10,000 to unlock 3 × ₦5,000 vouchers.'
          : 'Minimum funding amount is ₦100',
      )
      return
    }

    setIsFunding(true)
    try {
      const init = await initializeFunding.mutateAsync({
        amountKobo: Math.round(numericAmount * 100),
      })

      if (init.accessCode) {
        const paidRef = await openPaystackInline(init.accessCode, numericAmount)
        const verifyRes = await verifyFunding.mutateAsync({ reference: paidRef || init.reference })
        if (verifyRes?.voucherPackAwarded) {
          toast.success(
            `₦${numericAmount.toLocaleString('en-NG')} added & 3 × ₦5,000 vouchers unlocked!`,
          )
        } else {
          toast.success(`₦${numericAmount.toLocaleString('en-NG')} added to your Shopping Wallet`)
        }
      } else if (init.authorizationUrl) {
        window.location.href = init.authorizationUrl
      }
    } catch (err: any) {
      if (err?.message !== 'Payment cancelled') {
        toast.error(err?.message || 'Unable to complete wallet funding')
      }
    } finally {
      setIsFunding(false)
    }
  }

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      title="Shopping Wallet"
      subtitle="Protected by Upward Escrow"
      maxWidth={480}
      panelClassName="commerce-wallet-sheet"
    >
      <div className="commerce-wallet">
        {/* 1. Unified Light Wallet Summary (No duplicate title, no nested box) */}
        <section className="commerce-wallet__summary" aria-label="Wallet balance summary">
          <div className="commerce-wallet__balance-block">
            <div className="commerce-wallet__top-row">
              <span className="commerce-wallet__sublabel">Available to spend</span>
              <span className="commerce-wallet__icon-badge" aria-hidden="true">
                <Wallet size={16} />
              </span>
            </div>

            <div className="commerce-wallet__balance">
              {isLoading ? '₦—' : formatKoboNgn(availableKobo)}
            </div>

            <p className="commerce-wallet__spend-note">
              For Upward Lifestyle, Services &amp; Market List.
            </p>
          </div>

          <div className="commerce-wallet__divider" aria-hidden="true" />

          <div className="commerce-wallet__escrow">
            <div className="commerce-wallet__escrow-header">
              <div className="commerce-wallet__escrow-heading">
                <ShieldCheck size={16} className="commerce-wallet__escrow-icon" aria-hidden="true" />
                <span className="commerce-wallet__escrow-title">Held in Escrow</span>
              </div>
              <span className="commerce-wallet__escrow-amount">
                {isLoading ? '₦—' : formatKoboNgn(escrowKobo)}
              </span>
            </div>

            <p className="commerce-wallet__escrow-desc">
              {activeOrdersCount > 0
                ? `${activeOrdersCount} active order${activeOrdersCount > 1 ? 's' : ''} protected until you confirm delivery.`
                : 'Order payments stay protected until you confirm delivery.'}
            </p>
          </div>
        </section>

        {/* 1b. Minimal Vouchers Summary inside Shopping Wallet */}
        {hasAnyVouchers && (
          <section
            aria-label="Upward vouchers"
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              background: 'rgba(182, 91, 55, 0.06)',
              border: '1px solid rgba(182, 91, 55, 0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Ticket size={15} color="var(--clay, #b65b37)" aria-hidden="true" />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                  Upward Vouchers
                </span>
              </div>
              {pooledVoucherNaira > 0 && (
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--clay, #b65b37)',
                  }}
                >
                  Wallet: ₦{pooledVoucherNaira.toLocaleString('en-NG')}
                </span>
              )}
            </div>

            {orderVouchers && orderVouchers.totalCount > 0 && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>
                    <strong style={{ color: 'var(--text)' }}>
                      {orderVouchers.availableCount} of {orderVouchers.totalCount}
                    </strong>{' '}
                    &times; ₦{orderVouchers.ticketAmountNaira.toLocaleString('en-NG')} order vouchers left
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Min ₦{orderVouchers.minOrderNaira.toLocaleString('en-NG')}/order
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {orderVoucherItems.map((ticket) => {
                    const isAvail = ticket.status === 'AVAILABLE'
                    const isReserved = ticket.status === 'RESERVED'
                    return (
                      <div
                        key={ticket.uuid}
                        style={{
                          padding: '7px 8px',
                          borderRadius: 10,
                          background: isAvail ? '#ffffff' : 'rgba(255, 255, 255, 0.55)',
                          border: isAvail
                            ? '1px solid rgba(182, 91, 55, 0.35)'
                            : '1px dashed var(--border-solid, #d6cfc7)',
                          opacity: isAvail || isReserved ? 1 : 0.6,
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: isAvail ? 'var(--clay, #b65b37)' : 'var(--text-secondary)' }}>
                          ₦{ticket.amountNaira.toLocaleString('en-NG')}
                        </div>
                        <div style={{ fontSize: 10, fontWeight: 600, marginTop: 1, color: isAvail ? '#047857' : isReserved ? '#b45309' : 'var(--text-muted)' }}>
                          {isAvail ? 'Available' : isReserved ? 'Reserved' : 'Used'}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* 2. Top Up Wallet */}
        <section className="commerce-wallet__section" aria-label="Top up wallet">
          <div className="commerce-wallet__section-header">
            <h4 className="commerce-wallet__section-title">Top Up Wallet</h4>
            <span className="commerce-wallet__provider-note">Bank transfer via Paystack</span>
          </div>

          {isFirstTopUp && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(182, 91, 55, 0.08)',
                border: '1px solid rgba(182, 91, 55, 0.22)',
                fontSize: 12.5,
                lineHeight: 1.45,
                color: '#7c2d12',
                marginBottom: 10,
              }}
            >
              <strong>First top-up bonus:</strong> Fund at least <strong>₦10,000</strong> on your
              first deposit to unlock <strong>3 &times; ₦5,000 vouchers</strong> for 3 separate
              eligible orders. Subsequent top-ups can be any amount.
            </div>
          )}

          <div className="commerce-wallet__chips" role="group" aria-label="Preset funding amounts">
            {PRESET_AMOUNTS.filter((preset) => preset >= minFundingNaira).map((preset) => (
              <button
                key={preset}
                type="button"
                className={`commerce-wallet__chip ${
                  numericAmount === preset ? 'commerce-wallet__chip--active' : ''
                }`}
                aria-pressed={numericAmount === preset}
                onClick={() => setAmountInput(String(preset))}
              >
                ₦{(preset / 1000).toFixed(0)}k
              </button>
            ))}
          </div>

          <div className="commerce-wallet__input-row">
            <span className="commerce-wallet__currency" aria-hidden="true">
              ₦
            </span>
            <input
              type="text"
              inputMode="numeric"
              className="commerce-wallet__input"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder={isFirstTopUp ? 'Minimum ₦10,000 for first top-up' : 'Enter custom amount'}
              aria-label="Wallet funding amount in Naira"
            />
          </div>

          {isBelowMinimum && (
            <p
              role="alert"
              style={{
                margin: '6px 0 0',
                fontSize: 12,
                fontWeight: 600,
                color: '#dc2626',
              }}
            >
              {isFirstTopUp
                ? 'Minimum first wallet top-up is ₦10,000 to unlock your 3 × ₦5,000 vouchers.'
                : 'Minimum funding amount is ₦100.'}
            </p>
          )}

          <button
            type="button"
            className="commerce-wallet__cta"
            onClick={handleFundWallet}
            disabled={isFunding || numericAmount < minFundingNaira}
          >
            {isFunding ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Plus size={16} />
                <span>
                  Fund {numericAmount >= minFundingNaira ? `₦${numericAmount.toLocaleString('en-NG')}` : 'Wallet'}
                </span>
              </>
            )}
          </button>
        </section>

        {/* 3. Subtle Escrow Notice */}
        <div className="commerce-wallet__notice" role="note">
          <Info size={15} className="commerce-wallet__notice-icon" aria-hidden="true" />
          <p className="commerce-wallet__notice-text">
            Every order payment stays visible in{' '}
            <strong>Held in Escrow</strong>{' '}
            until you confirm your delivered items. If you report an issue, that item&apos;s funds
            stay held for Upward review. Wallet funds are strictly for shopping on Upward and
            cannot be withdrawn.
          </p>
        </div>

        {/* 4. Money Movement */}
        <section className="commerce-wallet__timeline" aria-label="Money movement history">
          <h4 className="commerce-wallet__section-title">Money Movement</h4>

          {!wallet?.ledger || wallet.ledger.length === 0 ? (
            <div className="commerce-wallet__empty">
              <div className="commerce-wallet__empty-title">No wallet activity yet</div>
              <p className="commerce-wallet__empty-sub">
                Fund your wallet or place an order to track every naira in real time.
              </p>
            </div>
          ) : (
            <div className="commerce-wallet__ledger-list">
              {wallet.ledger.map((entry) => {
                const vis = getLedgerVisuals(entry)
                return (
                  <div key={entry.uuid} className="commerce-wallet__ledger-item">
                    <div className="commerce-wallet__ledger-left">
                      <div
                        className={`commerce-wallet__ledger-icon commerce-wallet__ledger-icon--${vis.kind}`}
                      >
                        {vis.kind === 'credit' ? (
                          <ArrowDownLeft size={15} />
                        ) : vis.kind === 'escrow' ? (
                          <Lock size={14} />
                        ) : (
                          <CheckCircle2 size={15} />
                        )}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="commerce-wallet__ledger-title">{entry.narration}</div>
                        <div className="commerce-wallet__ledger-meta">
                          {vis.badge} · {formatLedgerDate(entry.createdAt)}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`commerce-wallet__ledger-amount ${
                        vis.kind === 'credit'
                          ? 'commerce-wallet__ledger-amount--positive'
                          : 'commerce-wallet__ledger-amount--neutral'
                      }`}
                    >
                      {vis.prefix}
                      {formatKoboNgn(entry.amountKobo)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </BottomSheetModal>
  )
}
