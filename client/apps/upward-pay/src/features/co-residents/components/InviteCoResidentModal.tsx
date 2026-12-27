'use client'

import React, { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Check, Copy, Link2, Loader2, X } from 'lucide-react'
import { Modal } from '@/components/common/Modal'
import { useToast } from '@/components/common/Toast'
import { useInviteCoResident } from '../hooks/useCoResidents'
import '../styles/co-residents.css'

const inviteSchema = z
  .object({
    firstName: z.string().max(80).optional(),
    lastName: z.string().max(80).optional(),
    email: z.string().email('Enter a valid email address').optional().or(z.literal('')),
    phone: z.string().max(30).optional().or(z.literal('')),
    relationship: z.string().max(60).optional(),
    accessPreset: z.enum(['FULL', 'CUSTOM']),
    canPayRent: z.boolean(),
    canSaveRent: z.boolean(),
    canAccessComplaintsAndVisitors: z.boolean(),
    canAccessBillsAndDocuments: z.boolean(),
  })
  .refine((data) => Boolean(data.email?.trim() || data.phone?.trim()), {
    message: 'Enter an email address or phone number.',
    path: ['email'],
  })

type InviteFormValues = z.infer<typeof inviteSchema>

interface InviteCoResidentModalProps {
  isOpen: boolean
  onClose: () => void
  propertyUuid: string
}

export function InviteCoResidentModal({
  isOpen,
  onClose,
  propertyUuid,
}: InviteCoResidentModalProps) {
  const { success: toastSuccess, error: toastError } = useToast()
  const inviteMutation = useInviteCoResident(propertyUuid)
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null)
  const [createdExistingUser, setCreatedExistingUser] = useState(false)
  const [copied, setCopied] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      relationship: 'Roommate',
      accessPreset: 'FULL',
      canPayRent: true,
      canSaveRent: true,
      canAccessComplaintsAndVisitors: true,
      canAccessBillsAndDocuments: true,
    },
  })

  const accessPreset = useWatch({ control, name: 'accessPreset' })

  const handleClose = () => {
    setCreatedInviteUrl(null)
    setCreatedExistingUser(false)
    setCopied(false)
    reset()
    onClose()
  }

  const handleCopy = async () => {
    if (!createdInviteUrl) return
    try {
      await navigator.clipboard.writeText(createdInviteUrl)
      setCopied(true)
      toastSuccess('Invite link copied!')
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toastError('Could not copy link. Please copy it manually.')
    }
  }

  const onSubmit = async (values: InviteFormValues) => {
    try {
      const res = await inviteMutation.mutateAsync({
        firstName: values.firstName?.trim() || undefined,
        lastName: values.lastName?.trim() || undefined,
        email: values.email?.trim() || undefined,
        phone: values.phone?.trim() || undefined,
        relationship: values.relationship?.trim() || undefined,
        accessPreset: values.accessPreset,
        canPayRent: values.accessPreset === 'FULL' ? true : values.canPayRent,
        canSaveRent: values.accessPreset === 'FULL' ? true : values.canSaveRent,
        canAccessComplaintsAndVisitors:
          values.accessPreset === 'FULL' ? true : values.canAccessComplaintsAndVisitors,
        canAccessBillsAndDocuments:
          values.accessPreset === 'FULL' ? true : values.canAccessBillsAndDocuments,
      })
      setCreatedInviteUrl(res.inviteUrl)
      setCreatedExistingUser(res.existingUser)
      toastSuccess(
        res.existingUser
          ? 'Invitation sent to their Upward account!'
          : 'Invitation created! Share the invite link.',
      )
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || 'Failed to invite co-resident.'
      toastError(msg)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="md">
      <div style={{ padding: '20px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)' }}>
            {createdInviteUrl ? 'Invitation sent' : 'Invite a co-resident'}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: 4,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {createdInviteUrl ? (
          <div className="co-resident-invite__form">
            <p className="co-residents__subtitle" style={{ margin: 0 }}>
              {createdExistingUser
                ? 'This person already has an Upward account. They will see the invite banner on their dashboard and can approve it to join your unit.'
                : 'Share this link with your co-resident so they can sign up and connect to your unit.'}
            </p>
            <div className="co-resident-invite__link-box">
              <Link2 size={15} style={{ flexShrink: 0, color: 'var(--clay)' }} />
              <span className="co-resident-invite__link-text">{createdInviteUrl}</span>
              <button
                type="button"
                className="co-residents__btn co-residents__btn--secondary"
                onClick={handleCopy}
                style={{ padding: '6px 10px' }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <button
              type="button"
              className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
              onClick={handleClose}
            >
              Done
            </button>
          </div>
        ) : (
          <form className="co-resident-invite__form" onSubmit={handleSubmit(onSubmit)}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="co-resident-invite__field">
                <label className="co-resident-invite__label" htmlFor="co-res-first">
                  First name
                </label>
                <input
                  id="co-res-first"
                  className="co-resident-invite__input"
                  placeholder="Ada"
                  {...register('firstName')}
                />
              </div>
              <div className="co-resident-invite__field">
                <label className="co-resident-invite__label" htmlFor="co-res-last">
                  Last name
                </label>
                <input
                  id="co-res-last"
                  className="co-resident-invite__input"
                  placeholder="Okafor"
                  {...register('lastName')}
                />
              </div>
            </div>

            <div className="co-resident-invite__field">
              <label className="co-resident-invite__label" htmlFor="co-res-email">
                Email address
              </label>
              <input
                id="co-res-email"
                type="email"
                className={`co-resident-invite__input${errors.email ? ' co-resident-invite__input--error' : ''}`}
                placeholder="name@example.com"
                {...register('email')}
              />
              {errors.email ? (
                <span className="co-resident-invite__error">{errors.email.message}</span>
              ) : null}
            </div>

            <div className="co-resident-invite__field">
              <label className="co-resident-invite__label" htmlFor="co-res-phone">
                Phone number (optional)
              </label>
              <input
                id="co-res-phone"
                type="tel"
                className="co-resident-invite__input"
                placeholder="+2348012345678"
                {...register('phone')}
              />
            </div>

            <div className="co-resident-invite__field">
              <label className="co-resident-invite__label" htmlFor="co-res-rel">
                Relationship
              </label>
              <select
                id="co-res-rel"
                className="co-resident-invite__input"
                {...register('relationship')}
              >
                <option value="Spouse">Spouse / Partner</option>
                <option value="Roommate">Roommate / Flatmate</option>
                <option value="Family">Family member</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="co-resident-invite__field">
              <span className="co-resident-invite__label">Feature access</span>
              <div className="co-resident-invite__presets">
                <button
                  type="button"
                  className={`co-resident-invite__preset${accessPreset === 'FULL' ? ' co-resident-invite__preset--active' : ''}`}
                  onClick={() => setValue('accessPreset', 'FULL')}
                >
                  <span className="co-resident-invite__preset-title">Full access</span>
                  <span className="co-resident-invite__preset-desc">
                    All rent &amp; home features
                  </span>
                </button>
                <button
                  type="button"
                  className={`co-resident-invite__preset${accessPreset === 'CUSTOM' ? ' co-resident-invite__preset--active' : ''}`}
                  onClick={() => setValue('accessPreset', 'CUSTOM')}
                >
                  <span className="co-resident-invite__preset-title">Custom</span>
                  <span className="co-resident-invite__preset-desc">
                    Pick specific features
                  </span>
                </button>
              </div>
            </div>

            {accessPreset === 'CUSTOM' ? (
              <div className="co-resident-invite__toggles">
                <label className="co-resident-invite__toggle-row">
                  <span>Pay rent</span>
                  <input type="checkbox" {...register('canPayRent')} />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Save rent (same landlord at maturity)</span>
                  <input type="checkbox" {...register('canSaveRent')} />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Complaints &amp; visitor access</span>
                  <input type="checkbox" {...register('canAccessComplaintsAndVisitors')} />
                </label>
                <label className="co-resident-invite__toggle-row">
                  <span>Estate bills &amp; documents</span>
                  <input type="checkbox" {...register('canAccessBillsAndDocuments')} />
                </label>
              </div>
            ) : null}

            <p className="co-residents__subtitle" style={{ margin: 0, fontSize: '0.74rem' }}>
              Marketplace wallet, orders, and personal goals always stay separate.
            </p>

            <button
              type="submit"
              disabled={inviteMutation.isPending}
              className="co-residents__btn co-residents__btn--primary co-residents__btn--full"
            >
              {inviteMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
              <span>Send invitation</span>
            </button>
          </form>
        )}
      </div>
    </Modal>
  )
}
