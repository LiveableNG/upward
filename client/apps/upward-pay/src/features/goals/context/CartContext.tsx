'use client'

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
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
import { getStoredDeliveryLocation } from '../utils/deliveryLocation'
import { getStoredPreferredCycleKey } from '../utils/estateDeliverySchedule'

export const MARKET_LIST_QUERY_KEY = ['commerce', 'market-list'] as const
const SYNC_DEBOUNCE_MS = 260

function createEmptyMarketListDto(
  activeCycle: MarketListCycleDto | null = null,
): MarketListResponseDto {
  return {
    items: [],
    totalCount: 0,
    subtotalKobo: '0',
    catalogSubtotalKobo: '0',
    totalSavingsKobo: '0',
    voucherEligibleSubtotalKobo: '0',
    availableVoucherKobo: '0',
    hasPriceIncreasesAfterCutoff: false,
    hasPriceDrops: false,
    hasLockedSavings: false,
    activeCycle,
  }
}

function recomputeMarketListDto(
  base: MarketListResponseDto | undefined,
  nextItems: MarketListItemDto[],
): MarketListResponseDto {
  const prev = base ?? createEmptyMarketListDto(null)
  let totalCount = 0
  let subtotalKobo = 0
  let catalogSubtotalKobo = 0
  let totalSavingsKobo = 0
  let voucherEligibleSubtotalKobo = 0
  let hasPriceIncreasesAfterCutoff = false
  let hasPriceDrops = false
  let hasLockedSavings = false

  for (const item of nextItems) {
    totalCount += item.quantity
    const lineKobo = Number(item.lineTotalKobo) || 0
    const catalogLineKobo = Number(item.catalogLineTotalKobo) || lineKobo
    const savingsKobo = Number(item.savingsKobo) || 0

    subtotalKobo += lineKobo
    catalogSubtotalKobo += catalogLineKobo
    totalSavingsKobo += savingsKobo
    if (item.voucherEligible) {
      voucherEligibleSubtotalKobo += lineKobo
    }
    if (item.priceStatus === 'PRICE_UPDATED_AFTER_CUTOFF') {
      hasPriceIncreasesAfterCutoff = true
    }
    if (item.priceStatus === 'PRICE_DROPPED') {
      hasPriceDrops = true
    }
    if (item.priceStatus === 'LOCKED_PROTECTED' && savingsKobo > 0) {
      hasLockedSavings = true
    }
  }

  return {
    ...prev,
    items: nextItems,
    totalCount,
    subtotalKobo: String(Math.round(subtotalKobo)),
    catalogSubtotalKobo: String(Math.round(catalogSubtotalKobo)),
    totalSavingsKobo: String(Math.round(totalSavingsKobo)),
    voucherEligibleSubtotalKobo: String(Math.round(voucherEligibleSubtotalKobo)),
    hasPriceIncreasesAfterCutoff,
    hasPriceDrops,
    hasLockedSavings,
  }
}

function buildOptimisticMarketListItem(
  offering: GoalOffering,
  quantity: number,
  activeCycle: MarketListCycleDto | null,
): MarketListItemDto {
  const unitPriceKobo = Math.round(Number(offering.price || 0) * 100)
  const lineTotalKobo = unitPriceKobo * quantity

  return {
    id: -offering.id,
    uuid: `optimistic-${offering.id}`,
    offeringId: offering.id,
    offeringUuid: offering.uuid || String(offering.id),
    title: offering.title || offering.name || '',
    subtitle: offering.subtitle ?? null,
    packSize: offering.packSize ?? null,
    subcategory: offering.subcategory ?? null,
    imageUrl: offering.imageUrl ?? null,
    currency: offering.currency || 'NGN',
    quantity,
    lockedQuantity: quantity,
    overflowQuantity: 0,
    lockedUnitPriceKobo: String(unitPriceKobo),
    currentUnitPriceKobo: String(unitPriceKobo),
    previousUnitPriceKobo: null,
    lineTotalKobo: String(lineTotalKobo),
    catalogLineTotalKobo: String(lineTotalKobo),
    savingsKobo: '0',
    priceStatus: 'UNCHANGED',
    priceChangeDirection: null,
    priceChangedAt: null,
    cycleKey: activeCycle?.cycleKey || '',
    cycleDeliveryAt: activeCycle?.deliveryAt || '',
    cycleCutoffAt: activeCycle?.cutoffAt || '',
    voucherEligible: Boolean(offering.voucherEligible),
    inStock: true,
    deliveryAvailable: true,
    deliveryCoverageType: offering.deliveryCoverageType,
    deliveryZones: offering.deliveryZones,
    vendorId: offering.vendorId ?? offering.vendor?.id ?? 0,
    vendorName: offering.vendor?.name || 'Kitovu Market',
    vendorSlug: offering.vendor?.slug || 'kitovu-market',
    vendorDefaultCoverage: offering.vendor?.defaultDeliveryCoverage,
    vendorDefaultZones: offering.vendor?.defaultDeliveryZones,
  }
}

function withUpdatedItemQuantity(
  item: MarketListItemDto,
  nextQty: number,
): MarketListItemDto {
  const lockedUnitKobo = Number(item.lockedUnitPriceKobo) || 0
  const currentUnitKobo = Number(item.currentUnitPriceKobo) || lockedUnitKobo
  const hasPriceDifference = currentUnitKobo !== lockedUnitKobo
  const nextLockedQty = hasPriceDifference
    ? Math.min(item.lockedQuantity || nextQty, nextQty)
    : nextQty
  const nextOverflowQty = hasPriceDifference ? Math.max(0, nextQty - nextLockedQty) : 0
  const nextLineTotalKobo =
    nextLockedQty * lockedUnitKobo + nextOverflowQty * currentUnitKobo
  const nextCatalogLineTotalKobo = nextQty * currentUnitKobo
  const nextSavingsKobo = Math.max(0, nextCatalogLineTotalKobo - nextLineTotalKobo)

  return {
    ...item,
    quantity: nextQty,
    lockedQuantity: nextLockedQty,
    overflowQuantity: nextOverflowQty,
    lineTotalKobo: String(Math.round(nextLineTotalKobo)),
    catalogLineTotalKobo: String(Math.round(nextCatalogLineTotalKobo)),
    savingsKobo: String(Math.round(nextSavingsKobo)),
  }
}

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

  // Per-item trailing debounce + sequence guard for 0ms optimistic cart responsiveness
  interface PendingItemSync {
    timerId: number | null
    targetQty: number
    existedOnServer: boolean
    offeringUuid?: string
  }

  const pendingSyncRef = useRef<Map<number, PendingItemSync>>(new Map())
  const globalSeqRef = useRef(0)
  const inFlightCountRef = useRef(0)
  const [syncPendingCount, setSyncPendingCount] = useState(0)

  const refreshSyncPendingCount = useCallback(() => {
    setSyncPendingCount(pendingSyncRef.current.size + inFlightCountRef.current)
  }, [])

  const applyServerSnapshotIfLatest = useCallback(
    (seq: number, serverData: MarketListResponseDto) => {
      // Only reconcile cache if no newer local edits occurred and no other debounced writes are pending
      if (seq === globalSeqRef.current && pendingSyncRef.current.size === 0) {
        setListCache(serverData)
      }
    },
    [setListCache],
  )

  const executeItemSync = useCallback(
    async (offeringId: number) => {
      const entry = pendingSyncRef.current.get(offeringId)
      if (!entry) return
      if (entry.timerId !== null) {
        window.clearTimeout(entry.timerId)
      }
      pendingSyncRef.current.delete(offeringId)

      const { targetQty, existedOnServer, offeringUuid } = entry
      // If user added & removed an item before it ever hit the server, skip the network call completely
      if (!existedOnServer && targetQty <= 0) {
        refreshSyncPendingCount()
        return
      }

      const seq = globalSeqRef.current
      inFlightCountRef.current += 1
      refreshSyncPendingCount()

      try {
        let serverData: MarketListResponseDto
        if (targetQty <= 0) {
          serverData = await removeMarketListItem(offeringId)
        } else if (!existedOnServer) {
          const storedLoc = getStoredDeliveryLocation()
          const preferredCycleKey = getStoredPreferredCycleKey(storedLoc.zoneTag) || undefined
          serverData = await addMarketListItem({
            offeringId,
            offeringUuid,
            quantity: targetQty,
            deliveryZoneTag:
              storedLoc.zoneTag && storedLoc.zoneTag !== 'UNCONFIGURED'
                ? storedLoc.zoneTag
                : undefined,
            preferredCycleKey,
          })
        } else {
          serverData = await updateMarketListItem(offeringId, targetQty)
        }
        applyServerSnapshotIfLatest(seq, serverData)
      } catch {
        // Resync from authoritative server state if persistence fails
        queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
        refreshSyncPendingCount()
      }
    },
    [applyServerSnapshotIfLatest, queryClient, refreshSyncPendingCount],
  )

  const scheduleItemSync = useCallback(
    (
      offeringId: number,
      targetQty: number,
      existedOnServer: boolean,
      offeringUuid?: string,
    ) => {
      const existing = pendingSyncRef.current.get(offeringId)
      if (existing?.timerId !== null && existing?.timerId !== undefined) {
        window.clearTimeout(existing.timerId)
      }

      const resolvedExistedOnServer = existing ? existing.existedOnServer : existedOnServer
      const resolvedOfferingUuid = offeringUuid ?? existing?.offeringUuid

      const timerId = window.setTimeout(() => {
        void executeItemSync(offeringId)
      }, SYNC_DEBOUNCE_MS)

      pendingSyncRef.current.set(offeringId, {
        timerId,
        targetQty,
        existedOnServer: resolvedExistedOnServer,
        offeringUuid: resolvedOfferingUuid,
      })
      refreshSyncPendingCount()
    },
    [executeItemSync, refreshSyncPendingCount],
  )

  const flushAllPendingSyncs = useCallback(async () => {
    const ids = Array.from(pendingSyncRef.current.keys())
    if (ids.length === 0) return
    await Promise.all(ids.map((id) => executeItemSync(id)))
  }, [executeItemSync])

  useEffect(() => {
    const syncMap = pendingSyncRef.current
    return () => {
      syncMap.forEach((entry) => {
        if (entry.timerId !== null) {
          window.clearTimeout(entry.timerId)
        }
      })
    }
  }, [])

  const clearMutation = useMutation({
    mutationFn: clearMarketList,
    onMutate: async () => {
      globalSeqRef.current += 1
      pendingSyncRef.current.forEach((entry) => {
        if (entry.timerId !== null) window.clearTimeout(entry.timerId)
      })
      pendingSyncRef.current.clear()
      refreshSyncPendingCount()
      await queryClient.cancelQueries({ queryKey: MARKET_LIST_QUERY_KEY })
      const prev = queryClient.getQueryData<MarketListResponseDto>(MARKET_LIST_QUERY_KEY)
      setListCache(recomputeMarketListDto(prev, []))
      return { prev }
    },
    onSuccess: setListCache,
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        setListCache(ctx.prev)
      } else {
        queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
      }
    },
  })

  const isMutating = syncPendingCount > 0 || clearMutation.isPending

  const openMarketList = useCallback(() => {
    setIsOpen(true)
    if (pendingSyncRef.current.size > 0) {
      void flushAllPendingSyncs()
    } else if (inFlightCountRef.current === 0) {
      queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
    }
  }, [flushAllPendingSyncs, queryClient])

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
      const addQty = Math.max(1, options?.quantity ?? 1)
      globalSeqRef.current += 1
      void queryClient.cancelQueries({ queryKey: MARKET_LIST_QUERY_KEY })

      const prev = queryClient.getQueryData<MarketListResponseDto>(MARKET_LIST_QUERY_KEY)
      const existingItem = prev?.items.find((i) => i.offeringId === offering.id)
      const existedOnServer = Boolean(existingItem && existingItem.id > 0)

      let nextQty = addQty
      let nextItems: MarketListItemDto[]
      if (existingItem) {
        nextQty = existingItem.quantity + addQty
        nextItems = (prev?.items || []).map((i) =>
          i.offeringId === offering.id ? withUpdatedItemQuantity(i, nextQty) : i,
        )
      } else {
        const optimisticItem = buildOptimisticMarketListItem(
          offering,
          addQty,
          prev?.activeCycle ?? null,
        )
        nextItems = [...(prev?.items || []), optimisticItem]
      }

      setListCache(recomputeMarketListDto(prev, nextItems))

      if (options?.openDrawer !== false) {
        setIsOpen(true)
      }

      scheduleItemSync(offering.id, nextQty, existedOnServer, offering.uuid)
    },
    [queryClient, scheduleItemSync, setListCache],
  )

  const setQuantity = useCallback(
    async (offeringId: number, quantity: number) => {
      const nextQty = Math.max(0, Math.floor(quantity))
      globalSeqRef.current += 1
      void queryClient.cancelQueries({ queryKey: MARKET_LIST_QUERY_KEY })

      const prev = queryClient.getQueryData<MarketListResponseDto>(MARKET_LIST_QUERY_KEY)
      const existingItem = prev?.items.find((i) => i.offeringId === offeringId)
      if (!existingItem) return

      const existedOnServer = existingItem.id > 0
      const nextItems =
        nextQty <= 0
          ? (prev?.items || []).filter((i) => i.offeringId !== offeringId)
          : (prev?.items || []).map((i) =>
              i.offeringId === offeringId ? withUpdatedItemQuantity(i, nextQty) : i,
            )

      setListCache(recomputeMarketListDto(prev, nextItems))
      scheduleItemSync(offeringId, nextQty, existedOnServer, existingItem.offeringUuid)
    },
    [queryClient, scheduleItemSync, setListCache],
  )

  const removeItem = useCallback(
    async (offeringId: number) => {
      await setQuantity(offeringId, 0)
    },
    [setQuantity],
  )

  const updateQuantity = useCallback(
    async (offeringId: number, delta: number) => {
      // Read live cache (not stale React render state) so rapid taps coalesce accurately
      const live = queryClient.getQueryData<MarketListResponseDto>(MARKET_LIST_QUERY_KEY)
      const existing = live?.items.find((i) => i.offeringId === offeringId)
      if (!existing) return
      await setQuantity(offeringId, existing.quantity + delta)
    },
    [queryClient, setQuantity],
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
