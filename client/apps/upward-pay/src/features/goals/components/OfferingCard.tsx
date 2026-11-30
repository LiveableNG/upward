'use client'

import React, { useState } from 'react'
import {
  Package,
  Layers,
  Wrench,
  ShoppingBag,
  Truck,
  ArrowUpRight,
  ClipboardList,
  Zap,
} from 'lucide-react'
import { useMarketList } from '../context/CartContext'
import {
  isVendorVerified,
  isOfferingMarketListEligible,
  type GoalOffering,
  type CommerceVendor,
} from '../types/goals.types'
import {
  type UserDeliveryLocation,
  isOfferingDeliverableToLocation,
} from '../utils/deliveryLocation'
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
  return formatCurrencyValue(offering.price, currency) || (offering.minPrice != null ? `From ${formatCurrencyValue(offering.minPrice, currency)}` : 'Price on Request')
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
      return { label: 'Bundle Set', icon: Layers }
    case 'PACKAGE':
      return { label: 'Pack', icon: Package }
    case 'SERVICE':
      return { label: 'Service', icon: Wrench }
    case 'PRODUCT':
    default:
      return { label: 'Single Item', icon: ShoppingBag }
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
  userLocation,
  onClick,
}) => {
  const marketList = useMarketList()
  const offering = item.offering
  const isGoalMatch = item.isGoalMatch
  const isMarketListItem = isOfferingMarketListEligible(offering)
  const laymanType = isMarketListItem
    ? { label: offering.packSize || 'Market', icon: ClipboardList }
    : getOfferingTypeDisplay(offering.type)
  const TypeIcon = laymanType.icon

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

  const deliveryCheck = userLocation
    ? isOfferingDeliverableToLocation(offering, userLocation)
    : { isDeliverable: true }

  const showImage = Boolean(primaryImage)
  const title = offering.title || offering.name || 'Untitled Item'
  const vendor = offering.vendor
  const verified = isVendorVerified(vendor)
  const isQuoteService =
    offering.type === 'SERVICE' || offering.pricingModel === 'QUOTE_REQUIRED' || !offering.price
  const compareAtPrice = offering.compareAtPrice ?? (offering.pricingModel === 'FIXED' ? offering.maxPrice : null)
  const hasDiscount = compareAtPrice != null && offering.price != null && compareAtPrice > offering.price
  const discountPercent = hasDiscount ? Math.round(((compareAtPrice! - offering.price!) / compareAtPrice!) * 100) : 0

  return (
    <article
      className={`offering-card ${isGoalMatch ? 'offering-card--recommended' : ''} ${offering.isPromoted ? 'offering-card--promoted' : ''}`}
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
      {/* Thumbnail area */}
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
            <TypeIcon size={32} strokeWidth={1.6} />
          </div>
        )}

        {/* Layman Type Badge */}
        <span
          className={`offering-card__type-badge offering-card__type-badge--${offering.type.toLowerCase()}`}
        >
          <TypeIcon size={11} strokeWidth={2.3} />
          <span>{laymanType.label}</span>
        </span>
      </div>

      {/* Content Area */}
      <div className="offering-card__content">
        <div className="offering-card__meta-top">
          {vendor ? (
            <span className="offering-card__vendor-label">
              <span className="offering-card__vendor-name">{vendor.name}</span>
            </span>
          ) : (
            <span className="offering-card__vendor-label">Upward Partner</span>
          )}

          {offering.deliveryAvailable && (
            <span className="offering-card__delivery-chip" title="Delivery included">
              <Truck size={12} />
            </span>
          )}
        </div>

        <h3 className="offering-card__title">{title}</h3>

        {offering.subtitle && (
          <p className="offering-card__subtitle">{offering.subtitle}</p>
        )}

        <div className={`offering-card__footer ${isQuoteService ? 'offering-card__footer--quote' : ''}`}>
          <div className={`offering-card__price-group ${isQuoteService ? 'offering-card__price-group--stacked' : ''}`}>
            <span className="offering-card__price">
              {formatOfferingPrice(offering)}
            </span>
            {hasDiscount && (
              <>
                <span className="offering-card__compare-price">
                  {formatCurrencyValue(compareAtPrice, offering.currency)}
                </span>
                <span className="offering-card__discount-badge">
                  -{discountPercent}%
                </span>
              </>
            )}
            {(offering.type === 'SERVICE' || (offering.pricingModel && offering.pricingModel !== 'FIXED')) && (
              <span className="offering-card__pricing-model">
                {offering.type === 'SERVICE' || offering.pricingModel === 'QUOTE_REQUIRED'
                  ? 'Based on your need'
                  : offering.pricingModel?.toLowerCase().replace('_', ' ')}
              </span>
            )}
          </div>

          <div className="offering-card__actions-wrap">
            <button
              type="button"
              className="offering-card__cart-btn"
              title={
                isQuoteService
                  ? 'Request Price / Details'
                  : isMarketListItem
                    ? 'Add to Market List'
                    : 'Checkout Now'
              }
              onClick={(e) => {
                e.stopPropagation()
                if (isQuoteService) {
                  onClick?.(offering)
                } else if (isMarketListItem) {
                  void marketList.addItem(offering, { quantity: 1 })
                } else {
                  // Home Refresh & standard items: direct checkout via detail screen (no Cart)
                  onClick?.(offering)
                }
              }}
            >
              {isQuoteService ? (
                <Wrench size={12} strokeWidth={2.4} />
              ) : isMarketListItem ? (
                <ClipboardList size={12} strokeWidth={2.4} />
              ) : (
                <Zap size={12} strokeWidth={2.4} />
              )}
              <span>
                {isQuoteService
                  ? 'Request Price'
                  : isMarketListItem
                    ? 'Add to List'
                    : 'Checkout'}
              </span>
            </button>
            {!isQuoteService && (
              <span className="offering-card__action-btn" aria-hidden="true">
                <span>Details</span>
                <ArrowUpRight size={14} />
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
