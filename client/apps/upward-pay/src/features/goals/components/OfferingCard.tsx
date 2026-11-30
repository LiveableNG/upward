'use client'

import React, { useState } from 'react'
import {
  Package,
  Layers,
  Wrench,
  ShoppingBag,
  ClipboardList,
  Plus,
  Minus,
  Trash2,
} from 'lucide-react'
import { useMarketList } from '../context/CartContext'
import {
  isOfferingMarketListEligible,
  type GoalOffering,
  type CommerceVendor,
} from '../types/goals.types'
import { type UserDeliveryLocation } from '../utils/deliveryLocation'
import type { RecommendedOfferingItem } from '../utils/recommendationEngine'

interface OfferingCardProps {
  item:
    | RecommendedOfferingItem
    | { offering: GoalOffering; reason?: string; isGoalMatch?: boolean }
  userLocation?: UserDeliveryLocation
  onClick?: (offering: GoalOffering) => void
  onVendorClick?: (vendor: CommerceVendor, e: React.MouseEvent) => void
}

export function formatOfferingPrice(offering: GoalOffering): string {
  if (offering.type === 'SERVICE' || offering.pricingModel === 'QUOTE_REQUIRED') {
    return 'Price on Request'
  }
  const currency = offering.currency || 'NGN'
  return (
    formatCurrencyValue(offering.price, currency) ||
    (offering.minPrice != null
      ? `From ${formatCurrencyValue(offering.minPrice, currency)}`
      : 'Price on Request')
  )
}

export function formatCurrencyValue(val?: number | null, currency = 'NGN'): string {
  if (val == null) return ''
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(val)
  } catch {
    return `${currency} ${val.toLocaleString()}`
  }
}

export function getOfferingTypeDisplay(type: string): { label: string; icon: any } {
  switch (type) {
    case 'BUNDLE':
      return { label: 'Bundle', icon: Layers }
    case 'PACKAGE':
      return { label: 'Pack', icon: Package }
    case 'SERVICE':
      return { label: 'Service', icon: Wrench }
    case 'PRODUCT':
    default:
      return { label: 'Item', icon: ShoppingBag }
  }
}

export function getOfferingTypeIcon(type: string) {
  return getOfferingTypeDisplay(type).icon
}

function normalizeImageUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  return trimmed.replace(/ /g, '%20')
}

export const OfferingCard: React.FC<OfferingCardProps> = ({
  item,
  onClick,
}) => {
  const marketList = useMarketList()
  const offering = item.offering
  const isGoalMatch = item.isGoalMatch
  const isMarketListItem = isOfferingMarketListEligible(offering)
  const isUnavailable = offering.inStock === false

  const laymanType = isMarketListItem
    ? { label: offering.packSize || 'Market', icon: ClipboardList }
    : getOfferingTypeDisplay(offering.type)
  const TypeIcon = laymanType.icon

  const inListItem = React.useMemo(
    () =>
      isMarketListItem
        ? marketList.items.find((i) => i.offeringId === offering.id)
        : undefined,
    [isMarketListItem, marketList.items, offering.id],
  )

  const candidateImages = React.useMemo(() => {
    const rawList: Array<string | null | undefined> = [
      offering.media?.find((m) => m.isPrimary)?.mediaUrl,
      offering.imageUrl,
      offering.promoCoverImage,
      ...(offering.media || []).map((m) => m.mediaUrl),
      ...(offering.packageItems || []).flatMap((pkg) => {
        const comp = pkg.component || pkg.itemOffering
        return [
          comp?.imageUrl,
          comp?.media?.find((m) => m.isPrimary)?.mediaUrl,
          comp?.media?.[0]?.mediaUrl,
        ]
      }),
    ]
    const seen = new Set<string>()
    const resolved: string[] = []
    for (const raw of rawList) {
      const normalized = normalizeImageUrl(raw)
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized)
        resolved.push(normalized)
      }
    }
    return resolved
  }, [offering])

  const [imgIndexState, setImgIndexState] = useState<{ key: string; idx: number }>({
    key: String(offering.uuid || offering.id || ''),
    idx: 0,
  })
  const offeringKey = String(offering.uuid || offering.id || '')
  const activeImgIdx = imgIndexState.key === offeringKey ? imgIndexState.idx : 0
  const primaryImage = candidateImages[activeImgIdx] || null

  const showImage = Boolean(primaryImage)
  const title = offering.title || offering.name || 'Untitled Item'
  const vendor = offering.vendor
  const isQuoteService =
    offering.type === 'SERVICE' ||
    offering.pricingModel === 'QUOTE_REQUIRED' ||
    !offering.price
  const compareAtPrice =
    offering.compareAtPrice ??
    (offering.pricingModel === 'FIXED' ? offering.maxPrice : null)
  const hasDiscount =
    compareAtPrice != null &&
    offering.price != null &&
    compareAtPrice > offering.price

  const secondaryMeta = isMarketListItem
    ? offering.subcategory || vendor?.name || 'Kitovu Market'
    : vendor?.name || 'Upward Partner'

  return (
    <article
      className={`offering-card ${isGoalMatch ? 'offering-card--recommended' : ''} ${
        isUnavailable ? 'offering-card--unavailable' : ''
      }`}
      onClick={() => onClick?.(offering)}
      tabIndex={0}
      role="button"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick?.(offering)
        }
      }}
    >
      {/* Consistent 4:3 Product Media */}
      <div className="offering-card__media">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={primaryImage!}
            alt={title}
            className="offering-card__image"
            loading="lazy"
            onError={() =>
              setImgIndexState({
                key: offeringKey,
                idx: activeImgIdx + 1,
              })
            }
          />
        ) : (
          <div className="offering-card__placeholder">
            <TypeIcon size={28} strokeWidth={1.6} />
          </div>
        )}

        {/* Package Size / Offering Type Pill */}
        <span
          className={`offering-card__type-badge offering-card__type-badge--${offering.type.toLowerCase()}`}
        >
          <span>{laymanType.label}</span>
        </span>

        {/* Subtle Muted Availability Pill */}
        {isUnavailable && (
          <span className="offering-card__unavailable-pill">Out of stock</span>
        )}
      </div>

      {/* Card Body: Merchant/Category -> Title -> Price -> Action */}
      <div className="offering-card__content">
        <span className="offering-card__vendor-name">{secondaryMeta}</span>

        <h3 className="offering-card__title">{title}</h3>

        <div className="offering-card__footer">
          <div className="offering-card__price-group">
            <span className="offering-card__price">
              {formatOfferingPrice(offering)}
            </span>
            {hasDiscount && (
              <span className="offering-card__compare-price">
                {formatCurrencyValue(compareAtPrice, offering.currency)}
              </span>
            )}
          </div>

          <div
            className="offering-card__actions-wrap"
            onClick={(e) => e.stopPropagation()}
          >
            {isUnavailable ? (
              <button
                type="button"
                className="offering-card__action-pill offering-card__action-pill--disabled"
                disabled
              >
                Unavailable
              </button>
            ) : isMarketListItem && inListItem ? (
              <div
                className="offering-card__qty-control"
                aria-label={`Quantity in Market List: ${inListItem.quantity}`}
              >
                <button
                  type="button"
                  className="offering-card__qty-btn"
                  disabled={marketList.isMutating}
                  onClick={() => void marketList.updateQuantity(offering.id, -1)}
                  aria-label="Decrease quantity"
                >
                  {inListItem.quantity === 1 ? (
                    <Trash2 size={13} />
                  ) : (
                    <Minus size={13} strokeWidth={2.5} />
                  )}
                </button>
                <span className="offering-card__qty-value">
                  {inListItem.quantity}
                </span>
                <button
                  type="button"
                  className="offering-card__qty-btn"
                  disabled={marketList.isMutating}
                  onClick={() => void marketList.updateQuantity(offering.id, 1)}
                  aria-label="Increase quantity"
                >
                  <Plus size={13} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={`offering-card__action-pill ${
                  isMarketListItem
                    ? 'offering-card__action-pill--market'
                    : 'offering-card__action-pill--primary'
                }`}
                disabled={marketList.isMutating}
                onClick={() => {
                  if (isQuoteService) {
                    onClick?.(offering)
                  } else if (isMarketListItem) {
                    void marketList.addItem(offering, {
                      quantity: 1,
                      openDrawer: false,
                    })
                  } else {
                    onClick?.(offering)
                  }
                }}
              >
                {isQuoteService ? (
                  <>
                    <Wrench size={12} strokeWidth={2.2} />
                    <span>Request Price</span>
                  </>
                ) : isMarketListItem ? (
                  <>
                    <Plus size={13} strokeWidth={2.5} />
                    <span>Add to List</span>
                  </>
                ) : (
                  <span>Checkout</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
