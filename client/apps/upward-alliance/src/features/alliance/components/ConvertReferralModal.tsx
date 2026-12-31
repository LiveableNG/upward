'use client'

import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, Upload, FileText, X, Loader2 } from 'lucide-react'
import { Modal, FormSelect, useToast } from '@upward/ui'
import { useConvertAllianceReferral } from '../hooks/useAlliance'
import { uploadAllianceReferralReceipt } from '../services/allianceService'
import { AllianceReferral } from '../types/alliance.types'
import { request } from '@/lib/api-client'

interface ConvertReferralModalProps {
  isOpen: boolean
  onClose: () => void
  referral: AllianceReferral
}

const ALLOWED_RECEIPT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ConvertReferralModal({
  isOpen,
  onClose,
  referral,
}: ConvertReferralModalProps) {
  const toast = useToast()
  const convertMutation = useConvertAllianceReferral()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [sourceAmount, setSourceAmount] = useState<string>(
    referral.listing?.price ? String(referral.listing.price) : '0',
  )
  const [lockedCommission, setLockedCommission] = useState<number | null>(null)
  const [moveInDate, setMoveInDate] = useState<string>(() => new Date().toISOString().slice(0, 10))
  const [tenancyDurationMonths, setTenancyDurationMonths] = useState<string>('12')
  const [checkInDate, setCheckInDate] = useState<string>('')
  const [checkOutDate, setCheckOutDate] = useState<string>('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const listingIntent = referral.listing?.intent || 'RENT'
  const isShortlet = listingIntent === 'SHORTLET'
  const isSale = listingIntent === 'SALE'

  useEffect(() => {
    if (!isOpen || !referral?.uuid) return
    let active = true
    setReceiptFile(null)
    setFormError(null)
    setSourceAmount(
      referral.latestOffer?.totalPackageAmount
        ? String(referral.latestOffer.totalPackageAmount)
        : referral.listing?.price
          ? String(referral.listing.price)
          : '0',
    )
    setMoveInDate(new Date().toISOString().slice(0, 10))
    setTenancyDurationMonths('12')
    setCheckInDate(
      referral.latestOffer?.checkInDate
        ? String(referral.latestOffer.checkInDate).slice(0, 10)
        : '',
    )
    setCheckOutDate(
      referral.latestOffer?.checkOutDate
        ? String(referral.latestOffer.checkOutDate).slice(0, 10)
        : '',
    )

    request<{ data: { lockedCommissionAmount: number; lockedBaseRent: number } }>(
      `/pm/alliance/referrals/${referral.uuid}/offer-context`,
    )
      .then((res) => {
        if (!active) return
        setLockedCommission(res.data?.lockedCommissionAmount ?? 0)
        if (!referral.latestOffer?.totalPackageAmount && res.data?.lockedBaseRent) {
          setSourceAmount(String(res.data.lockedBaseRent))
        }
      })
      .catch(() => {
        if (active) setLockedCommission(0)
      })
    return () => {
      active = false
    }
  }, [isOpen, referral?.uuid, referral?.listing?.price, referral?.latestOffer?.totalPackageAmount])

  const numAmount = parseFloat(sourceAmount) || 0
  const isSubmitting = isUploadingReceipt || convertMutation.isPending
  const currency = referral.listing?.currency || 'NGN'

  const handleClose = () => {
    if (isSubmitting) return
    setFormError(null)
    setReceiptFile(null)
    onClose()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ALLOWED_RECEIPT_TYPES.includes(file.type)) {
      setFormError('Upload a PDF, JPG, PNG, or WEBP payment receipt.')
      return
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setFormError('Payment receipt must be 10MB or smaller.')
      return
    }

    setFormError(null)
    setReceiptFile(file)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (numAmount <= 0) {
      setFormError('Please enter a valid payment amount greater than 0.')
      return
    }

    let uploadedReceipt: {
      receiptUrl?: string
      receiptFileName?: string
      receiptFileType?: string
      receiptFileSize?: number
    } = {}

    try {
      if (receiptFile) {
        setIsUploadingReceipt(true)
        uploadedReceipt = await uploadAllianceReferralReceipt(referral.uuid, receiptFile)
        setIsUploadingReceipt(false)
      }

      // Omit commissionRate so the backend applies the exact locked policy
      // (0 for direct Principal leads, subAgentCommissionRate for sub-agents, coBrokerCommissionRate for external agents)
      await convertMutation.mutateAsync({
        uuid: referral.uuid,
        payload: {
          sourceAmount: numAmount,
          ...(isShortlet
            ? {
                checkInDate: checkInDate || undefined,
                checkOutDate: checkOutDate || undefined,
              }
            : isSale
              ? {}
              : {
                  moveInDate: moveInDate || undefined,
                  tenancyDurationMonths: Number(tenancyDurationMonths) || 12,
                }),
          ...uploadedReceipt,
        },
      })
      toast.success(
        isShortlet
          ? 'Booking confirmed. Listing remains open for other dates.'
          : isSale
            ? 'Offline payment confirmed. Purchase recorded and listing archived.'
            : 'Offline payment confirmed. Tenant onboarded and listing archived.',
      )
      setReceiptFile(null)
      onClose()
    } catch (err: any) {
      setIsUploadingReceipt(false)
      const message = err?.message || 'Failed to confirm deal conversion.'
      setFormError(message)
      toast.error(message)
    }
  }

  const formatPrice = (amount: number, curr: string = 'NGN') => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: curr === 'NGN' ? 'NGN' : curr,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const prospectContact = [referral.clientEmail, referral.clientPhone]
    .filter(Boolean)
    .join(' · ')

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Confirm Offline Payment"
      subtitle={referral.listing?.title}
      icon={CheckCircle2}
      maxWidth={500}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, width: '100%' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleClose}
            disabled={isSubmitting}
            style={{ height: 40, padding: '0 16px' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="convert-referral-form"
            className="btn btn--primary"
            disabled={isSubmitting}
            style={{
              height: 40,
              padding: '0 18px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {isSubmitting ? (
              <Loader2 size={15} className="alliance-settings__spin" />
            ) : (
              <CheckCircle2 size={15} />
            )}
            <span>
              {isUploadingReceipt
                ? 'Uploading receipt...'
                : convertMutation.isPending
                  ? 'Confirming...'
                  : 'Confirm & Close Deal'}
            </span>
          </button>
        </div>
      }
    >
      <form
        id="convert-referral-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
      >
        {/* Flat Prospect Row */}
        <div
          style={{
            paddingBottom: 14,
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
            {referral.clientName || 'Unnamed Prospect'}
          </div>
          {prospectContact && (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {prospectContact}
            </div>
          )}
          {lockedCommission !== null && lockedCommission > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
              Agent commission: {formatPrice(lockedCommission, currency)} · settled offline
            </div>
          )}
        </div>

        {formError && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#fef2f2',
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

        {/* Amount Received */}
        <div>
          <label
            style={{
              display: 'block',
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text)',
              marginBottom: 6,
            }}
          >
            Amount Received ({currency})
          </label>
          <input
            type="number"
            min={1}
            required
            value={sourceAmount}
            onChange={(e) => setSourceAmount(e.target.value)}
            disabled={isSubmitting}
            className="form-input"
            style={{ width: '100%' }}
          />
        </div>

        {/* Move-In Date + Tenancy Period (RENT) OR Stay Dates (SHORTLET) */}
        {isShortlet ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                Check-in Date
              </label>
              <input
                type="date"
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                disabled={isSubmitting}
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                Check-out Date
              </label>
              <input
                type="date"
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                disabled={isSubmitting}
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
          </div>
        ) : !isSale ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                Move-In Date
              </label>
              <input
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                disabled={isSubmitting}
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                Tenancy Period
              </label>
              <FormSelect
                portalOnDesktop
                value={tenancyDurationMonths}
                onChange={(val) => setTenancyDurationMonths(val)}
                options={[
                  { value: '6', label: '6 Months (Biannual)' },
                  { value: '12', label: '12 Months (Annual)' },
                  { value: '24', label: '24 Months (2 Years)' },
                ]}
              />
            </div>
          </div>
        ) : null}

        {/* Optional Payment Receipt Upload */}
        <div>
          <label
            style={{
              display: 'block',
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text)',
              marginBottom: 6,
            }}
          >
            Payment Receipt{' '}
            <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={isSubmitting}
            style={{ display: 'none' }}
          />

          {receiptFile ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <FileText size={16} color="var(--forest)" style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--text)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {receiptFile.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {formatFileSize(receiptFile.size)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptFile(null)}
                disabled={isSubmitting}
                aria-label="Remove receipt"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  padding: 4,
                  display: 'inline-flex',
                  flexShrink: 0,
                }}
              >
                <X size={15} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                border: '1px dashed var(--border)',
                background: 'var(--surface)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--text)',
                }}
              >
                <Upload size={15} color="var(--text-muted)" />
                <span>Upload payment receipt</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                PDF, JPG, or PNG · max 10MB
              </span>
            </button>
          )}
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 12,
            color: 'var(--text-muted)',
            lineHeight: 1.45,
          }}
        >
          {isShortlet
            ? 'Confirms booking payment and keeps this shortlet live for other dates.'
            : isSale
              ? 'Confirms purchase payment, records the buyer receipt, and archives this listing as sold.'
              : 'Confirms payment, adds the tenant to Upward PM, and archives this listing.'}
        </p>
      </form>
    </Modal>
  )
}
