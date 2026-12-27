'use client'

import Link from 'next/link'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Home,
  MapPin,
  PiggyBank,
} from 'lucide-react'
import type { MyHomeProperty } from '../hooks/useMyHome'
import { getRentInfo } from '../utils/rentInfo'
import type { TenancyAction, TenancyActionIcon } from '../utils/tenancyAction'

type Props = {
  property: MyHomeProperty
  properties: MyHomeProperty[]
  selectedUuid: string
  onSelectProperty: (uuid: string) => void
  action?: TenancyAction | null
}

function renderActionIcon(icon: TenancyActionIcon) {
  switch (icon) {
    case 'piggy-bank':
      return <PiggyBank size={16} aria-hidden />
    case 'credit-card':
      return <CreditCard size={16} aria-hidden />
    case 'check-circle':
      return <CheckCircle2 size={16} aria-hidden />
    case 'clock':
      return <Clock size={16} aria-hidden />
    case 'alert-circle':
      return <AlertCircle size={16} aria-hidden />
  }
}

export function TenancyCard({
  property,
  properties,
  selectedUuid,
  onSelectProperty,
  action,
}: Props) {
  const rentInfo = getRentInfo(property.rentStartDate, property.rentEndDate)
  const isLandlord = property.residentType === 'LANDLORD'
  const isCoResident = property.membershipRole === 'CO_RESIDENT'
  const managerName = property.managerDisplayName

  return (
    <section className="my-home-tenancy" aria-label="Tenancy details">
      <div className="my-home-tenancy__title-row">
        <h2 className="my-home-tenancy__title">
          {property.companyName || 'My home'}
        </h2>
        {isLandlord ? (
          <span className="my-home-tenancy__role-badge">Landlord</span>
        ) : isCoResident ? (
          <span className="my-home-tenancy__role-badge">Co-resident</span>
        ) : null}
      </div>

      {properties.length > 1 ? (
        <label className="my-home-tenancy__picker">
          <Building2 size={15} aria-hidden />
          <select
            aria-label="Select property"
            value={selectedUuid}
            onChange={(event) => onSelectProperty(event.target.value)}
          >
            {properties.map((item) => (
              <option key={item.uuid} value={item.uuid}>
                {item.unitName ? `${item.unitName} · ${item.label}` : item.label}
              </option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden />
        </label>
      ) : null}

      <div className="my-home-tenancy__unit">
        <Home size={15} aria-hidden />
        <span>{property.unitName || 'Your unit'}</span>
      </div>

      <div className="my-home-tenancy__address">
        <MapPin size={15} aria-hidden />
        <span>{property.label}</span>
      </div>

      {managerName || property.managerEmail ? (
        <div className="my-home-tenancy__manager">
          <p className="my-home-tenancy__manager-label">Manager info</p>
          {managerName ? <p className="my-home-tenancy__manager-name">{managerName}</p> : null}
          {property.managerEmail ? (
            <a className="my-home-tenancy__manager-email" href={`mailto:${property.managerEmail}`}>
              {property.managerEmail}
            </a>
          ) : null}
        </div>
      ) : null}

      {!isLandlord && rentInfo ? (
        <>
          <div className="my-home-tenancy__rent-divider" />
          <div className="my-home-tenancy__rent">
            <div className="my-home-tenancy__rent-left">
              <span className="my-home-tenancy__rent-label">Rent expires</span>
              <span className="my-home-tenancy__rent-date">{rentInfo.expiresOn}</span>
            </div>
            <span
              className={`my-home-tenancy__rent-remaining${rentInfo.expired ? ' my-home-tenancy__rent-remaining--expired' : ''}`}
            >
              {rentInfo.timeLeft}
            </span>
          </div>
          <div className="my-home-tenancy__rent-bar" aria-hidden>
            <span
              className="my-home-tenancy__rent-bar-fill"
              style={{ width: `${rentInfo.percentageTimeLeft}%` }}
            />
          </div>
        </>
      ) : null}

      {action ? (
        <Link
          href={action.href}
          className={`my-home-tenancy__action my-home-tenancy__action--${action.tone}`}
        >
          <span className="my-home-tenancy__action-icon">
            {renderActionIcon(action.icon)}
          </span>
          <span className="my-home-tenancy__action-body">
            <span className="my-home-tenancy__action-title">{action.title}</span>
            {action.subtitle ? (
              <span className="my-home-tenancy__action-subtitle">{action.subtitle}</span>
            ) : null}
            {typeof action.progressPct === 'number' ? (
              <span className="my-home-tenancy__action-bar" aria-hidden>
                <span
                  className="my-home-tenancy__action-bar-fill"
                  style={{ width: `${Math.min(100, Math.max(0, action.progressPct))}%` }}
                />
              </span>
            ) : null}
          </span>
          {action.ctaStyle === 'pill' ? (
            <span className="my-home-tenancy__action-pill">{action.ctaLabel}</span>
          ) : (
            <span className="my-home-tenancy__action-link">
              <span>{action.ctaLabel}</span>
              <ChevronRight size={14} aria-hidden />
            </span>
          )}
        </Link>
      ) : null}
    </section>
  )
}
