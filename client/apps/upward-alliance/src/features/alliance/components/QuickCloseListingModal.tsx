'use client'

import React, { useEffect, useState } from 'react'
import { CheckCircle2, User, UserPlus, ShieldCheck, AlertCircle } from 'lucide-react'
import { Modal, useToast } from '@upward/ui'
import { AllianceListing } from '../types/alliance.types'
import {
  useAllianceReferrals,
  useQuickCloseAllianceListing,
} from '../hooks/useAlliance'

interface QuickCloseListingModalProps {
  isOpen: boolean
  onClose: () => void
  listing: AllianceListing | null
  onClosed?: () => void
}

export function QuickCloseListingModal({
  isOpen,
  onClose,
  listing,
  onClosed,
}: QuickCloseListingModalProps) {
  const toast = useToast()
  const quickCloseMutation = useQuickCloseAllianceListing()

  const { data: leadsData, isLoading: loadingLeads } = useAllianceReferrals(
    isOpen && listing?.uuid
      ? { listingUuid: listing.uuid, status: 'ACTIVE', limit: 20 }
      : undefined,
  )

  const activeLeads = isOpen && listing?.uuid ? leadsData?.items || [] : []

  const [mode, setMode] = useState<'lead' | 'walkin'>('walkin')
  const [selectedReferralUuid, setSelectedReferralUuid] = useState<string>('')
  const [tenantName, setTenantName] = useState('')
  const [tenantPhone, setTenantPhone] = useState('')
  const [tenantEmail, setTenantEmail] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [tenancyDurationMonths, setTenancyDurationMonths] = useState('12')
  const [transactionReference, setTransactionReference] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !listing) return
    setAmountPaid(listing.price ? String(listing.price) : '')
    setMoveInDate(new Date().toISOString().slice(0, 10))
    setTenancyDurationMonths('12')
    setTransactionReference('')
    setNotes('')
    setTenantName('')
    setTenantPhone('')
    setTenantEmail('')
    setSelectedReferralUuid('')
    setFormError(null)
  }, [isOpen, listing?.uuid])

  useEffect(() => {
    if (!isOpen) return
    if (activeLeads.length > 0 && !selectedReferralUuid && mode === 'walkin') {
      setMode('lead')
      setSelectedReferralUuid(activeLeads[0]!.uuid)
    }
  }, [isOpen, activeLeads.length])

  if (!listing) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const parsedAmount = Number(amountPaid)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount paid greater than 0.')
      return
    }

    if (mode === 'lead') {
      if (!selectedReferralUuid) {
        setFormError('Select an interested lead or switch to walk-in tenant.')
        return
      }
    } else {
      if (!tenantName.trim()) {
        setFormError('Enter the tenant full name.')
        return
      }
      if (!tenantPhone.trim() && !tenantEmail.trim()) {
        setFormError('Enter a phone number or email address for the tenant.')
        return
      }
    }

    try {
      await quickCloseMutation.mutateAsync({
        listingUuid: listing.uuid,
        payload: {
          referralUuid: mode === 'lead' ? selectedReferralUuid : undefined,
          tenantName: mode === 'walkin' ? tenantName.trim() : undefined,
          tenantPhone: mode === 'walkin' ? tenantPhone.trim() || undefined : undefined,
          tenantEmail: mode === 'walkin' ? tenantEmail.trim() || undefined : undefined,
          amountPaid: parsedAmount,
          moveInDate: moveInDate || undefined,
          tenancyDurationMonths: Number(tenancyDurationMonths) || 12,
          transactionReference: transactionReference.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      })
      toast.success('Listing marked as rented. Deal closed and archived.')
      onClosed?.()
      onClose()
    } catch (err: any) {
      const msg = err?.message || 'Failed to mark listing as rented.'
      setFormError(msg)
      toast.error(msg)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Mark as Rented"
      subtitle={listing.title}
      icon={CheckCircle2}
      maxWidth={540}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, width: '100%' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={quickCloseMutation.isPending}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="quick-close-listing-form"
            className="btn btn--primary"
            disabled={quickCloseMutation.isPending}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <CheckCircle2 size={15} />
            <span>
              {quickCloseMutation.isPending
                ? 'Closing Deal...'
                : 'Mark as Rented & Close Deal'}
            </span>
          </button>
        </div>
      }
    >
      <form
        id="quick-close-listing-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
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
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{formError}</span>
          </div>
        )}

        {/* Tenant Source Switcher */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            onClick={() => setMode('lead')}
            disabled={activeLeads.length === 0 && !loadingLeads}
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              border:
                mode === 'lead'
                  ? '1.5px solid var(--forest)'
                  : '1px solid var(--border)',
              background: mode === 'lead' ? 'var(--forest-faint)' : 'var(--bg)',
              color: mode === 'lead' ? 'var(--forest)' : 'var(--text-secondary)',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: activeLeads.length === 0 ? 'not-allowed' : 'pointer',
              opacity: activeLeads.length === 0 && !loadingLeads ? 0.55 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <User size={14} />
            <span>Existing Lead ({activeLeads.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('walkin')}
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              border:
                mode === 'walkin'
                  ? '1.5px solid var(--forest)'
                  : '1px solid var(--border)',
              background: mode === 'walkin' ? 'var(--forest-faint)' : 'var(--bg)',
              color: mode === 'walkin' ? 'var(--forest)' : 'var(--text-secondary)',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <UserPlus size={14} />
            <span>Walk-in / WhatsApp</span>
          </button>
        </div>

        {/* Lead picker OR walk-in inputs */}
        {mode === 'lead' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
              Select the tenant who paid
            </label>
            {loadingLeads ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '8px 0' }}>
                Loading active leads...
              </div>
            ) : activeLeads.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '8px 0' }}>
                No active leads yet. Use Walk-in / WhatsApp to enter tenant details.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 170, overflowY: 'auto' }}>
                {activeLeads.map((lead) => {
                  const selected = selectedReferralUuid === lead.uuid
                  return (
                    <button
                      key={lead.uuid}
                      type="button"
                      onClick={() => setSelectedReferralUuid(lead.uuid)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: selected
                          ? '1.5px solid var(--forest)'
                          : '1px solid var(--border)',
                        background: selected ? 'var(--forest-faint)' : 'var(--surface)',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                          {lead.clientName || 'Unnamed Lead'}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {lead.referralSource
                            ? `${lead.referralSource.roleLabel}: ${lead.referralSource.name}`
                            : 'Active lead'}
                        </div>
                      </div>
                      {selected && <CheckCircle2 size={16} color="var(--forest)" style={{ flexShrink: 0 }} />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Tenant Full Name *
              </label>
              <input
                type="text"
                required
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="e.g. Chinedu Okafor"
                className="form-input"
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={tenantPhone}
                  onChange={(e) => setTenantPhone(e.target.value)}
                  placeholder="0801 234 5678"
                  className="form-input"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={tenantEmail}
                  onChange={(e) => setTenantEmail(e.target.value)}
                  placeholder="tenant@example.com"
                  className="form-input"
                />
              </div>
            </div>
          </div>
        )}

        {/* Payment & Move-In */}
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
            Amount Paid ({listing.currency || 'NGN'}) *
          </label>
          <input
            type="number"
            min={1}
            required
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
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

        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
            Transfer / Receipt Reference (optional)
          </label>
          <input
            type="text"
            value={transactionReference}
            onChange={(e) => setTransactionReference(e.target.value)}
            placeholder="e.g. NIP-2026-88412 or Cash Receipt #14"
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
            placeholder="e.g. Paid via bank transfer, keys handed over"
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
            This onboards the tenant to your Upward PM unit, archives the listing, and credits any referring agent in Commissions.
          </span>
        </div>
      </form>
    </Modal>
  )
}
