'use client'

import React, { useState } from 'react'
import {
  Share2,
  CheckCircle2,
  Copy,
  Check,
  User,
  Mail,
  Phone,
  FileText,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  MessageCircle,
} from 'lucide-react'
import { Modal, useToast } from '@upward/ui'
import Link from 'next/link'
import { useAllianceProfile, useCreateAllianceReferral } from '../hooks/useAlliance'
import { AllianceReferral } from '../types/alliance.types'
import {
  buildQuickReferralUrl,
  buildWhatsAppShareUrl,
  copyReferralUrl,
} from '../utils/referralLink'

interface ShareReferralModalProps {
  isOpen: boolean
  onClose: () => void
  listingUuid: string
  listingTitle: string
  listingPrice?: number
  listingCurrency?: string
  listingLocation?: string
}

export function ShareReferralModal({
  isOpen,
  onClose,
  listingUuid,
  listingTitle,
  listingPrice,
  listingCurrency = 'NGN',
  listingLocation,
}: ShareReferralModalProps) {
  const toast = useToast()
  const { data: profile } = useAllianceProfile()
  const createReferralMutation = useCreateAllianceReferral()

  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientNotes, setClientNotes] = useState('')
  const [createdReferral, setCreatedReferral] = useState<AllianceReferral | null>(null)
  const [isCopied, setIsCopied] = useState(false)
  const [isQuickCopied, setIsQuickCopied] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const handleReset = () => {
    setClientName('')
    setClientEmail('')
    setClientPhone('')
    setClientNotes('')
    setCreatedReferral(null)
    setFormError(null)
    setIsCopied(false)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const trimmedEmail = clientEmail.trim()
    const trimmedPhone = clientPhone.trim()

    if (!trimmedEmail && !trimmedPhone) {
      setFormError('Please provide at least a client email or phone number.')
      return
    }

    try {
      const res = await createReferralMutation.mutateAsync({
        listingUuid,
        payload: {
          clientName: clientName.trim() || undefined,
          clientEmail: trimmedEmail || undefined,
          clientPhone: trimmedPhone || undefined,
          notes: clientNotes.trim() || undefined,
        },
      })
      setCreatedReferral(res)
      toast.success('Referral created successfully!')
    } catch (err: any) {
      const message = err.message || 'Failed to create referral.'
      setFormError(message)
      toast.error(message)
    }
  }

  const handleCopyLink = async () => {
    const token =
      createdReferral?.shareToken ||
      createdReferral?.referralToken ||
      (createdReferral as any)?.token ||
      createdReferral?.uuid

    if (!createdReferral?.shareUrl && !token) return
    const payBaseUrl = (
      process.env.NEXT_PUBLIC_UPWARD_PAY_URL || 'https://upward.goodtenants.io'
    ).replace(/\/+$/, '')
    const url = createdReferral?.shareUrl || `${payBaseUrl}/alliance/ref/${token}`

    try {
      await navigator.clipboard.writeText(url)
      setIsCopied(true)
      toast.success('Referral link copied to clipboard')
      setTimeout(() => setIsCopied(false), 2500)
    } catch {
      toast.error('Failed to copy link to clipboard')
    }
  }

  const formatPrice = (amount?: number, currency: string = 'NGN') => {
    if (!amount) return ''
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency === 'NGN' ? 'NGN' : currency,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleReset}
      title={createdReferral ? 'Referral Link Ready' : 'Refer Client / Share Listing'}
      subtitle={
        createdReferral
          ? 'Share this unique link with your prospective client'
          : 'You own the referral relationship and future commission attribution'
      }
      icon={Share2}
      maxWidth={520}
      footer={
        createdReferral ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
            }}
          >
            <Link
              href="/referrals"
              className="btn btn--secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                textDecoration: 'none',
              }}
              onClick={handleReset}
            >
              <ExternalLink size={14} />
              <span>View in Lead Pipeline</span>
            </Link>
            <button type="button" onClick={handleReset} className="btn btn--primary" style={{ height: 36 }}>
              Done
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, width: '100%' }}>
            <button
              type="button"
              onClick={handleReset}
              className="btn btn--secondary"
              disabled={createReferralMutation.isPending}
              style={{ height: 38, padding: '0 16px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="share-referral-form"
              className="btn btn--primary"
              disabled={createReferralMutation.isPending}
              style={{
                height: 38,
                padding: '0 20px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Share2 size={16} />
              <span>
                {createReferralMutation.isPending
                  ? 'Generating Referral...'
                  : 'Create Referral Link'}
              </span>
            </button>
          </div>
        )
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Listing Snippet */}
        <div
          style={{
            padding: '10px 0 12px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            fontSize: 13,
          }}
        >
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <div style={{ fontWeight: 600, color: 'var(--text)' }}>{listingTitle}</div>
            {listingLocation && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{listingLocation}</div>
            )}
          </div>
          {listingPrice !== undefined && (
            <div style={{ fontWeight: 700, color: 'var(--forest)', whiteSpace: 'nowrap' }}>
              {formatPrice(listingPrice, listingCurrency)}
            </div>
          )}
        </div>

        {createdReferral ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                padding: 16,
                background: 'rgba(22, 101, 52, 0.08)',
                border: '1px solid rgba(22, 101, 52, 0.2)',
                borderRadius: 12,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
              }}
            >
              <CheckCircle2 size={22} color="var(--forest)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--forest)' }}>
                  Referral Active &amp; Attributed
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.4 }}>
                  {createdReferral.matchedUser ? (
                    <span>
                      Client was matched to registered Upward user{' '}
                      <strong>
                        {createdReferral.matchedUser.firstName || createdReferral.matchedUser.email}
                      </strong>
                      .
                    </span>
                  ) : (
                    <span>
                      Client recorded as an external prospect. Exclusivity secured for this listing.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Share URL Box */}
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginBottom: 6,
                }}
              >
                Client Referral Link
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  readOnly
                  value={
                    createdReferral.shareUrl ||
                    `${(process.env.NEXT_PUBLIC_UPWARD_PAY_URL || 'https://upward.goodtenants.io').replace(/\/+$/, '')}/alliance/ref/${
                      createdReferral.shareToken ||
                      createdReferral.referralToken ||
                      (createdReferral as any).token ||
                      createdReferral.uuid ||
                      ''
                    }`
                  }
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    fontSize: 12,
                    fontFamily: 'monospace',
                  }}
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="btn btn--primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '0 14px',
                    fontSize: 13,
                    fontWeight: 600,
                    height: 40,
                  }}
                >
                  {isCopied ? <Check size={16} /> : <Copy size={16} />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            id="share-referral-form"
            onSubmit={handleSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--forest-faint)',
                border: '1px solid rgba(22, 101, 52, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--forest)' }}>
                Quick share without entering client details
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={async () => {
                    const url = buildQuickReferralUrl(listingUuid, profile?.uuid)
                    const ok = await copyReferralUrl(url)
                    if (ok) {
                      setIsQuickCopied(true)
                      toast.success(
                        'Referral link copied. Share it on WhatsApp or with your client.',
                      )
                      setTimeout(() => setIsQuickCopied(false), 2500)
                    } else {
                      toast.error('Failed to copy link')
                    }
                  }}
                  className="btn btn--primary"
                  style={{
                    flex: 1,
                    height: 36,
                    fontSize: 12.5,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  {isQuickCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{isQuickCopied ? 'Copied' : 'Copy Referral Link'}</span>
                </button>
                <a
                  href={buildWhatsAppShareUrl({
                    title: listingTitle,
                    priceLabel: listingPrice ? formatPrice(listingPrice, listingCurrency) : undefined,
                    location: listingLocation,
                    url: buildQuickReferralUrl(listingUuid, profile?.uuid),
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary"
                  style={{
                    height: 36,
                    padding: '0 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: '#15803d',
                    textDecoration: 'none',
                  }}
                >
                  <MessageCircle size={14} />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-muted)',
                textAlign: 'center',
                margin: '-4px 0',
              }}
            >
              Or log a specific client below to pre-register them
            </div>

            {formError && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  color: 'var(--danger)',
                  fontSize: 13,
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                <User size={14} color="var(--text-muted)" />
                Client / Prospect Name
              </label>
              <input
                type="text"
                placeholder="e.g. John Okon"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: 13,
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--text)',
                    marginBottom: 6,
                  }}
                >
                  <Mail size={14} color="var(--text-muted)" />
                  Client Email
                </label>
                <input
                  type="email"
                  placeholder="client@example.com"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    fontSize: 13,
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--text)',
                    marginBottom: 6,
                  }}
                >
                  <Phone size={14} color="var(--text-muted)" />
                  Client Phone
                </label>
                <input
                  type="tel"
                  placeholder="08012345678"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    fontSize: 13,
                  }}
                />
              </div>
            </div>

            <div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                <FileText size={14} color="var(--text-muted)" />
                Private Client Notes{' '}
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                  (visible only to you)
                </span>
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Relocating next month, budget is flexible"
                value={clientNotes}
                onChange={(e) => setClientNotes(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: 13,
                  resize: 'vertical',
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(22, 101, 52, 0.05)',
                border: '1px solid rgba(22, 101, 52, 0.15)',
                fontSize: 11,
                color: 'var(--text-secondary)',
              }}
            >
              <ShieldCheck size={16} color="var(--forest)" style={{ flexShrink: 0 }} />
              <span>
                By creating this referral, you secure exclusivity for this client on this listing.
                The listing owner does not receive your client&apos;s contact info.
              </span>
            </div>
          </form>
        )}
      </div>
    </Modal>
  )
}
