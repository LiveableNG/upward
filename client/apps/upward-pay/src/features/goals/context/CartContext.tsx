'use client'

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
} from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import {
  isOfferingMarketListEligible,
  type GoalOffering,
} from '../types/goals.types'
import type {
  MarketListCycleDto,
  MarketListItemDto,
  MarketListPriceStatus,
  MarketListResponseDto,
} from '../types/commerce.types'
import {
  fetchMarketList,
  addMarketListItem,
  updateMarketListItem,
  removeMarketListItem,
  clearMarketList,
} from '../services/commerceService'

export const MARKET_LIST_QUERY_KEY = ['commerce', 'market-list'] as const

export interface CartItem {
  offeringId: number
  offeringUuid: string
  title: string
  subtitle?: string | null
  packSize?: string | null
  subcategory?: string | null
  imageUrl?: string | null
  price: number // Effective unit price in NGN (locked unit price)
  currentCatalogPrice?: number // Current catalog price in NGN
  previousUnitPrice?: number | null // Previous unit price before change in NGN
  lineTotal?: number // Authoritative line total in NGN
  savings?: number // Locked or price-drop savings in NGN
  originalPrice?: number | null
  currency: string
  quantity: number
  lockedQuantity?: number
  overflowQuantity?: number
  priceStatus?: MarketListPriceStatus
  priceChangeDirection?: string | null
  priceChangedAt?: string | null
  cycleKey?: string
  cycleDeliveryAt?: string
  cycleCutoffAt?: string
  vendorId?: number | null
  vendorName?: string | null
  vendorVerified?: boolean
  type: 'PRODUCT' | 'SERVICE' | 'BUNDLE' | 'PACKAGE'
  leadTimeDays?: number | null
  bundleParentTitle?: string | null
  deliveryAvailable?: boolean
  deliveryCoverageType?: string
  deliveryZones?: string[]
  vendorDefaultCoverage?: string
  vendorDefaultZones?: string[]
  voucherEligible?: boolean
}

export type MarketListItem = CartItem

interface MarketListContextValue {
  items: CartItem[]
  rawItems: MarketListItemDto[]
  activeCycle: MarketListCycleDto | null
  isOpen: boolean
  isLoading: boolean
  isMutating: boolean
  hasPriceIncreasesAfterCutoff: boolean
  hasPriceDrops: boolean
  hasLockedSavings: boolean
  openCart: () => void
  closeCart: () => void
  toggleCart: () => void
  openMarketList: () => void
  closeMarketList: () => void
  toggleMarketList: () => void
  addItem: (
    offering: GoalOffering,
    options?: {
      quantity?: number
      openDrawer?: boolean
    },
  ) => Promise<void>
  removeItem: (offeringId: number) => Promise<void>
  updateQuantity: (offeringId: number, delta: number) => Promise<void>
  setQuantity: (offeringId: number, quantity: number) => Promise<void>
  clearCart: () => Promise<void>
  clearMarketList: () => Promise<void>
  refreshMarketList: () => void
  totalCount: number
  subtotal: number // Authoritative total in NGN
  catalogSubtotal: number // Total at current catalog prices in NGN
  totalSavings: number // Savings in NGN
}

const MarketListContext = createContext<MarketListContextValue | undefined>(undefined)

function mapDtoToCartItem(dto: MarketListItemDto): CartItem {
  const lockedUnitNgn = Number(dto.lockedUnitPriceKobo) / 100
  const currentUnitNgn = Number(dto.currentUnitPriceKobo) / 100
  const prevUnitNgn =
    dto.previousUnitPriceKobo != null ? Number(dto.previousUnitPriceKobo) / 100 : null
  const lineTotalNgn = Number(dto.lineTotalKobo) / 100
  const savingsNgn = Number(dto.savingsKobo) / 100

  return {
    offeringId: dto.offeringId,
    offeringUuid: dto.offeringUuid,
    title: dto.title,
    subtitle: dto.subtitle,
    packSize: dto.packSize,
    subcategory: dto.subcategory,
    imageUrl: dto.imageUrl,
    price: lockedUnitNgn,
    currentCatalogPrice: currentUnitNgn,
    previousUnitPrice: prevUnitNgn,
    lineTotal: lineTotalNgn,
    savings: savingsNgn,
    originalPrice:
      dto.priceStatus === 'LOCKED_PROTECTED'
        ? currentUnitNgn
        : dto.priceStatus === 'PRICE_DROPPED' && prevUnitNgn
          ? prevUnitNgn
          : null,
    currency: dto.currency || 'NGN',
    quantity: dto.quantity,
    lockedQuantity: dto.lockedQuantity,
    overflowQuantity: dto.overflowQuantity,
    priceStatus: dto.priceStatus,
    priceChangeDirection: dto.priceChangeDirection,
    priceChangedAt: dto.priceChangedAt,
    cycleKey: dto.cycleKey,
    cycleDeliveryAt: dto.cycleDeliveryAt,
    cycleCutoffAt: dto.cycleCutoffAt,
    vendorId: dto.vendorId,
    vendorName: dto.vendorName,
    vendorVerified: true,
    type: 'PRODUCT',
    deliveryAvailable: dto.deliveryAvailable,
    deliveryCoverageType: dto.deliveryCoverageType,
    deliveryZones: dto.deliveryZones,
    vendorDefaultCoverage: dto.vendorDefaultCoverage,
    vendorDefaultZones: dto.vendorDefaultZones,
    voucherEligible: dto.voucherEligible,
  }
}

export const MarketListProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isLoggedIn, user } = useAuth()
  const queryClient = useQueryClient()
  const [isOpen, setIsOpen] = useState(false)

  const { data, isLoading } = useQuery<MarketListResponseDto>({
    queryKey: MARKET_LIST_QUERY_KEY,
    queryFn: fetchMarketList,
    enabled: Boolean(isLoggedIn || user),
    staleTime: 1000 * 30,
    refetchOnWindowFocus: true,
  })

  const setListCache = useCallback(
    (next: MarketListResponseDto) => {
      queryClient.setQueryData(MARKET_LIST_QUERY_KEY, next)
    },
    [queryClient],
  )

  const addMutation = useMutation({
    mutationFn: addMarketListItem,
    onSuccess: setListCache,
  })

  const updateMutation = useMutation({
    mutationFn: ({ offeringId, quantity }: { offeringId: number; quantity: number }) =>
      updateMarketListItem(offeringId, quantity),
    onSuccess: setListCache,
  })

  const removeMutation = useMutation({
    mutationFn: removeMarketListItem,
    onSuccess: setListCache,
  })

  const clearMutation = useMutation({
    mutationFn: clearMarketList,
    onSuccess: setListCache,
  })

  const isMutating =
    addMutation.isPending ||
    updateMutation.isPending ||
    removeMutation.isPending ||
    clearMutation.isPending

  const openMarketList = useCallback(() => {
    setIsOpen(true)
    queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
  }, [queryClient])

  const closeMarketList = useCallback(() => setIsOpen(false), [])
  const toggleMarketList = useCallback(() => setIsOpen((prev) => !prev), [])

  const rawItems = useMemo(() => data?.items || [], [data?.items])
  const items = useMemo(() => rawItems.map(mapDtoToCartItem), [rawItems])

  const addItem = useCallback(
    async (
      offering: GoalOffering,
      options?: {
        quantity?: number
        openDrawer?: boolean
      },
    ) => {
      if (!isOfferingMarketListEligible(offering)) {
        return
      }
      await addMutation.mutateAsync({
        offeringId: offering.id,
        offeringUuid: offering.uuid,
        quantity: options?.quantity ?? 1,
      })
      if (options?.openDrawer !== false) {
        setIsOpen(true)
      }
    },
    [addMutation],
  )

  const removeItem = useCallback(
    async (offeringId: number) => {
      await removeMutation.mutateAsync(offeringId)
    },
    [removeMutation],
  )

  const setQuantity = useCallback(
    async (offeringId: number, quantity: number) => {
      if (quantity <= 0) {
        await removeMutation.mutateAsync(offeringId)
        return
      }
      await updateMutation.mutateAsync({ offeringId, quantity })
    },
    [removeMutation, updateMutation],
  )

  const updateQuantity = useCallback(
    async (offeringId: number, delta: number) => {
      const existing = items.find((i) => i.offeringId === offeringId)
      if (!existing) return
      const nextQty = existing.quantity + delta
      if (nextQty <= 0) {
        await removeMutation.mutateAsync(offeringId)
      } else {
        await updateMutation.mutateAsync({ offeringId, quantity: nextQty })
      }
    },
    [items, removeMutation, updateMutation],
  )

  const clearAll = useCallback(async () => {
    await clearMutation.mutateAsync()
  }, [clearMutation])

  const refreshMarketList = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
  }, [queryClient])

  const totalCount = data?.totalCount ?? items.reduce((sum, i) => sum + i.quantity, 0)
  const subtotal = data ? Number(data.subtotalKobo) / 100 : 0
  const catalogSubtotal = data ? Number(data.catalogSubtotalKobo) / 100 : subtotal
  const totalSavings = data ? Number(data.totalSavingsKobo) / 100 : 0

  const value = useMemo<MarketListContextValue>(
    () => ({
      items,
      rawItems,
      activeCycle: data?.activeCycle ?? null,
      isOpen,
      isLoading,
      isMutating,
      hasPriceIncreasesAfterCutoff: Boolean(data?.hasPriceIncreasesAfterCutoff),
      hasPriceDrops: Boolean(data?.hasPriceDrops),
      hasLockedSavings: Boolean(data?.hasLockedSavings),
      openCart: openMarketList,
      closeCart: closeMarketList,
      toggleCart: toggleMarketList,
      openMarketList,
      closeMarketList,
      toggleMarketList,
      addItem,
      removeItem,
      updateQuantity,
      setQuantity,
      clearCart: clearAll,
      clearMarketList: clearAll,
      refreshMarketList,
      totalCount,
      subtotal,
      catalogSubtotal,
      totalSavings,
    }),
    [
      items,
      rawItems,
      data,
      isOpen,
      isLoading,
      isMutating,
      openMarketList,
      closeMarketList,
      toggleMarketList,
      addItem,
      removeItem,
      updateQuantity,
      setQuantity,
      clearAll,
      refreshMarketList,
      totalCount,
      subtotal,
      catalogSubtotal,
      totalSavings,
    ],
  )

  return (
    <MarketListContext.Provider value={value}>
      {children}
    </MarketListContext.Provider>
  )
}

export const CartProvider = MarketListProvider

export function useMarketList(): MarketListContextValue {
  const context = useContext(MarketListContext)
  if (!context) {
    throw new Error('useMarketList must be used within a MarketListProvider')
  }
  return context
}

export const useCart = useMarketList
