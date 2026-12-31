'use client'

import React, { useMemo, useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Save, AlertCircle, Building2 } from 'lucide-react'
import { FormSelect, useToast } from '@upward/ui'
import { useAllianceListing, useUpdateAllianceListing } from '@/features/alliance/hooks/useAlliance'
import { ListingSharingCommissionSection } from '@/features/alliance/components/ListingSharingCommissionSection'
import {
  AllianceDocumentTemplateOption,
  ListingPackageFeesSection,
} from '@/features/alliance/components/ListingPackageFeesSection'
import { ShortletDetailsFields } from '@/features/alliance/components/ShortletDetailsFields'
import type { ShortletCancellationPolicy } from '@upward/client-shared'
import { ListingMediaManager } from '@/features/alliance/components/ListingMediaManager'
import {
  AllianceListingIntent,
  AllianceListingPackageFee,
} from '@/features/alliance/types/alliance.types'
import { request } from '@/lib/api-client'

const PROPERTY_TYPE_SUGGESTIONS = [
  'Apartment',
  'Duplex',
  'Terrace',
  'Semi-Detached',
  'Detached House',
  'Studio',
  'Penthouse',
  'Bungalow',
  'Mini Flat',
  'Commercial Space',
]

export default function EditAllianceListingPage() {
  const params = useParams()
  const router = useRouter()
  const toast = useToast()
  const uuid = params?.uuid as string

  const { data: listing, isLoading: loadingListing, error: listingError } = useAllianceListing(uuid)
  const updateMutation = useUpdateAllianceListing()
  const [documentTemplates, setDocumentTemplates] = useState<AllianceDocumentTemplateOption[]>([])
  const [isApprovedSubAgent, setIsApprovedSubAgent] = useState(false)
  const [settingsTab, setSettingsTab] = useState<'commissions' | 'package'>('commissions')

  useEffect(() => {
    let active = true
    request<{
      data: {
        policy?: { isApprovedSubAgent?: boolean }
        documentTemplates?: AllianceDocumentTemplateOption[]
      }
    }>('/pm/alliance/composer-context')
      .then((res) => {
        if (!active) return
        if (Array.isArray(res.data?.documentTemplates)) {
          setDocumentTemplates(res.data.documentTemplates)
        }
        setIsApprovedSubAgent(Boolean(res.data?.policy?.isApprovedSubAgent))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [intent, setIntent] = useState<AllianceListingIntent>('RENT')
  const [visibility, setVisibility] = useState<'ALLIANCE' | 'PRIVATE'>('ALLIANCE')
  const [price, setPrice] = useState<string>('')
  const [currency, setCurrency] = useState('NGN')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [country, setCountry] = useState('Nigeria')
  const [propertyType, setPropertyType] = useState('')
  const [bedrooms, setBedrooms] = useState('')
  const [bathrooms, setBathrooms] = useState('')
  const [coBrokerCommissionRate, setCoBrokerCommissionRate] = useState('')
  const [subAgentCommissionRate, setSubAgentCommissionRate] = useState('0')
  const [packageFees, setPackageFees] = useState<AllianceListingPackageFee[]>([])
  const [documentTemplateId, setDocumentTemplateId] = useState<number | null>(null)
  const [shortletMinNights, setShortletMinNights] = useState('1')
  const [shortletMaxGuests, setShortletMaxGuests] = useState('2')
  const [shortletCheckInTime, setShortletCheckInTime] = useState('2:00 PM')
  const [shortletCheckOutTime, setShortletCheckOutTime] = useState('12:00 PM')
  const [shortletHouseRules, setShortletHouseRules] = useState('')
  const [shortletRequireHostApproval, setShortletRequireHostApproval] = useState(false)
  const [shortletAmenities, setShortletAmenities] = useState<string[]>([])
  const [shortletCancellationPolicy, setShortletCancellationPolicy] =
    useState<ShortletCancellationPolicy>('FLEXIBLE')
  const [shortletCautionRefundNote, setShortletCautionRefundNote] = useState('')
  const [titleDocumentType, setTitleDocumentType] = useState('')

  useEffect(() => {
    if (!listing) return
    setTitle(listing.title || '')
    setDescription(listing.description || '')
    setIntent(listing.intent || 'RENT')
    setVisibility(listing.visibility || 'ALLIANCE')
    setPrice(listing.price ? String(listing.price) : '')
    setCurrency(listing.currency || 'NGN')
    setAddress(listing.address || '')
    setCity(listing.city || '')
    setStateName(listing.state || '')
    setCountry(listing.country || 'Nigeria')
    setPropertyType(listing.propertyType || '')
    setBedrooms(listing.bedrooms != null ? String(listing.bedrooms) : '')
    setBathrooms(listing.bathrooms != null ? String(listing.bathrooms) : '')
    setCoBrokerCommissionRate(
      listing.coBrokerCommissionRate != null ? String(listing.coBrokerCommissionRate) : '',
    )
    setSubAgentCommissionRate(
      listing.subAgentCommissionRate != null ? String(listing.subAgentCommissionRate) : '0',
    )
    setPackageFees(Array.isArray(listing.packageFees) ? listing.packageFees : [])
    setDocumentTemplateId(listing.documentTemplateId ?? null)
    setShortletMinNights(String(listing.shortletConfig?.minNights ?? 1))
    setShortletMaxGuests(String(listing.shortletConfig?.maxGuests ?? 2))
    setShortletCheckInTime(listing.shortletConfig?.checkInTime || '2:00 PM')
    setShortletCheckOutTime(listing.shortletConfig?.checkOutTime || '12:00 PM')
    setShortletHouseRules(listing.shortletConfig?.houseRules || '')
    setShortletRequireHostApproval(Boolean(listing.shortletConfig?.requireHostApproval === true))
    setShortletAmenities(
      Array.isArray(listing.shortletConfig?.amenities) ? listing.shortletConfig.amenities : [],
    )
    setShortletCancellationPolicy(listing.shortletConfig?.cancellationPolicy || 'FLEXIBLE')
    setShortletCautionRefundNote(listing.shortletConfig?.cautionRefundNote || '')
    setTitleDocumentType(listing.titleDocumentType || '')
  }, [listing])

  const propertyTypeOptions = useMemo(() => {
    const base = PROPERTY_TYPE_SUGGESTIONS.map((item) => ({ value: item, label: item }))
    if (propertyType && !PROPERTY_TYPE_SUGGESTIONS.includes(propertyType)) {
      return [{ value: propertyType, label: propertyType }, ...base]
    }
    return base
  }, [propertyType])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!title.trim()) {
      toast.error('Listing title is required.')
      return
    }

    const numericPrice = Math.max(0, Number(price) || 0)

    try {
      await updateMutation.mutateAsync({
        uuid,
        payload: {
          title: title.trim(),
          description: description.trim() || undefined,
          intent,
          visibility,
          price: numericPrice,
          currency,
          address: address.trim() || undefined,
          city: city.trim() || undefined,
          state: stateName.trim() || undefined,
          country: country.trim() || undefined,
          propertyType: propertyType.trim() || undefined,
          bedrooms: bedrooms.trim() !== '' ? Number(bedrooms) : undefined,
          bathrooms: bathrooms.trim() !== '' ? Number(bathrooms) : undefined,
          coBrokerCommissionType: 'FIXED',
          coBrokerCommissionRate:
            visibility === 'ALLIANCE' && coBrokerCommissionRate.trim() !== ''
              ? Number(coBrokerCommissionRate)
              : undefined,
          subAgentCommissionRate:
            subAgentCommissionRate.trim() !== '' ? Number(subAgentCommissionRate) : 0,
          includeCommissionInTotal: false,
          packageFees: packageFees.filter(
            (f) => f.label.trim().length > 0 && Number(f.amount) > 0,
          ),
          documentTemplateId: documentTemplateId ?? null,
          shortletConfig:
            intent === 'SHORTLET'
              ? {
                  minNights: Math.max(1, Number(shortletMinNights) || 1),
                  maxGuests: Math.max(1, Number(shortletMaxGuests) || 2),
                  checkInTime: shortletCheckInTime.trim() || '2:00 PM',
                  checkOutTime: shortletCheckOutTime.trim() || '12:00 PM',
                  houseRules: shortletHouseRules.trim() || null,
                  requireHostApproval: shortletRequireHostApproval,
                  amenities: shortletAmenities,
                  cancellationPolicy: shortletCancellationPolicy,
                  cautionRefundNote: shortletCautionRefundNote.trim() || null,
                }
              : null,
          titleDocumentType: intent === 'SALE' ? titleDocumentType.trim() || null : null,
        },
      })

      toast.success('Listing updated successfully!')
      router.push(`/listings/${uuid}`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update listing')
    }
  }

  if (loadingListing) {
    return (
      <div className="alliance-page-shell" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <div className="loader" style={{ margin: '0 auto 16px auto' }} />
        <p style={{ color: 'var(--text-muted)' }}>Loading listing details...</p>
      </div>
    )
  }

  if (listingError || !listing) {
    return (
      <div className="alliance-page-shell">
        <div className="alliance-gate-card">
          <div className="alliance-gate-card__icon-wrap" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            <AlertCircle size={28} />
          </div>
          <h2 className="alliance-gate-card__title">Listing Not Found</h2>
          <p className="alliance-gate-card__desc">
            The requested listing could not be found or has been removed.
          </p>
          <Link href="/listings" className="ds-neutral-btn" style={{ marginTop: 12 }}>
            <ArrowLeft size={15} />
            <span>Back to Listings</span>
          </Link>
        </div>
      </div>
    )
  }

  if (listing.status === 'ARCHIVED') {
    return (
      <div className="alliance-page-shell">
        <div className="alliance-gate-card">
          <div className="alliance-gate-card__icon-wrap">
            <AlertCircle size={28} />
          </div>
          <h2 className="alliance-gate-card__title">Archived Listing</h2>
          <p className="alliance-gate-card__desc">
            This listing is archived and cannot be modified.
          </p>
          <Link href={`/listings/${uuid}`} className="ds-neutral-btn" style={{ marginTop: 12 }}>
            <ArrowLeft size={15} />
            <span>Back to listing</span>
          </Link>
        </div>
      </div>
    )
  }

  const linkedRef = listing.targetProperty?.name || listing.targetUnit?.unitName || null

  return (
    <div style={{ maxWidth: 920, margin: '0 auto' }}>
      {/* Sticky Header */}
      <header className="ds-page-header ds-page-header--sticky">
        <div>
          <Link
            href={`/listings/${uuid}`}
            className="alliance-marketplace-back-btn"
            style={{ padding: '0 0 4px', fontSize: 12.5 }}
          >
            <ArrowLeft size={14} />
            <span>Back to listing</span>
          </Link>
          <h1 className="ds-page-title">Edit Listing</h1>
        </div>

        <div className="ds-page-actions">
          <Link href={`/listings/${uuid}`} className="ds-neutral-btn">
            Cancel
          </Link>
          <button
            type="submit"
            form="edit-listing-form"
            disabled={updateMutation.isPending}
            className="btn btn--primary"
            style={{
              height: 36,
              padding: '0 18px',
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Save size={14} />
            <span>{updateMutation.isPending ? 'Saving...' : 'Save changes'}</span>
          </button>
        </div>
      </header>

      {/* Single Calm Sheet */}
      <form id="edit-listing-form" onSubmit={handleSubmit} className="ds-sheet">
        {/* Section 1: Unit details */}
        <section className="ds-section">
          <div className="ds-section__header">
            <div>
              <h2 className="ds-section__title">Unit details</h2>
              <p className="ds-section__sub">
                Update pricing, type, rooms, and marketing description.
              </p>
            </div>
            {listing.sourceType === 'LINKED_INVENTORY' && linkedRef && (
              <span className="alliance-detail-linked-pill">
                <Building2 size={12} />
                <span>Linked: {linkedRef}</span>
              </span>
            )}
          </div>

          <div className="ds-grid-2">
            <div className="ds-field">
              <label className="ds-label">Listing Title *</label>
              <input
                type="text"
                className="form-input"
                disabled={updateMutation.isPending}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 2 Bedroom Serviced Flat"
                required
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">
                {intent === 'SALE'
                  ? 'Asking Sale Price (NGN) *'
                  : intent === 'SHORTLET'
                    ? 'Nightly Rate (NGN) *'
                    : 'Annual Rent (NGN) *'}
              </label>
              <input
                type="number"
                min={0}
                className="form-input"
                disabled={updateMutation.isPending}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={
                  intent === 'SALE'
                    ? 'e.g., 85000000'
                    : intent === 'SHORTLET'
                      ? 'e.g., 120000'
                      : 'e.g., 4000000'
                }
                required
              />
            </div>
          </div>

          <div className="ds-grid-unit-specs">
            <div className="ds-field">
              <label className="ds-label">Listing Type</label>
              <FormSelect
                portalOnDesktop
                value={intent}
                onChange={(val) => setIntent(val as AllianceListingIntent)}
                options={[
                  { value: 'RENT', label: 'For Rent' },
                  { value: 'SHORTLET', label: 'Shortlet' },
                  { value: 'SALE', label: 'For Sale' },
                ]}
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">Property Type</label>
              <FormSelect
                portalOnDesktop
                searchable
                searchPlaceholder="Search property type..."
                value={propertyType}
                onChange={(val) => setPropertyType(val)}
                options={propertyTypeOptions}
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">Bedrooms</label>
              <input
                type="number"
                min={0}
                className="form-input"
                disabled={updateMutation.isPending}
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                placeholder="2"
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">Bathrooms</label>
              <input
                type="number"
                min={0}
                className="form-input"
                disabled={updateMutation.isPending}
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                placeholder="2"
              />
            </div>
          </div>

          {intent === 'SHORTLET' && (
            <div className="ds-grid-2">
              <div className="ds-field">
                <label className="ds-label">Min Nights</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  className="form-input"
                  disabled={updateMutation.isPending}
                  value={shortletMinNights}
                  onChange={(e) => setShortletMinNights(e.target.value)}
                />
              </div>
              <div className="ds-field">
                <label className="ds-label">Max Guests</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="form-input"
                  disabled={updateMutation.isPending}
                  value={shortletMaxGuests}
                  onChange={(e) => setShortletMaxGuests(e.target.value)}
                />
              </div>
            </div>
          )}

          {intent === 'SALE' && (
            <div className="ds-field" style={{ maxWidth: 340 }}>
              <label className="ds-label">Title Document (optional)</label>
              <FormSelect
                portalOnDesktop
                value={titleDocumentType}
                onChange={(val) => setTitleDocumentType(val)}
                placeholder="Select title document"
                options={[
                  { value: '', label: 'Not specified' },
                  { value: 'C of O', label: 'C of O' },
                  { value: "Governor's Consent", label: "Governor's Consent" },
                  { value: 'Deed of Assignment', label: 'Deed of Assignment' },
                  { value: 'Gazette', label: 'Gazette' },
                  { value: 'Excision', label: 'Excision' },
                  { value: 'Registered Survey', label: 'Registered Survey' },
                ]}
              />
            </div>
          )}

          <div className="ds-field">
            <label className="ds-label">Description</label>
            <textarea
              rows={4}
              className="form-input"
              disabled={updateMutation.isPending}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key highlights, power supply, parking, security, amenities..."
            />
          </div>
        </section>

        {/* Section 2: Photos */}
        <section className="ds-section">
          <div className="ds-section__header">
            <div>
              <h2 className="ds-section__title">Photos</h2>
              <p className="ds-section__sub">
                Add, reorder, or remove photos for this listing.
              </p>
            </div>
          </div>
          <ListingMediaManager
            listingUuid={uuid}
            propertyUuid={listing.targetProperty?.uuid ?? null}
            isArchived={false}
          />
        </section>

        {/* Section 3: Location (Independent listings) */}
        {listing.sourceType === 'INDEPENDENT' && (
          <section className="ds-section">
            <div className="ds-section__header">
              <h2 className="ds-section__title">Location</h2>
            </div>

            <div className="ds-grid-3">
              <div className="ds-field">
                <label className="ds-label">City / Area</label>
                <input
                  type="text"
                  className="form-input"
                  disabled={updateMutation.isPending}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Lekki Phase 1"
                />
              </div>

              <div className="ds-field">
                <label className="ds-label">State</label>
                <input
                  type="text"
                  className="form-input"
                  disabled={updateMutation.isPending}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="e.g., Lagos"
                />
              </div>

              <div className="ds-field">
                <label className="ds-label">Street / Estate</label>
                <input
                  type="text"
                  className="form-input"
                  disabled={updateMutation.isPending}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Estate or street name"
                />
              </div>
            </div>
          </section>
        )}

        {/* Section 4: Commissions, Fees & Contract (Tabbed) */}
        <section className="ds-section">
          <div className="ds-section__header" style={{ alignItems: 'center' }}>
            <div>
              <h2 className="ds-section__title">Commissions, fees &amp; contract</h2>
              <p className="ds-section__sub">
                Control who can share this listing, upfront fees, and the attached agreement.
              </p>
            </div>
          </div>

          <div className="ds-subtabs" role="tablist" aria-label="Listing settings">
            <button
              type="button"
              role="tab"
              aria-selected={settingsTab === 'commissions'}
              className={`ds-subtabs__btn ${settingsTab === 'commissions' ? 'ds-subtabs__btn--active' : ''}`}
              onClick={() => setSettingsTab('commissions')}
            >
              Commissions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={settingsTab === 'package'}
              className={`ds-subtabs__btn ${settingsTab === 'package' ? 'ds-subtabs__btn--active' : ''}`}
              onClick={() => setSettingsTab('package')}
            >
              Fees &amp; contract
            </button>
          </div>

          {settingsTab === 'commissions' ? (
            <ListingSharingCommissionSection
              visibility={visibility}
              onVisibilityChange={setVisibility}
              coBrokerCommissionRate={coBrokerCommissionRate}
              onCoBrokerRateChange={setCoBrokerCommissionRate}
              subAgentCommissionRate={subAgentCommissionRate}
              onSubAgentRateChange={setSubAgentCommissionRate}
              includeCommissionInTotal={false}
              onIncludeCommissionInTotalChange={() => undefined}
              price={Math.max(0, Number(price) || 0)}
              intent={intent}
              hideSubAgentFee={isApprovedSubAgent}
              disabled={updateMutation.isPending}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <ListingPackageFeesSection
                basePrice={Math.max(0, Number(price) || 0)}
                currency={currency}
                intent={intent}
                packageFees={packageFees}
                onPackageFeesChange={setPackageFees}
                documentTemplateId={documentTemplateId}
                onDocumentTemplateIdChange={setDocumentTemplateId}
                documentTemplates={documentTemplates}
                disabled={updateMutation.isPending}
              />
              {intent === 'SHORTLET' && (
                <ShortletDetailsFields
                  disabled={updateMutation.isPending}
                  value={{
                    checkInTime: shortletCheckInTime,
                    checkOutTime: shortletCheckOutTime,
                    houseRules: shortletHouseRules,
                    requireHostApproval: shortletRequireHostApproval,
                    amenities: shortletAmenities,
                    cancellationPolicy: shortletCancellationPolicy,
                    cautionRefundNote: shortletCautionRefundNote,
                  }}
                  onChange={(patch) => {
                    if (patch.checkInTime !== undefined) setShortletCheckInTime(patch.checkInTime)
                    if (patch.checkOutTime !== undefined) setShortletCheckOutTime(patch.checkOutTime)
                    if (patch.houseRules !== undefined) setShortletHouseRules(patch.houseRules)
                    if (patch.requireHostApproval !== undefined)
                      setShortletRequireHostApproval(patch.requireHostApproval)
                    if (patch.amenities !== undefined) setShortletAmenities(patch.amenities)
                    if (patch.cancellationPolicy !== undefined)
                      setShortletCancellationPolicy(patch.cancellationPolicy)
                    if (patch.cautionRefundNote !== undefined)
                      setShortletCautionRefundNote(patch.cautionRefundNote)
                  }}
                />
              )}
            </div>
          )}
        </section>
      </form>
    </div>
  )
}
