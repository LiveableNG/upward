'use client'

import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Landmark, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import type { WithdrawalDestinationBankPayload } from '../services/savingsService'

interface PayoutBankSelectorCardProps {
  disabled?: boolean
  onChange: (bank: WithdrawalDestinationBankPayload | null) => void
}

export function PayoutBankSelectorCard({
  disabled = false,
  onChange,
}: PayoutBankSelectorCardProps) {
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([])
  const [loadingBanks, setLoadingBanks] = useState(true)
  const [bankCode, setBankCode] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const reqRef = useRef(0)

  useEffect(() => {
    let active = true
    api
      .getBanks()
      .then((list) => {
        if (active && Array.isArray(list)) setBanks(list)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBanks(false)
      })
    return () => {
      active = false
    }
  }, [])

  const resolveBank = async (cleanAcct: string, selectedCode: string, selectedName: string) => {
    if (cleanAcct.length !== 10 || !selectedCode) {
      onChange(null)
      return
    }
    const reqId = ++reqRef.current
    setResolving(true)
    setResolveError(null)
    onChange(null)
    try {
      const res = await api.resolveAccount(cleanAcct, selectedCode)
      if (reqId !== reqRef.current) return
      if (res?.accountName) {
        setAccountName(res.accountName)
        onChange({
          destination_bank_code: selectedCode,
          destination_bank_name: selectedName || 'Commercial Bank',
          destination_account_number: cleanAcct,
          destination_account_name: res.accountName,
        })
      } else {
        setAccountName('')
        setResolveError('Could not verify this account number. Check your bank and account.')
      }
    } catch {
      if (reqId !== reqRef.current) return
      setAccountName('')
      setResolveError('Could not verify this account number. Check your bank and account.')
    } finally {
      if (reqId === reqRef.current) setResolving(false)
    }
  }

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 'var(--radius-md, 10px)',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Landmark size={16} color="var(--clay)" style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text)' }}>
            Personal Payout Bank Account
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Must belong to you (matches your verified BVN name).
          </div>
        </div>
      </div>

      <div className="rent-calculator__field">
        <label className="rent-calculator__label">Bank</label>
        <select
          className="rent-calculator__input rent-calculator__input--no-prefix"
          disabled={disabled || loadingBanks}
          value={bankCode}
          onChange={(e) => {
            const code = e.target.value
            const matched = banks.find((b) => b.code === code)
            const name = matched?.name || ''
            setBankCode(code)
            setBankName(name)
            setAccountName('')
            setResolveError(null)
            if (code && accountNumber.length === 10) {
              void resolveBank(accountNumber, code, name)
            } else {
              onChange(null)
            }
          }}
        >
          <option value="">{loadingBanks ? 'Loading Nigerian banks...' : 'Select your bank...'}</option>
          {banks.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="rent-calculator__field">
        <label className="rent-calculator__label">10-Digit Account Number</label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          placeholder="e.g. 0123456789"
          className="rent-calculator__input rent-calculator__input--no-prefix"
          disabled={disabled}
          value={accountNumber}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, '').slice(0, 10)
            setAccountNumber(clean)
            setAccountName('')
            setResolveError(null)
            if (clean.length === 10 && bankCode) {
              void resolveBank(clean, bankCode, bankName)
            } else {
              onChange(null)
            }
          }}
        />
      </div>

      {resolving ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
          }}
        >
          <Loader2 size={14} className="animate-spin" />
          <span>Verifying account name...</span>
        </div>
      ) : accountName ? (
        <div className="arm-kyc-form__verified-pill">
          <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
          <span>{accountName}</span>
        </div>
      ) : resolveError ? (
        <span className="arm-kyc-form__field-error">{resolveError}</span>
      ) : null}
    </div>
  )
}
