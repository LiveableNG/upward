'use client'

import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Home,
  Info,
  Landmark,
  MapPin,
  Plus,
  Users,
} from 'lucide-react'
import { PayPageShell } from '@/features/dashboard/components/payment/PayPageShell'
import { type UserProfile } from '@/features/auth/types'
import { api } from '@/lib/api'
import { formatCurrency } from '@/lib/utils'
import { setupAddPropertyEditPath, setupEditPropertyPath, SETUP_PATHS } from '../setupPaths'

type Property = NonNullable<UserProfile['properties']>[number] & {
  subaccount?: {
    accountNumber?: string
    bankName?: string
    businessName?: string
  }
}

interface PendingRequestItem {
  userPropertyId?: number
  userPropertyUuid?: string
  amountPaid?: number
  remainingBalance?: number
  status?: string
}

function formatPropertyAddress(prop: Property): string {
  const rawParts = [
    prop.location?.address || prop.address,
    prop.location?.area,
    prop.location?.state,
  ].filter((part): part is string => Boolean(part && part.trim()))

  const seen = new Set<string>()
  const uniqueSegments: string[] = []

  for (const part of rawParts) {
    for (const segment of part.split(',')) {
      const cleaned = segment.trim()
      if (!cleaned) continue
      const key = cleaned.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        uniqueSegments.push(cleaned)
      }
    }
  }

  return uniqueSegments.join(', ') || 'Address not set'
}

function formatManagerLabel(prop: Property): string {
  const company = prop.companyName || prop.company?.name
  if (company) return String(company)
  if (prop.managerName) return prop.managerName
  if (prop.manager?.firstName) {
    return [prop.manager.firstName, prop.manager.lastName].filter(Boolean).join(' ')
  }
  return ''
}

function formatShortDate(raw: string | undefined): string | null {
  if (!raw) return null
  const d = /^\d+$/.test(raw) ? new Date(parseInt(raw, 10)) : new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getPropertyTitleAndSubtitle(prop: Property, manager: string): {
  title: string
  subtitle: string | null
} {
  const companyName = (prop.companyName || prop.company?.name) as string | undefined
  const unitLabel = [prop.blockName, prop.unitName].filter(Boolean).join(' · ')
  const title = companyName || prop.location?.area || prop.address || 'Property'

  if (unitLabel) {
    return { title, subtitle: unitLabel }
  }
  if (manager && manager.toLowerCase() !== title.toLowerCase()) {
    return { title, subtitle: manager }
  }
  if (prop.rentAmount) {
    return { title, subtitle: `${formatCurrency(prop.rentAmount, 'NGN')}/yr` }
  }
  return { title, subtitle: null }
}

interface RentalPropertiesListViewProps {
  properties: Property[]
}

export function RentalPropertiesListView({ properties }: RentalPropertiesListViewProps) {
  const router = useRouter()

  const { data: pendingPayments } = useQuery({
    queryKey: ['pendingPayments'],
    queryFn: () => api.getPendingPayments().catch(() => []),
  })

  return (
    <PayPageShell
      title="Rental details"
      subtitle="View and manage your linked properties."
      showBack
      onBack={() => router.push(SETUP_PATHS.profile)}
    >
      <section className="pay-flow__section">
        <p className="pay-flow__section-label">Your properties</p>
        <div className="pay-flow__property-list">
          {properties.map((prop) => {
            const address = formatPropertyAddress(prop)
            const manager = formatManagerLabel(prop)
            const { title, subtitle } = getPropertyTitleAndSubtitle(prop, manager)

            const activeRequest = Array.isArray(pendingPayments)
              ? (pendingPayments as PendingRequestItem[]).find(
                  (p) => p.userPropertyId === prop.id || p.userPropertyUuid === prop.uuid,
                )
              : undefined

            const isLandlord = prop.residentType === 'LANDLORD'
            const isCoResident = prop.membershipRole === 'CO_RESIDENT'
            const isPartial = Boolean(
              !isLandlord &&
                prop.amountRemaining &&
                prop.amountRemaining > 0 &&
                prop.amountPaid &&
                prop.amountPaid > 0,
            )
            const totalRent = isLandlord
              ? 0
              : prop.rentAmount ||
                (prop.amountPaid ? prop.amountPaid + (prop.amountRemaining || 0) : 0)
            const amountPaid = prop.amountPaid || activeRequest?.amountPaid || 0
            const pctPaid =
              totalRent > 0 ? Math.min(100, Math.round((amountPaid / totalRent) * 100)) : 0

            const rawRemaining =
              activeRequest?.remainingBalance ??
              prop.amountRemaining ??
              (totalRent > 0 ? Math.max(0, totalRent - amountPaid) : 0)
            const remainingAmount = Math.max(0, rawRemaining)
            const showRenewalCard =
              !isLandlord &&
              remainingAmount > 0 &&
              pctPaid < 100 &&
              activeRequest?.status !== 'PAID' &&
              (isPartial || (Boolean(activeRequest) && activeRequest?.status !== 'PAID'))

            const isManagedOrLinked = Boolean(
              prop.isPlatformLinked ||
                prop.platformId ||
                prop.company?.platformId ||
                prop.pmId ||
                prop.pm ||
                prop.managerId ||
                prop.manager ||
                prop.managerName ||
                prop.companyName ||
                prop.isManaged,
            )

            const startLabel = formatShortDate(prop.rentStartDate)
            const endLabel = formatShortDate(prop.rentEndDate)
            const leaseLabel =
              startLabel && endLabel
                ? `${startLabel} – ${endLabel}`
                : endLabel
                  ? `Due ${endLabel}`
                  : null
            const leaseAndRent = isLandlord
              ? null
              : [
                  leaseLabel,
                  prop.rentAmount ? `${formatCurrency(prop.rentAmount, 'NGN')}/yr` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')

            const showSeparateManager = Boolean(
              manager && manager.toLowerCase() !== title.toLowerCase(),
            )

            const verifiedBank =
              prop.pmManualAccount ||
              (prop.isVerified && (prop.isManaged || prop.isPlatformLinked || prop.companyName)
                ? prop.manualAccount ||
                  (prop.subaccount?.accountNumber
                    ? {
                        bankName:
                          prop.subaccount.bankName || prop.subaccount.businessName || 'Bank',
                        accountNumber: prop.subaccount.accountNumber,
                      }
                    : null)
                : null)

            let footerStatus: {
              tone: 'verified' | 'pending' | 'muted'
              icon: 'bank' | 'clock' | 'info'
              label: string
            } | null = null

            if (verifiedBank) {
              footerStatus = {
                tone: 'verified',
                icon: 'bank',
                label: `${verifiedBank.bankName || 'Bank'} · ${verifiedBank.accountNumber}`,
              }
            } else if (isManagedOrLinked) {
              if (prop.manualAccount) {
                footerStatus = {
                  tone: 'pending',
                  icon: 'clock',
                  label: `${prop.manualAccount.bankName || 'Bank'} · ${prop.manualAccount.accountNumber}${prop.isVerified ? '' : ' · Pending'}`,
                }
              } else if (prop.isVerified) {
                footerStatus = {
                  tone: 'muted',
                  icon: 'info',
                  label: 'Payout account not added by manager yet',
                }
              } else {
                footerStatus = {
                  tone: 'pending',
                  icon: 'clock',
                  label: 'Waiting for manager confirmation',
                }
              }
            } else if (prop.manualAccount) {
              footerStatus = {
                tone: 'muted',
                icon: 'bank',
                label: `${prop.manualAccount.bankName || 'Bank'} · ${prop.manualAccount.accountNumber}`,
              }
            }

            return (
              <div
                key={prop.uuid || address}
                role="button"
                tabIndex={0}
                className="rental-prop-card"
                onClick={() => {
                  if (prop.uuid) {
                    router.push(
                      isCoResident
                        ? `/dashboard/co-residents?propertyUuid=${encodeURIComponent(prop.uuid)}`
                        : setupEditPropertyPath(prop.uuid),
                    )
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    if (prop.uuid) {
                      router.push(
                        isCoResident
                          ? `/dashboard/co-residents?propertyUuid=${encodeURIComponent(prop.uuid)}`
                          : setupEditPropertyPath(prop.uuid),
                      )
                    }
                  }
                }}
              >
                <div className="rental-prop-card__header">
                  <div className="rental-prop-card__icon">
                    <Home size={18} aria-hidden />
                  </div>
                  <div className="rental-prop-card__heading">
                    <div className="rental-prop-card__title">{title}</div>
                    {subtitle ? <div className="rental-prop-card__unit">{subtitle}</div> : null}
                  </div>
                  <div className="rental-prop-card__header-right">
                    {isLandlord ? (
                      <span className="rental-prop-card__badge rental-prop-card__badge--role">
                        Landlord
                      </span>
                    ) : isCoResident ? (
                      <span className="rental-prop-card__badge rental-prop-card__badge--role">
                        Co-resident
                      </span>
                    ) : null}
                    {prop.isVerified ? (
                      <span className="rental-prop-card__badge rental-prop-card__badge--verified">
                        <CheckCircle2 size={12} aria-hidden />
                        <span>Verified</span>
                      </span>
                    ) : isManagedOrLinked ? (
                      <span className="rental-prop-card__badge rental-prop-card__badge--pending">
                        <Clock size={12} aria-hidden />
                        <span>Pending</span>
                      </span>
                    ) : null}
                    <ChevronRight size={16} className="rental-prop-card__chevron" aria-hidden />
                  </div>
                </div>

                <div className="rental-prop-card__details">
                  <div className="rental-prop-card__detail">
                    <MapPin size={13} aria-hidden />
                    <span>{address}</span>
                  </div>
                  {showSeparateManager ? (
                    <div className="rental-prop-card__detail">
                      <Building2 size={13} aria-hidden />
                      <span>{manager}</span>
                    </div>
                  ) : null}
                  {leaseAndRent ? (
                    <div className="rental-prop-card__detail">
                      <Calendar size={13} aria-hidden />
                      <span>{leaseAndRent}</span>
                    </div>
                  ) : null}
                </div>

                {showRenewalCard ? (
                  <div
                    className="rental-prop-card__renewal"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      router.push('/dashboard/pay-rent')
                    }}
                  >
                    <div className="rental-prop-card__renewal-top">
                      <div className="rental-prop-card__renewal-label">
                        {amountPaid > 0 ? (
                          <Activity size={12} aria-hidden />
                        ) : (
                          <Clock size={12} aria-hidden />
                        )}
                        <span>
                          {amountPaid > 0 ? `Partial payment · ${pctPaid}%` : 'Rent payment due'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="rental-prop-card__renewal-btn"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          router.push('/dashboard/pay-rent')
                        }}
                      >
                        {amountPaid > 0 ? 'Pay balance' : 'Pay rent'}
                        <ArrowRight size={11} aria-hidden />
                      </button>
                    </div>
                    <div className="rental-prop-card__renewal-track">
                      <div
                        className="rental-prop-card__renewal-fill"
                        style={{ width: `${pctPaid}%` }}
                      />
                    </div>
                    <div className="rental-prop-card__renewal-meta">
                      <span>
                        Paid <strong>{formatCurrency(amountPaid)}</strong>
                      </span>
                      <span>
                        <strong>{formatCurrency(remainingAmount)}</strong>{' '}
                        {amountPaid > 0 ? 'left' : 'due'}
                      </span>
                    </div>
                  </div>
                ) : null}

                {footerStatus ? (
                  <div className="rental-prop-card__footer">
                    <div
                      className={`rental-prop-card__status rental-prop-card__status--${footerStatus.tone}`}
                    >
                      {footerStatus.icon === 'bank' ? (
                        <Landmark size={13} aria-hidden />
                      ) : footerStatus.icon === 'clock' ? (
                        <Clock size={13} aria-hidden />
                      ) : (
                        <Info size={13} aria-hidden />
                      )}
                      <span>{footerStatus.label}</span>
                    </div>
                    {prop.uuid ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          router.push(
                            `/dashboard/co-residents?propertyUuid=${encodeURIComponent(prop.uuid!)}`,
                          )
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          marginLeft: 'auto',
                          background: 'transparent',
                          border: '1px solid var(--border, #d6cfc7)',
                          borderRadius: 999,
                          padding: '4px 10px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: 'var(--clay, #c2501f)',
                          cursor: 'pointer',
                        }}
                      >
                        <Users size={12} aria-hidden />
                        <span>
                          {prop.membershipRole === 'CO_RESIDENT'
                            ? 'Co-resident'
                            : 'Co-residents'}
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : prop.uuid ? (
                  <div className="rental-prop-card__footer">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        router.push(
                          `/dashboard/co-residents?propertyUuid=${encodeURIComponent(prop.uuid!)}`,
                        )
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        background: 'transparent',
                        border: '1px solid var(--border, #d6cfc7)',
                        borderRadius: 999,
                        padding: '4px 10px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: 'var(--clay, #c2501f)',
                        cursor: 'pointer',
                      }}
                    >
                      <Users size={12} aria-hidden />
                      <span>
                        {prop.membershipRole === 'CO_RESIDENT'
                          ? `Co-resident${prop.mainResidentName ? ` of ${prop.mainResidentName}` : ''}`
                          : 'Manage co-residents'}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}

          <button
            type="button"
            className="pay-flow__card pay-flow__card--dashed"
            onClick={() => router.push(setupAddPropertyEditPath())}
          >
            <div className="pay-flow__card-icon pay-flow__card-icon--soft">
              <Plus size={20} />
            </div>
            <div className="pay-flow__card-body">
              <div className="pay-flow__card-title">Add property</div>
              <div className="pay-flow__card-meta pay-flow__card-meta--muted">
                Link another rental to your profile
              </div>
            </div>
            <span className="pay-flow__card-trailing">
              <ChevronRight size={18} />
            </span>
          </button>
        </div>
      </section>
    </PayPageShell>
  )
}
