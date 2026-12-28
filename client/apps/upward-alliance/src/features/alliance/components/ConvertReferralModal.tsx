'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, CheckCircle2, AlertCircle, ShieldCheck, Lock } from 'lucide-react'
import { useConvertAllianceReferral } from '../hooks/useAlliance'
import { AllianceReferral } from '../types/alliance.types'
import { useToast } from '@upward/ui'
import { request } from '@/lib/api-client'

interface ConvertReferralModalProps {
  isOpen: boolean
  onClose: () => void
  referral: AllianceReferral
}

export function ConvertReferralModal({
  isOpen,
  onClose,
  referral,
}: ConvertReferralModalProps) {
  const toast = useToast()
  const convertMutation = useConvertAllianceReferral()

  const [mounted, setMounted] = useState(false)
  const [sourceAmount, setSourceAmount] = useState<string>(
    referral.listing?.price ? String(referral.listing.price) : '0',
  )
  const [lockedCommission, setLockedCommission] = useState<number | null>(null)
  const [moveInDate, setMoveInDate] = useState<string>(() => new Date().toISOString().slice(0, 10))
  const [tenancyDurationMonths, setTenancyDurationMonths] = useState<string>('12')
  const [transactionReference, setTransactionReference] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen || !referral?.uuid) return
    let active = true
    request<{ data: { lockedCommissionAmount: number; lockedBaseRent: number } }>(
      `/pm/alliance/referrals/${referral.uuid}/offer-context`,
    )
      .then((res) => {
        if (!active) return
        setLockedCommission(res.data?.lockedCommissionAmount ?? 0)
        if (res.data?.lockedBaseRent) {
          setSourceAmount(String(res.data.lockedBaseRent))
        }
      })
      .catch(() => {
        if (active) setLockedCommission(0)
      })
    return () => {
      active = false
    }
  }, [isOpen, referral?.uuid])

  if (!isOpen || !mounted) return null

  const numAmount = parseFloat(sourceAmount) || 0

  const handleReset = () => {
    setFormError(null)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (numAmount <= 0) {
      setFormError('Please enter a valid payment amount greater than 0.')
      return
    }

    try {
      // Omit commissionRate so the backend applies the exact locked policy
      // (₦0 for direct Principal leads, subAgentCommissionRate for sub-agents, coBrokerCommissionRate for external agents)
      await convertMutation.mutateAsync({
        uuid: referral.uuid,
        payload: {
          sourceAmount: numAmount,
          moveInDate: moveInDate || undefined,
          tenancyDurationMonths: Number(tenancyDurationMonths) || 12,
          transactionReference: transactionReference.trim() || undefined,
          notes: notes.trim() || 'Offline payment confirmed by manager',
        },
      })
      toast.success('Offline payment confirmed. Tenant onboarded and listing archived.')
      handleReset()
    } catch (err: any) {
      const message = err.message || 'Failed to confirm deal conversion.'
      setFormError(message)
      toast.error(message)
    }
  }

  const formatPrice = (amount: number, currency: string = 'NGN') => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '16px',
      }}
      onClick={handleReset}
    >
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '500px',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.12)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '18px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'var(--forest-faint)',
                color: 'var(--forest)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                Confirm Offline Payment &amp; Close Deal
              </h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                Mark this lead as paid when the tenant settled outside Upward Pay
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Listing Summary */}
        <div
          style={{
            padding: '12px 20px',
            background: 'var(--bg)',
            borderBottom: '1px solid var(--border)',
            fontSize: 13,
          }}
        >
          <strong style={{ display: 'block' }}>{referral.listing?.title}</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Client: {referral.clientName}
          </span>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {formError && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Rent / Deal Amount Received ({referral.listing?.currency || 'NGN'})
            </label>
            <input
              type="number"
              min={1}
              required
              value={sourceAmount}
              onChange={(e) => setSourceAmount(e.target.value)}
              className="form-input"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Move-In Date
              </label>
              <input
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Tenancy Duration
              </label>
              <select
                value={tenancyDurationMonths}
                onChange={(e) => setTenancyDurationMonths(e.target.value)}
                className="form-input"
              >
                <option value="6">6 Months</option>
                <option value="12">12 Months</option>
                <option value="24">24 Months</option>
              </select>
            </div>
          </div>

          {/* Locked Commission Preview (0 for Direct Principal Lead, Fixed Fee for Agent Lead) */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--forest-faint)',
              border: '1px solid rgba(13, 107, 68, 0.18)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--forest)' }}>
              <Lock size={13} />
              <span>
                {lockedCommission === 0
                  ? 'Direct Lead (No Agent Commission)'
                  : 'Locked One-Time Agent Commission'}
              </span>
            </span>
            <strong style={{ color: 'var(--forest)' }}>
              {lockedCommission === null
                ? '...'
                : formatPrice(lockedCommission, referral.listing?.currency || 'NGN')}
            </strong>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Bank Transfer / Receipt Reference (optional)
            </label>
            <input
              type="text"
              value={transactionReference}
              onChange={(e) => setTransactionReference(e.target.value)}
              placeholder="e.g., NIP-2026-88412 or Cash Receipt #14"
              className="form-input"
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Paid via direct bank transfer, keys handed over"
              className="form-input"
            />
          </div>

          <div
            style={{
              fontSize: 11.5,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
              lineHeight: 1.45,
            }}
          >
            <ShieldCheck size={14} color="var(--forest)" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Confirming marks this deal Converted, onboards the tenant into Upward PM, archives the
              listing, and logs the agent commission for direct offline settlement.
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn--secondary" onClick={handleReset}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={convertMutation.isPending}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <CheckCircle2 size={15} />
              <span>
                {convertMutation.isPending ? 'Confirming...' : 'Confirm Payment & Close Deal'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
