'use client'

import React, { Suspense, useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  X,
  Trash2,
  Plus,
  Minus,
  ClipboardList,
  ArrowRight,
  ChevronRight,
  Truck,
  AlertCircle,
  MapPin,
  ChevronDown,
  Lock,
  TrendingDown,
  CalendarClock,
  Info,
} from 'lucide-react'
import { useMarketList } from '../context/CartContext'
import { CommerceCheckoutModal } from './CommerceCheckoutModal'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import {
  getStoredDeliveryLocation,
  saveStoredDeliveryLocation,
  DELIVERY_LOCATION_CHANGE_EVENT,
  OTHER_DELIVERY_LOCATION,
  isItemDeliverableToZone,
  parseKoboToNgn,
  type UserDeliveryLocation,
  type DeliveryZoneItem,
} from '../utils/deliveryLocation'
import { fetchDeliveryZones } from '../services/goalsService'
import { updateMarketListSchedule } from '../services/commerceService'
import {
  resolveUpcomingEstateSlots,
  formatDeliveryDaysSummary,
  getStoredPreferredCycleKey,
  savePreferredCycleKey,
  DELIVERY_CYCLE_CHANGE_EVENT,
} from '../utils/estateDeliverySchedule'
import { useFluidNav } from '@/features/dashboard/hooks/useFluidNav'
import { haptics } from '@/lib/haptics'
import '../styles/goals.css'

interface CartDrawerProps {
  deliveryLocation?: UserDeliveryLocation
}

function formatNgn(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatCycleDate(iso?: string): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString('en-NG', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return ''
  }
}

const CartDrawerInner: React.FC<CartDrawerProps> = ({
  deliveryLocation: propLocation,
}) => {
  const {
    items,
    activeCycle,
    isOpen,
    isMutating,
    hasPriceIncreasesAfterCutoff,
    openMarketList,
    closeMarketList,
    removeItem,
    updateQuantity,
    clearMarketList,
    refreshMarketList,
    totalCount,
    subtotal,
    totalSavings,
  } = useMarketList()

  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isDetailRoute = Boolean(
    searchParams?.get('id') ||
      (pathname &&
        pathname.startsWith('/dashboard/lifestyle/') &&
        !pathname.startsWith('/dashboard/lifestyle/orders')),
  )

  const [mounted, setMounted] = useState(false)
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false)
  const { isFluidNav } = useFluidNav()
  const [availableZones, setAvailableZones] = useState<DeliveryZoneItem[]>([])

  const [currentLocation, setCurrentLocation] = useState<UserDeliveryLocation>(() =>
    propLocation || getStoredDeliveryLocation(),
  )

  useEffect(() => {
    if (propLocation) setCurrentLocation(propLocation)
  }, [propLocation])

  useEffect(() => {
    let active = true
    fetchDeliveryZones()
      .then((zones) => {
        if (!active || !zones || zones.length === 0) return
        setAvailableZones(zones)

        setCurrentLocation((prev) => {
          if (prev.zoneTag === 'OTHER') {
            return { ...OTHER_DELIVERY_LOCATION }
          }
          const matched = zones.find((z) => z.tag === prev.zoneTag)
          if (matched) {
            const updated: UserDeliveryLocation = {
              ...prev,
              zoneName: matched.name,
              isDelivering: matched.isDelivering,
              isEstateScoped: matched.isEstateScoped,
              pauseReason: matched.pauseReason,
              deliveryFeeKobo: matched.deliveryFeeKobo,
              deliveryDaysOfMonth: matched.deliveryDaysOfMonth,
              scheduledDeliveryDates: matched.scheduledDeliveryDates,
              cutoffHoursBeforeDelivery: matched.cutoffHoursBeforeDelivery,
            }
            saveStoredDeliveryLocation(updated)
            return updated
          }

          // Prefer an estate-scoped zone (e.g. Amity / Prindex) if available for Market List
          const preferred = zones.find((z) => z.isEstateScoped) || zones[0]
          if (preferred) {
            const updated: UserDeliveryLocation = {
              address: preferred.areasCovered?.split(',')?.[0]?.trim() || preferred.name,
              label: preferred.name,
              zoneTag: preferred.tag,
              zoneName: preferred.name,
              state: preferred.state,
              isDelivering: preferred.isDelivering,
              isEstateScoped: preferred.isEstateScoped,
              pauseReason: preferred.pauseReason,
              deliveryFeeKobo: preferred.deliveryFeeKobo,
              deliveryDaysOfMonth: preferred.deliveryDaysOfMonth,
              scheduledDeliveryDates: preferred.scheduledDeliveryDates,
              cutoffHoursBeforeDelivery: preferred.cutoffHoursBeforeDelivery,
            }
            saveStoredDeliveryLocation(updated)
            return updated
          }
          return prev
        })
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [isOpen])

  // Stay synced when estate changes from Lifestyle page or DeliveryLocationBar
  useEffect(() => {
    const handleLocationSync = (e: Event) => {
      const next = (e as CustomEvent<UserDeliveryLocation>).detail
      if (!next?.zoneTag) return
      setCurrentLocation((prev) =>
        prev.zoneTag === next.zoneTag &&
        prev.zoneName === next.zoneName &&
        JSON.stringify(prev.deliveryDaysOfMonth || []) ===
          JSON.stringify(next.deliveryDaysOfMonth || []) &&
        JSON.stringify(prev.scheduledDeliveryDates || []) ===
          JSON.stringify(next.scheduledDeliveryDates || [])
          ? prev
          : next,
      )
    }
    window.addEventListener(DELIVERY_LOCATION_CHANGE_EVENT, handleLocationSync)
    return () => window.removeEventListener(DELIVERY_LOCATION_CHANGE_EVENT, handleLocationSync)
  }, [])

  const activeLocation = currentLocation

  const handleZoneChange = (zoneTag: string) => {
    if (zoneTag === 'OTHER') {
      setCurrentLocation({ ...OTHER_DELIVERY_LOCATION })
      saveStoredDeliveryLocation({ ...OTHER_DELIVERY_LOCATION })
      return
    }
    const matched = availableZones.find((z) => z.tag === zoneTag)
    if (matched) {
      const updated: UserDeliveryLocation = {
        address: matched.areasCovered?.split(',')?.[0]?.trim() || matched.name,
        label: matched.name,
        zoneTag: matched.tag,
        zoneName: matched.name,
        state: matched.state,
        isDelivering: matched.isDelivering,
        isEstateScoped: matched.isEstateScoped,
        pauseReason: matched.pauseReason,
        deliveryFeeKobo: matched.deliveryFeeKobo,
        deliveryDaysOfMonth: matched.deliveryDaysOfMonth,
        scheduledDeliveryDates: matched.scheduledDeliveryDates,
        cutoffHoursBeforeDelivery: matched.cutoffHoursBeforeDelivery,
      }
      setCurrentLocation(updated)
      saveStoredDeliveryLocation(updated)
      const nextZoneSlots = resolveUpcomingEstateSlots({
        deliveryDaysOfMonth: matched.deliveryDaysOfMonth,
        scheduledDeliveryDates: matched.scheduledDeliveryDates,
        cutoffHoursBeforeDelivery: matched.cutoffHoursBeforeDelivery ?? 72,
      })
      const savedForZone = getStoredPreferredCycleKey(matched.tag)
      const nextSlot =
        nextZoneSlots.find((s) => s.cycleKey === savedForZone) || nextZoneSlots[0]
      if (nextSlot) {
        setPreferredCycleKey(nextSlot.cycleKey)
        savePreferredCycleKey(matched.tag, nextSlot.cycleKey)
        if (items.length > 0) {
          void updateMarketListSchedule({
            deliveryZoneTag: matched.tag,
            preferredCycleKey: nextSlot.cycleKey,
          }).catch(() => {})
        }
      }
      try {
        haptics.selection()
      } catch (_) {}
    }
  }

  // Pre-checkout Deliverability Verification
  const undeliverableItems = React.useMemo(() => {
    if (!activeLocation.zoneTag || activeLocation.zoneTag === 'UNCONFIGURED') {
      return []
    }
    return items.filter((item) => !isItemDeliverableToZone(item, activeLocation.zoneTag))
  }, [items, activeLocation.zoneTag])

  const hasUndeliverableItems = undeliverableItems.length > 0

  const estateSlots = React.useMemo(
    () =>
      resolveUpcomingEstateSlots({
        deliveryDaysOfMonth: activeLocation.deliveryDaysOfMonth,
        scheduledDeliveryDates: activeLocation.scheduledDeliveryDates,
        cutoffHoursBeforeDelivery: activeLocation.cutoffHoursBeforeDelivery ?? 72,
      }),
    [
      activeLocation.deliveryDaysOfMonth,
      activeLocation.scheduledDeliveryDates,
      activeLocation.cutoffHoursBeforeDelivery,
    ],
  )

  const [preferredCycleKey, setPreferredCycleKey] = useState<string | null>(null)

  useEffect(() => {
    setPreferredCycleKey(getStoredPreferredCycleKey(activeLocation.zoneTag))
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ zoneTag: string; cycleKey: string }>).detail
      if (detail?.zoneTag === activeLocation.zoneTag?.toUpperCase()) {
        setPreferredCycleKey(detail.cycleKey)
      }
    }
    window.addEventListener(DELIVERY_CYCLE_CHANGE_EVENT, handleSync)
    return () => window.removeEventListener(DELIVERY_CYCLE_CHANGE_EVENT, handleSync)
  }, [activeLocation.zoneTag])

  const selectedSlot = React.useMemo(() => {
    if (estateSlots.length === 0) return null
    return estateSlots.find((s) => s.cycleKey === preferredCycleKey) || estateSlots[0] || null
  }, [estateSlots, preferredCycleKey])

  useEffect(() => {
    setMounted(true)
  }, [])

  useBodyScrollLock(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMarketList()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, closeMarketList])

  if (!mounted) return null

  const handleProceedToCheckout = () => {
    if (items.length === 0 || hasUndeliverableItems) return
    setIsCheckoutOpen(true)
  }

  const handleCheckoutSuccess = () => {
    refreshMarketList()
    setIsCheckoutOpen(false)
    closeMarketList()
  }

  const deliveryFee = parseKoboToNgn(activeLocation.deliveryFeeKobo)

  const handleSelectCycle = (cycleKey: string) => {
    setPreferredCycleKey(cycleKey)
    if (activeLocation.zoneTag) {
      savePreferredCycleKey(activeLocation.zoneTag, cycleKey)
      if (items.length > 0) {
        void updateMarketListSchedule({
          deliveryZoneTag: activeLocation.zoneTag,
          preferredCycleKey: cycleKey,
        }).catch(() => {})
      }
    }
    try {
      haptics.selection()
    } catch (_) {}
  }

  const dropDateLabel = selectedSlot?.shortDateLabel || formatCycleDate(activeCycle?.deliveryAt)
  const cutoffDateLabel = selectedSlot?.cutoffShortLabel || formatCycleDate(activeCycle?.cutoffAt)
  const estateScheduleSummary = formatDeliveryDaysSummary(activeLocation.deliveryDaysOfMonth)

  return (
    <>
      {createPortal(
        <div
          className={`cart-drawer__portal ${
            isOpen ? 'cart-drawer__portal--open' : ''
          }`}
          aria-hidden={!isOpen}
        >
          {/* Backdrop overlay */}
          <div
            className="cart-drawer__backdrop"
            onClick={closeMarketList}
            tabIndex={-1}
          />

          {/* Slide-out Panel */}
          <aside
            className="cart-drawer__panel"
            role="dialog"
            aria-modal="true"
            aria-label="Market List"
          >
            {/* Drawer Header */}
            <header className="cart-drawer__header">
              <div className="cart-drawer__header-left">
                <div className="cart-drawer__header-icon-wrap">
                  <ClipboardList size={18} strokeWidth={2.4} />
                </div>
                <div>
                  <h2 className="cart-drawer__title">Market List</h2>
                  <span className="cart-drawer__subtitle">
                    {totalCount} {totalCount === 1 ? 'item' : 'items'}
                    {dropDateLabel ? ` · Drop ${dropDateLabel}` : ''}
                  </span>
                </div>
              </div>

              <div className="cart-drawer__header-actions">
                {items.length > 0 && (
                  <button
                    type="button"
                    className="cart-drawer__clear-btn"
                    onClick={() => void clearMarketList()}
                    disabled={isMutating}
                    title="Clear all items"
                  >
                    Clear List
                  </button>
                )}
                <button
                  type="button"
                  className="cart-drawer__close-btn"
                  onClick={closeMarketList}
                  aria-label="Close Market List"
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            {/* Delivery Destination Geographical Dropdown */}
            <div className="cart-drawer__destination-bar">
              <div className="cart-drawer__destination-left">
                <Truck size={14} className="cart-drawer__destination-icon" />
                <span>Estate Drop-off:</span>
              </div>

              <div className="cart-drawer__zone-dropdown-box">
                <MapPin size={13} className="cart-drawer__zone-icon" />
                <select
                  className="cart-drawer__zone-select"
                  value={activeLocation.zoneTag}
                  onChange={(e) => handleZoneChange(e.target.value)}
                  aria-label="Select estate delivery location"
                >
                  {availableZones.map((zone) => (
                    <option key={zone.tag} value={zone.tag}>
                      {zone.name}
                    </option>
                  ))}
                  <option value="OTHER">Other Location (Not Covered)</option>
                  {availableZones.length === 0 && (
                    <option value={activeLocation.zoneTag}>
                      {activeLocation.zoneName || 'Select Estate'}
                    </option>
                  )}
                </select>
                <ChevronDown size={13} className="cart-drawer__zone-chevron" />
              </div>
            </div>

            {/* Estate Delivery Day Picker & Price-Lock Policy Banner */}
            {(activeLocation.zoneTag === 'OTHER' || !activeLocation.isDelivering) &&
            items.length > 0 ? (
              <div
                style={{
                  margin: '10px 16px 0',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(245, 158, 11, 0.09)',
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  fontSize: 12,
                  lineHeight: 1.4,
                  color: '#92400e',
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Delivery is not supported in your area at the moment. Switch to a covered estate
                  above to schedule delivery.
                </span>
              </div>
            ) : (
              (selectedSlot || activeCycle) &&
              items.length > 0 && (
              <div
                style={{
                  margin: '10px 16px 0',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(217, 119, 87, 0.08)',
                  border: '1px solid rgba(217, 119, 87, 0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 12,
                  lineHeight: 1.45,
                  color: 'var(--text, #1a1714)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    flexWrap: 'wrap',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
                    <CalendarClock size={14} style={{ color: 'var(--clay, #d97757)', flexShrink: 0 }} />
                    <span>Delivery: {dropDateLabel}</span>
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted, #6b6560)', whiteSpace: 'nowrap' }}>
                    Pay by <strong style={{ color: 'var(--text, #1a1714)' }}>{cutoffDateLabel}</strong>
                  </span>
                </div>
                {estateSlots.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {estateSlots.map((slot) => {
                      const isSelected = selectedSlot?.cycleKey === slot.cycleKey
                      return (
                        <button
                          key={slot.cycleKey}
                          type="button"
                          onClick={() => handleSelectCycle(slot.cycleKey)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            border: isSelected
                              ? '1.5px solid var(--clay, #d97757)'
                              : '1px solid var(--border, #e5dfd6)',
                            background: isSelected ? 'var(--clay, #d97757)' : '#ffffff',
                            color: isSelected ? '#ffffff' : 'var(--text, #1a1714)',
                            fontSize: 11.5,
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                          }}
                        >
                          {slot.shortDateLabel}
                        </button>
                      )
                    })}
                  </div>
                )}
                <div style={{ color: 'var(--text-muted, #6b6560)', fontSize: 11 }}>
                  Prices locked until cutoff ({activeLocation.cutoffHoursBeforeDelivery ?? 72}h before delivery).
                </div>
              </div>
              )
            )}

            {/* Post-Cutoff Price Update Alert Banner */}
            {hasPriceIncreasesAfterCutoff && items.length > 0 && (
              <div
                style={{
                  margin: '8px 16px 0',
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: '#fef3c7',
                  border: '1px solid #f59e0b',
                  color: '#92400e',
                  fontSize: 11.5,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 7,
                }}
              >
                <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Some item prices updated after the previous delivery cutoff. Your total below
                  reflects current prices.
                </span>
              </div>
            )}

            {/* Body: Items or Empty State */}
            <div className="cart-drawer__body">
              {items.length === 0 ? (
                <div className="cart-drawer__empty">
                  <div className="cart-drawer__empty-icon-wrap">
                    <ClipboardList size={34} strokeWidth={1.8} />
                  </div>
                  <h3 className="cart-drawer__empty-title">Your Market List is empty</h3>
                  <p className="cart-drawer__empty-desc">
                    Add foodstuffs from Market &amp; Foodstuff to lock in today&apos;s prices for
                    your estate&apos;s {estateScheduleSummary} delivery drops.
                  </p>
                  <button
                    type="button"
                    className="cart-drawer__empty-cta"
                    onClick={closeMarketList}
                  >
                    <span>Browse Market</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              ) : (
                <div className="cart-drawer__items-list">
                  {items.map((item) => {
                    const isUndeliverable = !isItemDeliverableToZone(
                      item,
                      activeLocation.zoneTag,
                    )
                    const lineTotal = item.lineTotal ?? item.price * item.quantity
                    const savings = item.savings ?? 0

                    return (
                      <div key={item.offeringId} className="cart-item-card">
                        {/* Item Thumbnail */}
                        <div className="cart-item-card__media">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="cart-item-card__img"
                            />
                          ) : (
                            <div className="cart-item-card__placeholder">
                              <ClipboardList size={20} />
                            </div>
                          )}
                        </div>

                        {/* Item Info */}
                        <div className="cart-item-card__info">
                          <div className="cart-item-card__top">
                            <h4 className="cart-item-card__title">{item.title}</h4>
                            <button
                              type="button"
                              className="cart-item-card__delete-btn"
                              onClick={() => void removeItem(item.offeringId)}
                              title="Remove item"
                              aria-label={`Remove ${item.title}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          {(item.packSize || item.vendorName) && (
                            <div className="cart-item-card__vendor-row">
                              <span className="cart-item-card__vendor-name">
                                {[item.packSize, item.vendorName].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          )}

                          {/* Price Lock / Price Drop / Post-Cutoff Change Badges */}
                          {item.priceStatus === 'LOCKED_PROTECTED' && savings > 0 && (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#047857',
                                background: '#ecfdf5',
                                border: '1px solid #a7f3d0',
                                borderRadius: 6,
                                padding: '2px 7px',
                                marginTop: 4,
                                width: 'fit-content',
                              }}
                            >
                              <Lock size={10} />
                              <span>Price Locked · Save {formatNgn(savings)}</span>
                            </div>
                          )}

                          {item.priceStatus === 'PRICE_DROPPED' && item.previousUnitPrice && (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#047857',
                                background: '#ecfdf5',
                                border: '1px solid #a7f3d0',
                                borderRadius: 6,
                                padding: '2px 7px',
                                marginTop: 4,
                                width: 'fit-content',
                              }}
                            >
                              <TrendingDown size={11} />
                              <span>
                                Price dropped from {formatNgn(item.previousUnitPrice)}
                              </span>
                            </div>
                          )}

                          {item.priceStatus === 'PRICE_UPDATED_AFTER_CUTOFF' &&
                            item.previousUnitPrice && (
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: '#92400e',
                                  background: '#fef3c7',
                                  border: '1px solid #fcd34d',
                                  borderRadius: 6,
                                  padding: '2px 7px',
                                  marginTop: 4,
                                  width: 'fit-content',
                                }}
                              >
                                <AlertCircle size={10} />
                                <span>
                                  Updated: {formatNgn(item.previousUnitPrice)} →{' '}
                                  {formatNgn(item.price)}
                                </span>
                              </div>
                            )}

                          {(item.overflowQuantity ?? 0) > 0 &&
                            item.currentCatalogPrice &&
                            item.currentCatalogPrice !== item.price && (
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--text-muted, #6b6560)',
                                marginTop: 3,
                              }}
                            >
                              {item.lockedQuantity} locked @ {formatNgn(item.price)} ·{' '}
                              {item.overflowQuantity} new @ {formatNgn(item.currentCatalogPrice)}
                            </div>
                          )}

                          {isUndeliverable && (
                            <div className="cart-item-card__error-badge">
                              <AlertCircle size={12} style={{ flexShrink: 0 }} />
                              <span>
                                Not deliverable to {activeLocation.zoneName || 'this estate'}.
                                Switch estate above or remove to proceed.
                              </span>
                            </div>
                          )}

                          {/* Price and Quantity Stepper */}
                          <div className="cart-item-card__bottom">
                            <div className="cart-item-card__price-group">
                              <span className="cart-item-card__price">
                                {formatNgn(lineTotal)}
                              </span>
                              {item.priceStatus === 'LOCKED_PROTECTED' &&
                                item.currentCatalogPrice &&
                                item.currentCatalogPrice > item.price && (
                                  <span
                                    className="cart-item-card__unit-price"
                                    style={{ textDecoration: 'line-through', opacity: 0.7 }}
                                  >
                                    {formatNgn(item.currentCatalogPrice * item.quantity)}
                                  </span>
                                )}
                              {item.quantity > 1 && item.priceStatus !== 'LOCKED_PROTECTED' && (
                                <span className="cart-item-card__unit-price">
                                  ({formatNgn(item.price)} each)
                                </span>
                              )}
                            </div>

                            <div className="cart-item-card__stepper">
                              <button
                                type="button"
                                className="cart-item-card__stepper-btn"
                                onClick={() => void updateQuantity(item.offeringId, -1)}
                                aria-label="Decrease quantity"
                              >
                                {item.quantity === 1 ? (
                                  <Trash2 size={12} />
                                ) : (
                                  <Minus size={12} strokeWidth={2.5} />
                                )}
                              </button>
                              <span className="cart-item-card__stepper-value">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                className="cart-item-card__stepper-btn"
                                onClick={() => void updateQuantity(item.offeringId, 1)}
                                aria-label="Increase quantity"
                              >
                                <Plus size={12} strokeWidth={2.5} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer / Summary & Checkout */}
            {items.length > 0 && (
              <footer className="cart-drawer__footer">
                {totalSavings > 0 && (
                  <div
                    className="cart-drawer__summary-row"
                    style={{ color: '#047857', fontWeight: 700 }}
                  >
                    <span className="cart-drawer__summary-label">Price-Lock Savings</span>
                    <span className="cart-drawer__summary-val">
                      -{formatNgn(totalSavings)}
                    </span>
                  </div>
                )}
                <div className="cart-drawer__summary-row">
                  <span className="cart-drawer__summary-label">Current Total</span>
                  <span className="cart-drawer__summary-val">
                    {formatNgn(subtotal)}
                  </span>
                </div>
                <div className="cart-drawer__summary-row cart-drawer__summary-row--muted">
                  <span className="cart-drawer__summary-label">Estate Drop-off Delivery</span>
                  <span className="cart-drawer__summary-val">
                    {deliveryFee > 0 ? formatNgn(deliveryFee) : 'Included'}
                  </span>
                </div>

                {hasUndeliverableItems ? (
                  <div className="cart-drawer__blocked-notice">
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>
                      Select Amity or Oakside Apartments above (or remove unavailable items) to pay
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="cart-drawer__checkout-btn"
                    onClick={handleProceedToCheckout}
                    disabled={isMutating}
                  >
                    <span>Pay &amp; Lock Delivery</span>
                    <span className="cart-drawer__checkout-total">
                      {formatNgn(subtotal + deliveryFee)}
                    </span>
                    <ArrowRight size={16} />
                  </button>
                )}
              </footer>
            )}
          </aside>
        </div>,
        document.body,
      )}

      {/* Persistent Floating Market List Pill (hidden on product detail pages to avoid colliding with sticky dock) */}
      {totalCount > 0 && !isOpen && !isDetailRoute && (
        <button
          type="button"
          className={`floating-cart-pill ${
            isFluidNav ? 'floating-cart-pill--ios' : ''
          }`}
          onClick={() => {
            try {
              haptics.selection()
            } catch (_) {}
            openMarketList()
          }}
          aria-label={`View Market List with ${totalCount} items totaling ${formatNgn(subtotal)}`}
        >
          <div className="floating-cart-pill__icon-wrap">
            <ClipboardList size={16} strokeWidth={2.3} />
            <span className="floating-cart-pill__badge">{totalCount}</span>
          </div>
          <span className="floating-cart-pill__label">Market List</span>
          <span className="floating-cart-pill__divider" />
          <span className="floating-cart-pill__price">
            {formatNgn(subtotal)}
          </span>
          <ChevronRight size={15} strokeWidth={2.4} className="floating-cart-pill__arrow" />
        </button>
      )}

      {/* Market List Checkout Modal */}
      {isCheckoutOpen && (
        <CommerceCheckoutModal
          mode="MARKET_LIST"
          cartItems={items}
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          onSuccess={handleCheckoutSuccess}
          deliveryLocation={activeLocation}
          onLocationChange={setCurrentLocation}
        />
      )}
    </>
  )
}

export const CartDrawer: React.FC<CartDrawerProps> = (props) => (
  <Suspense fallback={null}>
    <CartDrawerInner {...props} />
  </Suspense>
)
