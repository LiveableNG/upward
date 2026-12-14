'use client'

import React, { useState, useMemo, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  ArrowUp,
  Search,
  Building,
  Target,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Layers,
  ChevronDown,
  Package,
  Wrench,
  ShoppingBag,
  ClipboardList,
  CalendarClock,
  SlidersHorizontal,
  Check,
  X,
  Home,
  HeartPulse,
  Briefcase,
  BookOpen,
  Dumbbell,
  Car,
  Music,
  Utensils,
  Bed,
  Loader2,
  CreditCard,
  TrendingUp,
  Coins,
  Award,
  GraduationCap,
  Code,
  Laptop,
  Plane,
  Gift,
  Tag,
  Shirt,
  Mic,
  Palette,
  Shield,
  Wallet,
  MapPin,
} from 'lucide-react'
import {
  useGoalCategories,
  useInfinitePublicOfferings,
  useUserGoals,
  useSetUserGoals,
} from '../hooks/useGoals'
import { useTenantOrders, useCommerceWallet } from '../hooks/useCommerceOrders'
import { CommerceWalletSheet } from './CommerceWalletSheet'
import {
  getRecommendedOfferings,
  type RecommendedOfferingItem,
} from '../utils/recommendationEngine'
import { OfferingCard, formatOfferingPrice } from './OfferingCard'
import {
  getGoalTitle,
  getCategoryTitle,
  isOfferingMarketListEligible,
  type GoalCategory,
  type UserGoal,
  type Goal,
  type GoalOffering,
  type OfferingType,
} from '../types/goals.types'
import { useAuth } from '@/features/auth/AuthContext'
import {
  type UserDeliveryLocation,
  getStoredDeliveryLocation,
  saveStoredDeliveryLocation,
  DELIVERY_LOCATION_CHANGE_EVENT,
  OTHER_DELIVERY_LOCATION,
  hasConfirmedDeliveryLocation,
  markDeliveryLocationConfirmed,
} from '../utils/deliveryLocation'
import { fetchDeliveryZones, type DeliveryZoneConfig } from '../services/goalsService'
import { updateMarketListSchedule } from '../services/commerceService'
import {
  resolveUpcomingEstateSlots,
  formatDeliveryDaysSummary,
  getStoredPreferredCycleKey,
  savePreferredCycleKey,
  DELIVERY_CYCLE_CHANGE_EVENT,
} from '../utils/estateDeliverySchedule'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useToast } from '@/components/common/Toast'
import { useMarketList } from '../context/CartContext'
import '../styles/goals.css'

export function getGoalIconComponent(iconName?: string | null, slug?: string) {
  const name = `${iconName || ''} ${slug || ''}`.toLowerCase()
  if (name.includes('credit') || name.includes('rent-now')) {
    return CreditCard
  }
  if (
    name.includes('home') ||
    name.includes('decor') ||
    name.includes('kitchen') ||
    name.includes('apartment') ||
    name.includes('clean') ||
    name.includes('sofa')
  ) {
    return Home
  }
  if (name.includes('save') || name.includes('invest') || name.includes('coin') || name.includes('income')) {
    return TrendingUp
  }
  if (name.includes('award') || name.includes('cert') || name.includes('licence') || name.includes('exam')) {
    return Award
  }
  if (name.includes('grad') || name.includes('degree') || name.includes('child') || name.includes('school')) {
    return GraduationCap
  }
  if (name.includes('code') || name.includes('program') || name.includes('tech')) {
    return Code
  }
  if (name.includes('laptop') || name.includes('remote') || name.includes('digital')) {
    return Laptop
  }
  if (name.includes('plane') || name.includes('travel') || name.includes('abroad')) {
    return Plane
  }
  if (name.includes('gift')) {
    return Gift
  }
  if (name.includes('tag') || name.includes('pay-less') || name.includes('spend')) {
    return Tag
  }
  if (name.includes('shirt') || name.includes('laundry')) {
    return Shirt
  }
  if (name.includes('shop') || name.includes('grocery')) {
    return ShoppingBag
  }
  if (name.includes('mic') || name.includes('speak') || name.includes('presentation')) {
    return Mic
  }
  if (name.includes('palette') || name.includes('paint') || name.includes('creative')) {
    return Palette
  }
  if (name.includes('shield') || name.includes('martial') || name.includes('karate')) {
    return Shield
  }
  if (name.includes('fitness') || name.includes('gym') || name.includes('weight') || name.includes('sport')) {
    return Dumbbell
  }
  if (name.includes('health') || name.includes('eat') || name.includes('wellness')) {
    return HeartPulse
  }
  if (
    name.includes('career') ||
    name.includes('work') ||
    name.includes('business') ||
    name.includes('office')
  ) {
    return Briefcase
  }
  if (name.includes('book') || name.includes('read') || name.includes('study') || name.includes('english')) {
    return BookOpen
  }
  if (name.includes('drive') || name.includes('car') || name.includes('move') || name.includes('commute')) {
    return Car
  }
  if (name.includes('music') || name.includes('piano') || name.includes('instrument')) {
    return Music
  }
  if (name.includes('sparkle') || name.includes('custom') || name.includes('goal')) {
    return Target
  }
  return Target
}

const EMPTY_CATEGORIES: GoalCategory[] = []
const EMPTY_OFFERINGS: GoalOffering[] = []
const EMPTY_USER_GOALS: UserGoal[] = []

const TYPE_FILTER_OPTIONS: Array<{
  type: OfferingType
  label: string
  icon: React.ComponentType<{ size?: number }>
}> = [
  { type: 'PACKAGE', label: 'Packs & Sets', icon: Package },
  { type: 'BUNDLE', label: 'Bundle Sets', icon: Layers },
  { type: 'SERVICE', label: 'Services', icon: Wrench },
  { type: 'PRODUCT', label: 'Single Items', icon: ShoppingBag },
]

export const LifestyleDiscoveryScreen: React.FC = () => {
  const router = useRouter()
  const searchParams = useSearchParams()
  const marketList = useMarketList()
  const { success, error: toastError } = useToast()

  // Auto-open Market List drawer when deep-linked from push/email reminders (?marketList=open)
  useEffect(() => {
    if (searchParams?.get('marketList') === 'open') {
      marketList.openMarketList()
    }
  }, [searchParams, marketList])

  // Queries
  const {
    data: categories = EMPTY_CATEGORIES,
    isLoading: isCategoriesLoading,
    error: categoriesError,
    refetch: refetchCategories,
  } = useGoalCategories()

  const {
    data: offeringsPages,
    isLoading: isOfferingsLoading,
    error: offeringsError,
    refetch: refetchOfferings,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfinitePublicOfferings()

  const offerings = useMemo<GoalOffering[]>(() => {
    if (!offeringsPages?.pages?.length) return EMPTY_OFFERINGS
    const seen = new Set<number>()
    const merged: GoalOffering[] = []
    for (const page of offeringsPages.pages) {
      for (const item of page.data || []) {
        if (!seen.has(item.id)) {
          seen.add(item.id)
          merged.push(item)
        }
      }
    }
    return merged
  }, [offeringsPages])

  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const sentinel = loadMoreRef.current
    if (!sentinel || !hasNextPage || isFetchingNextPage) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage()
        }
      },
      { rootMargin: '250px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const { data: userGoals = EMPTY_USER_GOALS, isLoading: isUserGoalsLoading } = useUserGoals()
  const setGoalsMutation = useSetUserGoals()
  const { data: tenantOrdersData } = useTenantOrders({ take: 20 })

  const activeOrdersCount = useMemo(() => {
    const orders = tenantOrdersData?.orders || []
    return orders.filter((ord) => {
      if (['CANCELLED', 'REFUNDED'].includes(ord.status)) return false
      return !['DELIVERED', 'SERVICE_COMPLETED', 'RECEIVED_CONFIRMED'].includes(ord.primaryStatus)
    }).length
  }, [tenantOrdersData])

  const { user } = useAuth()
  const userAddress = user?.properties?.[0]?.address
  const [deliveryLocation, setDeliveryLocation] = useState<UserDeliveryLocation>(() =>
    getStoredDeliveryLocation(userAddress),
  )
  const [availableZones, setAvailableZones] = useState<DeliveryZoneConfig[]>([])
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false)
  const [prevUserAddress, setPrevUserAddress] = useState(userAddress)
  if (userAddress !== prevUserAddress) {
    setPrevUserAddress(userAddress)
    if (userAddress && hasConfirmedDeliveryLocation(user?.uuid)) {
      setDeliveryLocation(getStoredDeliveryLocation(userAddress))
    }
  }

  // Sync live delivery zones & prompt first-visit / freshly logged-in users to pick their location
  useEffect(() => {
    let isMounted = true
    fetchDeliveryZones()
      .then((zones) => {
        if (!isMounted || !zones || zones.length === 0) return
        setAvailableZones(zones)

        const confirmed = hasConfirmedDeliveryLocation(user?.uuid)
        if (!confirmed) {
          setIsLocationModalOpen(true)
          return
        }

        setDeliveryLocation((prev) => {
          if (prev.zoneTag === 'OTHER') {
            return { ...OTHER_DELIVERY_LOCATION }
          }
          const matched = zones.find((z) => z.tag === prev.zoneTag)
          if (matched) {
            const updated: UserDeliveryLocation = {
              ...prev,
              isDelivering: matched.isDelivering,
              pauseReason: matched.pauseReason,
              zoneName: matched.name,
              deliveryFeeKobo: matched.deliveryFeeKobo,
              deliveryDaysOfMonth: matched.deliveryDaysOfMonth,
              scheduledDeliveryDates: matched.scheduledDeliveryDates,
              cutoffHoursBeforeDelivery: matched.cutoffHoursBeforeDelivery,
            }
            saveStoredDeliveryLocation(updated)
            return updated
          }

          // Previously saved zone no longer exists -> ask user to pick again
          setIsLocationModalOpen(true)
          return prev
        })
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [user?.uuid])

  const isDeliverySupported =
    deliveryLocation.zoneTag !== 'OTHER' &&
    deliveryLocation.zoneTag !== 'UNCONFIGURED' &&
    deliveryLocation.isDelivering !== false

  const handleChooseEstateZone = (zone: DeliveryZoneConfig) => {
    const updated: UserDeliveryLocation = {
      address: zone.areasCovered?.split(',')?.[0]?.trim() || zone.name,
      label: zone.name,
      zoneTag: zone.tag,
      zoneName: zone.name,
      state: zone.state,
      isDelivering: zone.isDelivering,
      isEstateScoped: zone.isEstateScoped,
      pauseReason: zone.pauseReason,
      deliveryFeeKobo: zone.deliveryFeeKobo,
      deliveryDaysOfMonth: zone.deliveryDaysOfMonth,
      scheduledDeliveryDates: zone.scheduledDeliveryDates,
      cutoffHoursBeforeDelivery: zone.cutoffHoursBeforeDelivery,
    }
    setDeliveryLocation(updated)
    saveStoredDeliveryLocation(updated)
    markDeliveryLocationConfirmed(user?.uuid)
    setIsLocationModalOpen(false)

    const nextSlots = resolveUpcomingEstateSlots({
      deliveryDaysOfMonth: zone.deliveryDaysOfMonth,
      scheduledDeliveryDates: zone.scheduledDeliveryDates,
      cutoffHoursBeforeDelivery: zone.cutoffHoursBeforeDelivery ?? 72,
    })
    const firstSlot = nextSlots[0]
    if (firstSlot) {
      setPreferredCycleKey(firstSlot.cycleKey)
      savePreferredCycleKey(zone.tag, firstSlot.cycleKey)
      if (marketList.totalCount > 0) {
        void updateMarketListSchedule({
          deliveryZoneTag: zone.tag,
          preferredCycleKey: firstSlot.cycleKey,
        }).catch(() => {})
      }
    }
  }

  const handleChooseOtherLocation = () => {
    setDeliveryLocation({ ...OTHER_DELIVERY_LOCATION })
    saveStoredDeliveryLocation({ ...OTHER_DELIVERY_LOCATION })
    markDeliveryLocationConfirmed(user?.uuid)
    setIsLocationModalOpen(false)
  }

  // Keep Lifestyle page estate instantly synced when location changes in CartDrawer or Location Picker
  useEffect(() => {
    const handleLocationSync = (e: Event) => {
      const next = (e as CustomEvent<UserDeliveryLocation>).detail
      if (!next?.zoneTag) return
      setDeliveryLocation((prev) =>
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

  // Per-estate scheduled delivery slots (handles 72h cutoff, short months, and year rollovers)
  const estateDeliverySlots = useMemo(
    () =>
      resolveUpcomingEstateSlots({
        deliveryDaysOfMonth: deliveryLocation.deliveryDaysOfMonth,
        scheduledDeliveryDates: deliveryLocation.scheduledDeliveryDates,
        cutoffHoursBeforeDelivery: deliveryLocation.cutoffHoursBeforeDelivery ?? 72,
      }),
    [
      deliveryLocation.deliveryDaysOfMonth,
      deliveryLocation.scheduledDeliveryDates,
      deliveryLocation.cutoffHoursBeforeDelivery,
    ],
  )

  const [preferredCycleKey, setPreferredCycleKey] = useState<string | null>(null)

  useEffect(() => {
    setPreferredCycleKey(getStoredPreferredCycleKey(deliveryLocation.zoneTag))
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ zoneTag: string; cycleKey: string }>).detail
      if (detail?.zoneTag === deliveryLocation.zoneTag?.toUpperCase()) {
        setPreferredCycleKey(detail.cycleKey)
      }
    }
    window.addEventListener(DELIVERY_CYCLE_CHANGE_EVENT, handleSync)
    return () => window.removeEventListener(DELIVERY_CYCLE_CHANGE_EVENT, handleSync)
  }, [deliveryLocation.zoneTag])

  const selectedDeliverySlot = useMemo(() => {
    if (estateDeliverySlots.length === 0) return null
    return (
      estateDeliverySlots.find((s) => s.cycleKey === preferredCycleKey) ||
      estateDeliverySlots[0] ||
      null
    )
  }, [estateDeliverySlots, preferredCycleKey])

  const handleSelectDeliverySlot = (cycleKey: string) => {
    setPreferredCycleKey(cycleKey)
    if (deliveryLocation.zoneTag) {
      savePreferredCycleKey(deliveryLocation.zoneTag, cycleKey)
      if (marketList.totalCount > 0) {
        void updateMarketListSchedule({
          deliveryZoneTag: deliveryLocation.zoneTag,
          preferredCycleKey: cycleKey,
        }).catch(() => {})
      }
    }
  }

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<OfferingType | 'ALL'>('ALL')
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('ALL')
  const [sortBy, setSortBy] = useState<'CURATED' | 'PRICE_ASC' | 'PRICE_DESC'>('CURATED')

  const queryCategoryParam = searchParams?.get('category') || searchParams?.get('cat') || 'ALL'
  const isQueryGoalsOpen = searchParams?.get('goals') === 'open'
  const queryGoalId = searchParams?.get('goalId')
  const queryGoalSlug = searchParams?.get('goal')
  const parsedQueryGoalId = queryGoalId ? Number(queryGoalId) : null

  // Flat list of all system goals from published categories
  const allSystemGoals = useMemo(() => {
    return categories.flatMap((cat) =>
      (cat.goals || []).map((g) => ({
        ...g,
        categorySlug: cat.slug,
        categoryTitle: cat.title || cat.name,
      })),
    )
  }, [categories])

  // Resolve category slug taking into account aliases or fallback from queryGoalSlug
  const resolvedCategorySlug = useMemo(() => {
    if (queryCategoryParam && queryCategoryParam !== 'ALL') {
      const directMatch = categories.find(
        (c) => c.slug.toLowerCase() === queryCategoryParam.toLowerCase() || String(c.id) === queryCategoryParam,
      )
      if (directMatch) return directMatch.slug

      const alias = queryCategoryParam.toLowerCase()
      if (['home-and-lifestyle', 'home-lifestyle', 'lifestyle', 'home'].includes(alias)) {
        const homeCat = categories.find(
          (c) => c.slug === 'housing' || (c.title && c.title.toLowerCase().includes('home')),
        )
        if (homeCat) return homeCat.slug
      }
      return queryCategoryParam
    }

    // If no category param was specified but a goal slug is provided (e.g. goal=improve-my-home-feel),
    // resolve to that goal's parent category
    if (queryGoalSlug && allSystemGoals.length > 0) {
      const match = allSystemGoals.find((g) => g.slug === queryGoalSlug)
      if (match?.categorySlug) return match.categorySlug
    }

    return 'ALL'
  }, [queryCategoryParam, queryGoalSlug, allSystemGoals, categories])

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(resolvedCategorySlug)

  const [prevResolvedCategorySlug, setPrevResolvedCategorySlug] = useState(resolvedCategorySlug)
  if (resolvedCategorySlug !== prevResolvedCategorySlug) {
    setPrevResolvedCategorySlug(resolvedCategorySlug)
    setSelectedCategorySlug(resolvedCategorySlug)
  }

  const initialGoalId = useMemo<number | 'ALL'>(() => {
    if (parsedQueryGoalId && !isNaN(parsedQueryGoalId)) {
      return parsedQueryGoalId
    }
    return 'ALL'
  }, [parsedQueryGoalId])

  const [isGoalSheetOpen, setIsGoalSheetOpen] = useState(() => isQueryGoalsOpen)
  const [isWalletSheetOpen, setIsWalletSheetOpen] = useState(false)
  const { data: commerceWallet } = useCommerceWallet(true)
  const walletAvailableNaira = Math.floor(Number(commerceWallet?.availableBalanceKobo || 0) / 100)
  const walletEscrowNaira = Math.floor(Number(commerceWallet?.escrowBalanceKobo || 0) / 100)
  const [selectedActiveGoalId, setSelectedActiveGoalId] = useState<number | 'ALL'>(initialGoalId)

  // Spring bounce feedback on Market List pill whenever an item is added
  const prevMarketListCountRef = useRef(marketList.totalCount)
  const bounceTimeoutRef = useRef<number | null>(null)
  const [isMarketListBouncing, setIsMarketListBouncing] = useState(false)

  // Fixed floating action bar (same seamless pattern as bundle-showcase__sticky-bar)
  const headerTopBarRef = useRef<HTMLDivElement | null>(null)
  const [showFloatingActions, setShowFloatingActions] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const target = headerTopBarRef.current
    if (!target) return

    let rafId: number | null = null

    const updateVisibility = () => {
      rafId = null
      const rect = target.getBoundingClientRect()
      // Show floating labeled pills once the in-page top bar scrolls out of view
      setShowFloatingActions(rect.bottom < 8)
    }

    const scheduleUpdate = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(updateVisibility)
    }

    updateVisibility()

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            () => {
              scheduleUpdate()
            },
            { threshold: [0, 1] },
          )
        : null

    observer?.observe(target)
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    document.addEventListener('scroll', scheduleUpdate, { passive: true, capture: true })

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      observer?.disconnect()
      window.removeEventListener('scroll', scheduleUpdate)
      document.removeEventListener('scroll', scheduleUpdate, { capture: true })
    }
  }, [])

  useEffect(() => {
    const prev = prevMarketListCountRef.current
    const curr = marketList.totalCount
    prevMarketListCountRef.current = curr

    if (curr > prev) {
      if (bounceTimeoutRef.current !== null) {
        window.clearTimeout(bounceTimeoutRef.current)
      }
      setIsMarketListBouncing(false)
      const rafId = window.requestAnimationFrame(() => {
        setIsMarketListBouncing(true)
        bounceTimeoutRef.current = window.setTimeout(() => {
          setIsMarketListBouncing(false)
          bounceTimeoutRef.current = null
        }, 520)
      })
      return () => window.cancelAnimationFrame(rafId)
    }
  }, [marketList.totalCount])

  useEffect(() => {
    return () => {
      if (bounceTimeoutRef.current !== null) {
        window.clearTimeout(bounceTimeoutRef.current)
      }
    }
  }, [])

  const [prevInitialGoalId, setPrevInitialGoalId] = useState(initialGoalId)
  if (initialGoalId !== prevInitialGoalId) {
    setPrevInitialGoalId(initialGoalId)
    setSelectedActiveGoalId(initialGoalId)
  }

  // Active user goals
  const activeUserGoals = useMemo(
    () =>
      userGoals.filter(
        (ug): ug is typeof ug & { goalId: number } =>
          ug.status === 'ACTIVE' && typeof ug.goalId === 'number' && !!ug.goal,
      ),
    [userGoals],
  )
  const hasSelectedGoals = activeUserGoals.length > 0
  const totalGoalsCount = useMemo(
    () => categories.reduce((acc, cat) => acc + (cat.goals?.length || 0), 0),
    [categories],
  )
  const hasNoGoals = !isCategoriesLoading && totalGoalsCount === 0
  // Note: Alliance marketplace integration paused; keep UI code intact below for future enablement
  const showAllianceBanner = false

  // Robust cross-platform body scroll lock
  useBodyScrollLock(isGoalSheetOpen)

  // Sync draftGoalIds during render when active goals change
  const activeGoalIdsKey = useMemo(
    () =>
      userGoals
        .filter((ug): ug is typeof ug & { goalId: number } => ug.status === 'ACTIVE' && typeof ug.goalId === 'number')
        .map((ug) => ug.goalId)
        .sort((a, b) => a - b)
        .join(','),
    [userGoals],
  )

  const [draftGoalIds, setDraftGoalIds] = useState<Set<number>>(() => {
    const activeIds = userGoals
      .filter((ug): ug is typeof ug & { goalId: number } => ug.status === 'ACTIVE' && typeof ug.goalId === 'number')
      .map((ug) => ug.goalId)
    return new Set<number>(activeIds)
  })

  const [prevActiveGoalIdsKey, setPrevActiveGoalIdsKey] = useState(activeGoalIdsKey)
  if (activeGoalIdsKey !== prevActiveGoalIdsKey) {
    setPrevActiveGoalIdsKey(activeGoalIdsKey)
    const activeIds = userGoals
      .filter((ug): ug is typeof ug & { goalId: number } => ug.status === 'ACTIVE' && typeof ug.goalId === 'number')
      .map((ug) => ug.goalId)
    setDraftGoalIds(new Set<number>(activeIds))
  }

  const openGoalSheet = () => {
    const activeIds = userGoals
      .filter((ug): ug is typeof ug & { goalId: number } => ug.status === 'ACTIVE' && typeof ug.goalId === 'number')
      .map((ug) => ug.goalId)
    setDraftGoalIds(new Set<number>(activeIds))
    setIsGoalSheetOpen(true)
  }

  const closeGoalSheet = () => {
    setIsGoalSheetOpen(false)
    if (searchParams?.get('goals') === 'open') {
      router.replace('/dashboard/lifestyle', { scroll: false })
    }
  }

  const toggleDraftGoal = (
    goalId: number,
    categoryGoals: Array<{ id: number }>,
    catTitle: string,
  ) => {
    setDraftGoalIds((prev) => {
      const next = new Set(prev)
      if (next.has(goalId)) {
        next.delete(goalId)
      } else {
        const countInCat = categoryGoals.filter((g) => next.has(g.id)).length
        if (countInCat >= 3) {
          toastError(`You can select up to 3 goals in ${catTitle}.`)
          return prev
        }
        next.add(goalId)
      }
      return next
    })
  }

  const handleSaveGoals = async () => {
    try {
      const goalIds = Array.from(draftGoalIds)
      await setGoalsMutation.mutateAsync({ goalIds })
      if (
        selectedActiveGoalId !== 'ALL' &&
        !draftGoalIds.has(selectedActiveGoalId)
      ) {
        setSelectedActiveGoalId('ALL')
      }
      success('Lifestyle preferences updated')
      closeGoalSheet()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toastError(error?.message || 'Unable to update goals right now.')
    }
  }

  // Personalized & filtered offerings
  const displayItems = useMemo<RecommendedOfferingItem[]>(() => {
    const base = getRecommendedOfferings(offerings, userGoals, categories, {
      categorySlug: selectedCategorySlug,
      typeFilter: selectedType,
      searchQuery,
    })
    if (selectedCategorySlug === 'market' && selectedSubcategory !== 'ALL') {
      return base.filter((i) => i.offering.subcategory === selectedSubcategory)
    }
    return base
  }, [offerings, userGoals, categories, selectedCategorySlug, selectedType, searchQuery, selectedSubcategory])

  const marketSubcategories = useMemo<string[]>(() => {
    if (selectedCategorySlug !== 'market') return []
    const set = new Set<string>()
    for (const o of offerings) {
      if (o.subcategory) set.add(o.subcategory)
    }
    return Array.from(set)
  }, [offerings, selectedCategorySlug])

  // Rank type filter chips dynamically by available offering count (highest first)
  const sortedTypeFilters = useMemo(() => {
    const typeCounts: Record<OfferingType, number> = {
      PACKAGE: 0,
      BUNDLE: 0,
      SERVICE: 0,
      PRODUCT: 0,
    }
    const scopedItems = getRecommendedOfferings(offerings, userGoals, categories, {
      categorySlug: selectedCategorySlug,
      typeFilter: 'ALL',
      searchQuery,
    })
    for (const item of scopedItems) {
      const t = item.offering.type
      if (t in typeCounts) {
        typeCounts[t] += 1
      }
    }
    return [...TYPE_FILTER_OPTIONS].sort((a, b) => typeCounts[b.type] - typeCounts[a.type])
  }, [offerings, userGoals, categories, selectedCategorySlug, searchQuery])

  // Promoted / Spotlight bundle (E-Commerce Featured Hero)
  const spotlightOffering = useMemo<GoalOffering | undefined>(() => {
    return offerings.find((o) => (o.status === 'PUBLISHED' || !o.status) && o.isPromoted)
  }, [offerings])

  const isLoading = isCategoriesLoading || isOfferingsLoading

  const isSpotlightInCategory = useMemo(() => {
    if (!spotlightOffering || selectedCategorySlug === 'ALL') return true
    const targetCat = categories.find(
      (c) => c.slug === selectedCategorySlug || String(c.id) === selectedCategorySlug,
    )
    const catGoalIds = new Set(targetCat?.goals?.map((g) => g.id) || [])
    const offeringGoalLinks = spotlightOffering.goalLinks || (spotlightOffering as any).goals || []
    return offeringGoalLinks.some((l: any) => {
      if (catGoalIds.has(l.goalId)) return true
      if (l.goal?.categoryId && targetCat && l.goal.categoryId === targetCat.id) return true
      if (l.goal?.category?.slug === selectedCategorySlug) return true
      return false
    })
  }, [spotlightOffering, selectedCategorySlug, categories])

  const showSpotlightHero =
    !isLoading &&
    Boolean(spotlightOffering) &&
    !searchQuery &&
    selectedType === 'ALL' &&
    (selectedCategorySlug === 'ALL' || isSpotlightInCategory)

  // If spotlight hero is active, avoid duplicating the exact same offering as item #1 in the grid
  const gridItems = useMemo<RecommendedOfferingItem[]>(() => {
    let list =
      showSpotlightHero && spotlightOffering
        ? displayItems.filter(
            (item) =>
              item.offering.id !== spotlightOffering.id &&
              item.offering.uuid !== spotlightOffering.uuid,
          )
        : displayItems

    if (sortBy === 'PRICE_ASC') {
      list = [...list].sort(
        (a, b) => Number(a.offering.price ?? Infinity) - Number(b.offering.price ?? Infinity),
      )
    } else if (sortBy === 'PRICE_DESC') {
      list = [...list].sort(
        (a, b) => Number(b.offering.price ?? -1) - Number(a.offering.price ?? -1),
      )
    }
    return list
  }, [displayItems, showSpotlightHero, spotlightOffering, sortBy])

  // Separated Vertical Shelves for default Explore view (prevents mixing Services with Kitovu Market items)
  const isDefaultExploreView =
    selectedCategorySlug === 'ALL' &&
    selectedType === 'ALL' &&
    !searchQuery.trim() &&
    selectedActiveGoalId === 'ALL'

  const marketShelfItems = useMemo(
    () => gridItems.filter((i) => isOfferingMarketListEligible(i.offering)),
    [gridItems],
  )
  const serviceShelfItems = useMemo(
    () => gridItems.filter((i) => i.offering.type === 'SERVICE'),
    [gridItems],
  )
  const otherShelfItems = useMemo(
    () =>
      gridItems.filter(
        (i) => !isOfferingMarketListEligible(i.offering) && i.offering.type !== 'SERVICE',
      ),
    [gridItems],
  )

  const activeCategory = useMemo(() => {
    if (selectedCategorySlug === 'ALL') return null
    return categories.find(
      (c) => c.slug === selectedCategorySlug || String(c.id) === selectedCategorySlug,
    )
  }, [categories, selectedCategorySlug])

  const catalogGridTopRef = useRef<HTMLDivElement | null>(null)

  const handleCategoryChange = (slug: string) => {
    const prevSlug = selectedCategorySlug
    setSelectedCategorySlug(slug)
    if (selectedActiveGoalId !== 'ALL') {
      setSelectedActiveGoalId('ALL')
    }
    if (slug === 'ALL') {
      if (searchParams?.get('category') || searchParams?.get('cat') || searchParams?.get('goal')) {
        router.replace('/dashboard/lifestyle', { scroll: false })
      }
    } else if (prevSlug === 'ALL') {
      // Push so iOS swipe-back / Android back button returns naturally to Marketplace overview
      router.push(`/dashboard/lifestyle?category=${encodeURIComponent(slug)}`, { scroll: false })
    } else {
      router.replace(`/dashboard/lifestyle?category=${encodeURIComponent(slug)}`, { scroll: false })
    }
  }

  const handleResetToMarketplace = () => {
    setSelectedSubcategory('ALL')
    setSearchQuery('')
    setSelectedType('ALL')
    setSelectedActiveGoalId('ALL')
    setSelectedCategorySlug('ALL')
    if (
      searchParams?.get('category') ||
      searchParams?.get('cat') ||
      searchParams?.get('goal') ||
      searchParams?.get('goalId')
    ) {
      router.replace('/dashboard/lifestyle', { scroll: false })
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Reset Marketplace view when user taps "Explore" in BottomNav while already on Lifestyle
  useEffect(() => {
    const onExploreReset = () => {
      handleResetToMarketplace()
    }
    window.addEventListener('upward-explore-reset', onExploreReset)
    return () => window.removeEventListener('upward-explore-reset', onExploreReset)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const handleOfferingClick = (offering: GoalOffering) => {
    const identifier = offering.uuid || offering.slug || String(offering.id)
    router.push(`/dashboard/lifestyle?id=${encodeURIComponent(identifier)}`, { scroll: false })
  }

  return (
    <div className="lifestyle-discovery">
      {/* Fixed Floating Category Catalog Bar (portaled to body so ancestor overflow:hidden never breaks pinning on scroll) */}
      {mounted &&
        selectedCategorySlug !== 'ALL' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`lifestyle-discovery__catalog-bar lifestyle-discovery__catalog-bar--fixed ${
              showFloatingActions ? 'lifestyle-discovery__catalog-bar--visible' : ''
            }`}
            role="region"
            aria-label="Pinned category navigation and search"
            aria-hidden={!showFloatingActions}
          >
            <div className="lifestyle-discovery__catalog-bar-inner">
              <div className="lifestyle-discovery__catalog-bar-row">
                <button
                  type="button"
                  tabIndex={showFloatingActions ? 0 : -1}
                  className="lifestyle-discovery__back-btn"
                  onClick={handleResetToMarketplace}
                  aria-label="Back to Marketplace"
                >
                  <ArrowLeft size={18} />
                </button>

                <div className="lifestyle-discovery__catalog-search">
                  <Search size={15} className="lifestyle-discovery__search-icon" />
                  <input
                    type="text"
                    tabIndex={showFloatingActions ? 0 : -1}
                    placeholder={`Search ${activeCategory?.title || activeCategory?.name || 'items'}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="lifestyle-discovery__catalog-search-input"
                    aria-label="Search items in category"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      tabIndex={showFloatingActions ? 0 : -1}
                      className="lifestyle-discovery__search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {selectedCategorySlug === 'market' && marketSubcategories.length > 0 && (
                <div className="lifestyle-discovery__catalog-chips" role="tablist" aria-label="Market aisles">
                  <button
                    type="button"
                    role="tab"
                    tabIndex={showFloatingActions ? 0 : -1}
                    aria-selected={selectedSubcategory === 'ALL'}
                    className={`lifestyle-discovery__type-chip ${
                      selectedSubcategory === 'ALL' ? 'lifestyle-discovery__type-chip--active' : ''
                    }`}
                    onClick={() => {
                      setSelectedSubcategory('ALL')
                      catalogGridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }}
                  >
                    All Market
                  </button>
                  {marketSubcategories.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      role="tab"
                      tabIndex={showFloatingActions ? 0 : -1}
                      aria-selected={selectedSubcategory === sub}
                      className={`lifestyle-discovery__type-chip ${
                        selectedSubcategory === sub ? 'lifestyle-discovery__type-chip--active' : ''
                      }`}
                      onClick={() => {
                        setSelectedSubcategory(sub)
                        catalogGridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      {/* Subtle Floating Back-to-Top button when deep inside a category catalog */}
      {mounted &&
        selectedCategorySlug !== 'ALL' &&
        showFloatingActions &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            className="lifestyle-discovery__scroll-top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll back to top"
          >
            <ArrowUp size={18} />
          </button>,
          document.body,
        )}

      {/* Fixed Floating Action Bar — only shown on scroll in overview when user has active orders (hidden inside category view to avoid colliding with sticky catalog bar) */}
      {mounted &&
        activeOrdersCount > 0 &&
        selectedCategorySlug === 'ALL' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`lifestyle-discovery__floating-bar ${
              showFloatingActions ? 'lifestyle-discovery__floating-bar--visible' : ''
            }`}
            aria-hidden={!showFloatingActions}
          >
            <div className="lifestyle-discovery__floating-inner">
              <button
                type="button"
                tabIndex={showFloatingActions ? 0 : -1}
                className={`lifestyle-discovery__floating-pill ${
                  walletAvailableNaira > 0 || walletEscrowNaira > 0
                    ? 'lifestyle-discovery__floating-pill--active'
                    : ''
                }`}
                onClick={() => setIsWalletSheetOpen(true)}
                aria-label={
                  walletAvailableNaira > 0
                    ? `Shopping Wallet, balance ₦${walletAvailableNaira.toLocaleString('en-NG')}`
                    : 'Open Shopping Wallet'
                }
              >
                <Wallet size={15} strokeWidth={2.1} />
                <span>
                  {walletAvailableNaira > 0
                    ? `₦${walletAvailableNaira.toLocaleString('en-NG')}`
                    : 'Wallet'}
                </span>
                {walletEscrowNaira > 0 && (
                  <span
                    className="lifestyle-discovery__floating-dot"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                tabIndex={showFloatingActions ? 0 : -1}
                className={`lifestyle-discovery__floating-pill ${
                  activeOrdersCount > 0 ? 'lifestyle-discovery__floating-pill--active' : ''
                }`}
                onClick={() => router.push('/dashboard/lifestyle/orders')}
                aria-label={
                  activeOrdersCount > 0
                    ? `My Orders (${activeOrdersCount} active)`
                    : 'View past orders and tracking'
                }
              >
                <Package size={15} strokeWidth={2.1} />
                <span>Orders</span>
                {activeOrdersCount > 0 && (
                  <span className="lifestyle-discovery__floating-badge">
                    {activeOrdersCount}
                  </span>
                )}
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* Compact Top Bar */}
      <header className="lifestyle-discovery__header">
        <div ref={headerTopBarRef} className="lifestyle-discovery__top-bar">
          <div className="lifestyle-discovery__top-left">
            <div className="lifestyle-discovery__title-group">
              <h1 className="lifestyle-discovery__title">Lifestyle</h1>
              <p className="lifestyle-discovery__subtitle">
                Verified packages, home essentials, and services for your goals
              </p>
            </div>
          </div>

          <div className="lifestyle-discovery__top-actions">
            <button
              type="button"
              className={`lifestyle-discovery__icon-action ${
                walletAvailableNaira > 0 || walletEscrowNaira > 0
                  ? 'lifestyle-discovery__icon-action--active'
                  : ''
              }`}
              onClick={() => setIsWalletSheetOpen(true)}
              aria-label={
                walletAvailableNaira > 0
                  ? `Shopping Wallet, balance ₦${walletAvailableNaira.toLocaleString('en-NG')}`
                  : 'Open Shopping Wallet'
              }
              title={
                walletEscrowNaira > 0
                  ? `Wallet · ₦${walletEscrowNaira.toLocaleString('en-NG')} in escrow`
                  : 'Shopping Wallet & Escrow'
              }
            >
              <Wallet size={16} strokeWidth={2.1} />
              <span className="lifestyle-discovery__action-label">
                {walletAvailableNaira > 0
                  ? `₦${walletAvailableNaira.toLocaleString('en-NG')}`
                  : 'Wallet'}
              </span>
              {walletEscrowNaira > 0 && (
                <span
                  className="lifestyle-discovery__status-dot"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              className={`lifestyle-discovery__icon-action ${
                activeOrdersCount > 0 ? 'lifestyle-discovery__icon-action--active' : ''
              }`}
              onClick={() => router.push('/dashboard/lifestyle/orders')}
              aria-label={
                activeOrdersCount > 0
                  ? `My Orders (${activeOrdersCount} active)`
                  : 'View past orders and tracking'
              }
              title="My Orders"
            >
              <Package size={16} strokeWidth={2.1} />
              <span className="lifestyle-discovery__action-label">Orders</span>
              {activeOrdersCount > 0 && (
                <span className="lifestyle-discovery__icon-badge">
                  {activeOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`lifestyle-discovery__market-pill ${
                marketList.totalCount > 0 ? 'lifestyle-discovery__market-pill--has-items' : ''
              } ${isMarketListBouncing ? 'lifestyle-discovery__market-pill--bounce' : ''}`}
              onClick={marketList.openMarketList}
              aria-label={
                marketList.totalCount > 0
                  ? `Market List (${marketList.totalCount} items)`
                  : 'View Market List'
              }
              title="Market List"
            >
              <ClipboardList size={15} strokeWidth={2.2} className="lifestyle-discovery__market-pill-icon" />
              <span className="lifestyle-discovery__market-pill-text">
                <span className="lifestyle-discovery__market-pill-prefix">Market </span>
                List
              </span>
              {marketList.totalCount > 0 && (
                <span
                  key={marketList.totalCount}
                  className="lifestyle-discovery__market-pill-badge"
                >
                  {marketList.totalCount}
                </span>
              )}
            </button>
          </div>
        </div>


        {/* Compact Estate / Location Switcher Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: selectedCategorySlug === 'ALL' ? 10 : 0,
          }}
        >
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 11px',
              borderRadius: 999,
              border: isDeliverySupported
                ? '1px solid var(--border, #e5dfd6)'
                : '1px solid rgba(245, 158, 11, 0.38)',
              background: isDeliverySupported
                ? 'var(--bg-card, #ffffff)'
                : 'rgba(245, 158, 11, 0.09)',
              color: isDeliverySupported ? 'var(--text, #1a1714)' : '#92400e',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              maxWidth: '100%',
            }}
          >
            <MapPin
              size={13}
              style={{
                color: isDeliverySupported ? 'var(--clay, #d97757)' : '#d97706',
                flexShrink: 0,
              }}
            />
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {deliveryLocation.zoneTag === 'OTHER'
                ? 'Other Location'
                : deliveryLocation.zoneName || 'Choose Location'}
            </span>
            <ChevronDown size={13} style={{ opacity: 0.7, flexShrink: 0 }} />
          </button>
        </div>

        {/* Search & Type Filter Row (shown on Marketplace overview; inside a category the sticky catalog bar provides Back + Search + Aisles) */}
        {selectedCategorySlug === 'ALL' && (
        <div className="lifestyle-discovery__controls">
          <div className="lifestyle-discovery__search-wrap">
            <Search size={16} className="lifestyle-discovery__search-icon" />
            <input
              type="text"
              placeholder="Search products, services, or merchants..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="lifestyle-discovery__search-input"
            />
            {searchQuery && (
              <button
                type="button"
                className="lifestyle-discovery__search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="lifestyle-discovery__type-scroll-wrap">
            <div className="lifestyle-discovery__type-chips">
              <button
                type="button"
                className={`lifestyle-discovery__type-chip ${
                  selectedType === 'ALL'
                    ? 'lifestyle-discovery__type-chip--active'
                    : ''
                }`}
                onClick={() => setSelectedType('ALL')}
              >
                All
              </button>
              {sortedTypeFilters.map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  className={`lifestyle-discovery__type-chip ${
                    selectedType === type
                      ? 'lifestyle-discovery__type-chip--active'
                      : ''
                  }`}
                  onClick={() => setSelectedType(type)}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        )}
      </header>

      {/* Main Content */}
      <main className="lifestyle-discovery__container">
        {/* Sticky Translucent Category Catalog Bar (replaces confusing Reset button when browsing a category) */}
        {selectedCategorySlug !== 'ALL' ? (
          <div className="lifestyle-discovery__catalog-bar" role="region" aria-label="Category navigation and search">
            <div className="lifestyle-discovery__catalog-bar-row">
              <button
                type="button"
                className="lifestyle-discovery__back-btn"
                onClick={handleResetToMarketplace}
                aria-label="Back to Marketplace"
              >
                <ArrowLeft size={18} />
              </button>

              <div className="lifestyle-discovery__catalog-search">
                <Search size={15} className="lifestyle-discovery__search-icon" />
                <input
                  type="text"
                  placeholder={`Search ${activeCategory?.title || activeCategory?.name || 'items'}...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="lifestyle-discovery__catalog-search-input"
                  aria-label="Search items in category"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="lifestyle-discovery__search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {selectedCategorySlug === 'market' && marketSubcategories.length > 0 && (
              <div className="lifestyle-discovery__catalog-chips" role="tablist" aria-label="Market aisles">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedSubcategory === 'ALL'}
                  className={`lifestyle-discovery__type-chip ${
                    selectedSubcategory === 'ALL' ? 'lifestyle-discovery__type-chip--active' : ''
                  }`}
                  onClick={() => {
                    setSelectedSubcategory('ALL')
                    catalogGridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  All Market
                </button>
                {marketSubcategories.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    role="tab"
                    aria-selected={selectedSubcategory === sub}
                    className={`lifestyle-discovery__type-chip ${
                      selectedSubcategory === sub ? 'lifestyle-discovery__type-chip--active' : ''
                    }`}
                    onClick={() => {
                      setSelectedSubcategory(sub)
                      catalogGridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Category Filter Dropdown (shown on Marketplace overview) */
          <div className="lifestyle-discovery__category-bar">
            <div className="lifestyle-discovery__category-dropdown-box">
              <Layers size={14} className="lifestyle-discovery__category-dropdown-icon" />
              <select
                className="lifestyle-discovery__category-select"
                value={selectedCategorySlug}
                onChange={(e) => handleCategoryChange(e.target.value)}
                aria-label="Filter by category"
              >
                <option value="ALL">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id || cat.slug} value={cat.slug}>
                    {cat.title || cat.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="lifestyle-discovery__category-dropdown-chevron" />
            </div>
          </div>
        )}
        <div ref={catalogGridTopRef} style={{ scrollMarginTop: 120 }} />

        {/* Market & Foodstuff Per-Estate Delivery Date Selector + Subcategory Chips */}
        {selectedCategorySlug === 'market' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            {!isDeliverySupported ? (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'rgba(245, 158, 11, 0.08)',
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <AlertCircle size={17} style={{ color: '#d97706', flexShrink: 0 }} />
                  <div style={{ fontSize: 12.5, color: '#92400e', lineHeight: 1.4 }}>
                    <strong>Delivery is not supported in your area at the moment.</strong>
                    <div style={{ fontSize: 11.5, opacity: 0.9 }}>
                      You can still browse items or switch to a covered estate.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid rgba(217, 119, 6, 0.35)',
                    background: '#ffffff',
                    color: '#92400e',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Change Location
                </button>
              </div>
            ) : (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'rgba(217, 119, 87, 0.07)',
                border: '1px solid rgba(217, 119, 87, 0.22)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <CalendarClock size={17} style={{ color: 'var(--clay, #d97757)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text, #1a1714)' }}>
                      Choose delivery day
                      {deliveryLocation.zoneName ? ` · ${deliveryLocation.zoneName}` : ''}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-muted, #6b6560)',
                        lineHeight: 1.4,
                      }}
                    >
                      {selectedDeliverySlot ? (
                        <>
                          Order by{' '}
                          <strong style={{ whiteSpace: 'nowrap' }}>
                            {selectedDeliverySlot.cutoffShortLabel}
                          </strong>{' '}
                          to lock prices
                        </>
                      ) : (
                        'Pick a date to lock today’s prices.'
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {estateDeliverySlots.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {estateDeliverySlots.map((slot) => {
                    const isSelected = selectedDeliverySlot?.cycleKey === slot.cycleKey
                    return (
                      <button
                        key={slot.cycleKey}
                        type="button"
                        onClick={() => handleSelectDeliverySlot(slot.cycleKey)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 999,
                          border: isSelected
                            ? '1.5px solid var(--clay, #d97757)'
                            : '1px solid var(--border, #e5dfd6)',
                          background: isSelected ? 'var(--clay, #d97757)' : '#ffffff',
                          color: isSelected ? '#ffffff' : 'var(--text, #1a1714)',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          transition: 'transform 100ms ease-out',
                        }}
                      >
                        <span>{slot.shortDateLabel}</span>
                        {slot.isNextMonth && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              opacity: isSelected ? 0.9 : 0.7,
                            }}
                          >
                            · Next mo
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            )}
          </div>
        )}

        {/* E-Commerce Spotlight / Promoted Ad Hero Banner */}
        {showSpotlightHero && spotlightOffering && (
          <div
            className="lifestyle-discovery__spotlight"
            onClick={() => handleOfferingClick(spotlightOffering)}
            tabIndex={0}
            role="button"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleOfferingClick(spotlightOffering)
              }
            }}
            style={{
              backgroundImage: `linear-gradient(92deg, rgba(16, 12, 10, 0.68) 0%, rgba(16, 12, 10, 0.42) 55%, rgba(16, 12, 10, 0.15) 100%), url(${
                spotlightOffering.promoCoverImage ||
                spotlightOffering.media?.find((m) => m.isPrimary)?.mediaUrl ||
                spotlightOffering.media?.[0]?.mediaUrl ||
                spotlightOffering.imageUrl ||
                'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80'
              })`,
            }}
          >
            <div className="lifestyle-discovery__spotlight-content">
              <h2 className="lifestyle-discovery__spotlight-title">
                {spotlightOffering.promoTitle || spotlightOffering.title}
              </h2>
              <p className="lifestyle-discovery__spotlight-desc">
                {spotlightOffering.promoSubtitle ||
                  spotlightOffering.subtitle ||
                  spotlightOffering.description ||
                  'Curated package for your home'}
              </p>
              <div className="lifestyle-discovery__spotlight-footer">
                <div className="lifestyle-discovery__spotlight-price">
                  <span>{formatOfferingPrice(spotlightOffering)}</span>
                  {spotlightOffering.pricingModel && spotlightOffering.pricingModel !== 'FIXED' && (
                    <span className="lifestyle-discovery__spotlight-pricing-model">
                      {spotlightOffering.pricingModel.toLowerCase().replace('_', ' ')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="lifestyle-discovery__spotlight-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleOfferingClick(spotlightOffering)
                  }}
                >
                  <span>Explore Bundle</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contextual Moving Alliance Banner (Kept for future enablement) */}
        {showAllianceBanner && (
          <section className="lifestyle-discovery__alliance-bar">
            <div className="lifestyle-discovery__alliance-info">
              <Building size={18} className="lifestyle-discovery__alliance-icon" />
              <div>
                <div className="lifestyle-discovery__alliance-title">
                  Planning a move? Browse verified Upward Alliance homes
                </div>
                <div className="lifestyle-discovery__alliance-desc">
                  Pre-vetted rental listings with transparent terms.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="lifestyle-discovery__alliance-btn"
              onClick={() => router.push('/dashboard/alliance')}
            >
              <span>View Homes</span>
              <ArrowRight size={14} />
            </button>
          </section>
        )}

        {/* Section Header (only for filtered / category views; default Explore uses separated vertical shelves) */}
        {!isDefaultExploreView && (
          <div className="lifestyle-discovery__section-header">
            <h2 className="lifestyle-discovery__section-title">
              {selectedActiveGoalId !== 'ALL'
                ? allSystemGoals.find((g) => g.id === selectedActiveGoalId)?.title || 'Curated for You'
                : activeCategory
                  ? activeCategory.title || activeCategory.name
                  : selectedType === 'SERVICE'
                    ? 'Home Services'
                    : 'Explore'}
            </h2>
            {!isLoading && gridItems.length > 1 && selectedType !== 'SERVICE' && (
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'CURATED' | 'PRICE_ASC' | 'PRICE_DESC')}
                aria-label="Sort items"
                style={{
                  height: 30,
                  padding: '0 8px',
                  borderRadius: 8,
                  border: '1px solid var(--shell-border, #e8e1d7)',
                  background: 'var(--bg, #ffffff)',
                  color: 'var(--text-secondary, #4a4642)',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <option value="CURATED">Curated</option>
                <option value="PRICE_ASC">Price: Low to High</option>
                <option value="PRICE_DESC">Price: High to Low</option>
              </select>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="lifestyle-discovery__grid">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="offering-card offering-card--skeleton">
                <div className="offering-card__media-skeleton" />
                <div className="offering-card__body-skeleton" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {(offeringsError || categoriesError) && !isLoading && (
          <div className="lifestyle-discovery__error-card">
            <AlertCircle size={24} className="lifestyle-discovery__error-icon" />
            <p className="lifestyle-discovery__error-msg">
              Unable to load items right now.
            </p>
            <button
              type="button"
              className="lifestyle-discovery__retry-btn"
              onClick={() => {
                refetchOfferings()
                refetchCategories()
              }}
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading &&
          !offeringsError &&
          !categoriesError &&
          gridItems.length === 0 && (
            <div className="lifestyle-discovery__empty-state">
              {hasNoGoals && offerings.length === 0 ? (
                <>
                  <Target size={32} color="var(--text-muted)" className="lifestyle-discovery__empty-icon" />
                  <h3 className="lifestyle-discovery__empty-title">
                    Lifestyle perks coming soon
                  </h3>
                  <p className="lifestyle-discovery__empty-desc">
                    Verified merchant packages, moving discounts, and home essentials are not yet active for your property. Check back once available.
                  </p>
                  <button
                    type="button"
                    className="lifestyle-discovery__empty-btn"
                    onClick={() => router.push('/dashboard')}
                  >
                    Return to dashboard
                  </button>
                </>
              ) : (
                <>
                  <ShoppingBag size={30} className="lifestyle-discovery__empty-icon" />
                  <h3 className="lifestyle-discovery__empty-title">
                    {selectedActiveGoalId !== 'ALL'
                      ? 'No perks linked to this goal yet'
                      : 'No matching items found'}
                  </h3>
                  <p className="lifestyle-discovery__empty-desc">
                    {selectedActiveGoalId !== 'ALL'
                      ? 'We are curating verified packages and merchants for this goal. Check back soon or browse all available perks.'
                      : 'Try clearing your search or switching categories.'}
                  </p>
                  {(searchQuery ||
                    selectedType !== 'ALL' ||
                    selectedCategorySlug !== 'ALL' ||
                    selectedActiveGoalId !== 'ALL') && (
                    <button
                      type="button"
                      className="lifestyle-discovery__empty-btn"
                      onClick={() => {
                        setSearchQuery('')
                        setSelectedType('ALL')
                        handleCategoryChange('ALL')
                      }}
                    >
                      View All Perks
                    </button>
                  )}
                </>
              )}
            </div>
          )}

        {/* Offerings: Separated Vertical Shelves on Default Explore, Focused Grid When Filtered */}
        {!isLoading && gridItems.length > 0 && (
          <>
            {isDefaultExploreView ? (
              <div className="lifestyle-discovery__shelves">
                {/* Shelf 1: Market & Foodstuff (Kitovu) */}
                {marketShelfItems.length > 0 && (
                  <section className="lifestyle-discovery__shelf">
                    <div className="lifestyle-discovery__section-header lifestyle-discovery__section-header--stacked">
                      <h2 className="lifestyle-discovery__section-title">
                        Market &amp; Foodstuff
                      </h2>
                      <p
                        className="lifestyle-discovery__section-subtitle"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '4px 6px',
                          lineHeight: 1.35,
                        }}
                      >
                        {!isDeliverySupported ? (
                          <span style={{ color: '#b45309', fontWeight: 600 }}>
                            Delivery is not supported in your area at the moment.{' '}
                            <button
                              type="button"
                              onClick={() => setIsLocationModalOpen(true)}
                              style={{
                                border: 'none',
                                background: 'none',
                                padding: 0,
                                color: 'var(--clay, #d97757)',
                                fontWeight: 700,
                                textDecoration: 'underline',
                                cursor: 'pointer',
                                fontSize: 'inherit',
                              }}
                            >
                              Change location
                            </button>
                          </span>
                        ) : selectedDeliverySlot ? (
                          <>
                            {deliveryLocation.zoneName && (
                              <span style={{ fontWeight: 600, color: 'var(--text, #1a1714)' }}>
                                {deliveryLocation.zoneName}
                              </span>
                            )}
                            {deliveryLocation.zoneName && <span aria-hidden="true">·</span>}
                            <span style={{ whiteSpace: 'nowrap' }}>
                              Order by <strong>{selectedDeliverySlot.cutoffShortLabel}</strong>
                            </span>
                          </>
                        ) : (
                          'Pick your estate delivery day · Lock prices until cutoff'
                        )}
                      </p>
                      {isDeliverySupported && estateDeliverySlots.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'nowrap',
                            overflowX: 'auto',
                            marginTop: 6,
                            paddingBottom: 2,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11.5,
                              color: 'var(--text-muted, #6b6560)',
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Delivery:
                          </span>
                          {estateDeliverySlots.map((slot) => {
                            const isSelected = selectedDeliverySlot?.cycleKey === slot.cycleKey
                            return (
                              <button
                                key={slot.cycleKey}
                                type="button"
                                onClick={() => handleSelectDeliverySlot(slot.cycleKey)}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: 999,
                                  border: isSelected
                                    ? '1.5px solid var(--clay, #d97757)'
                                    : '1px solid var(--border, #e5dfd6)',
                                  background: isSelected
                                    ? 'rgba(217, 119, 87, 0.12)'
                                    : 'var(--bg-card, #ffffff)',
                                  color: isSelected
                                    ? 'var(--clay, #d97757)'
                                    : 'var(--text, #1a1714)',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                  cursor: 'pointer',
                                }}
                              >
                                {slot.shortDateLabel}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    <div className="lifestyle-discovery__grid">
                      {marketShelfItems.slice(0, 6).map((item) => (
                        <OfferingCard
                          key={item.offering.id}
                          item={item}
                          userLocation={deliveryLocation}
                          onClick={handleOfferingClick}
                        />
                      ))}
                    </div>
                    {(marketShelfItems.length > 6 || (hasNextPage && marketShelfItems.length >= 6)) && (
                      <div className="lifestyle-discovery__shelf-footer">
                        <button
                          type="button"
                          className="lifestyle-discovery__see-all-btn"
                          onClick={() => {
                            handleCategoryChange('market')
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }}
                        >
                          <span>See all Market &amp; Foodstuff</span>
                          <span className="lifestyle-discovery__see-all-count">
                            {marketShelfItems.length}
                            {hasNextPage ? '+' : ''}
                          </span>
                          <ArrowRight size={15} className="lifestyle-discovery__see-all-arrow" />
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* Shelf 2: Home Services */}
                {serviceShelfItems.length > 0 && (
                  <section className="lifestyle-discovery__shelf">
                    <div className="lifestyle-discovery__section-header lifestyle-discovery__section-header--stacked">
                      <h2 className="lifestyle-discovery__section-title">
                        Home Services
                      </h2>
                      <p className="lifestyle-discovery__section-subtitle">
                        Verified pros · Get your exact price before you pay
                      </p>
                    </div>
                    <div className="lifestyle-discovery__grid">
                      {serviceShelfItems.slice(0, 6).map((item) => (
                        <OfferingCard
                          key={item.offering.id}
                          item={item}
                          userLocation={deliveryLocation}
                          onClick={handleOfferingClick}
                        />
                      ))}
                    </div>
                    {serviceShelfItems.length > 6 && (
                      <div className="lifestyle-discovery__shelf-footer">
                        <button
                          type="button"
                          className="lifestyle-discovery__see-all-btn"
                          onClick={() => {
                            setSelectedType('SERVICE')
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }}
                        >
                          <span>See all Home Services</span>
                          <span className="lifestyle-discovery__see-all-count">
                            {serviceShelfItems.length}
                          </span>
                          <ArrowRight size={15} className="lifestyle-discovery__see-all-arrow" />
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* Shelf 3: Packs & Essentials (if any additional non-spotlight items exist) */}
                {otherShelfItems.length > 0 && (
                  <section className="lifestyle-discovery__shelf">
                    <div className="lifestyle-discovery__section-header lifestyle-discovery__section-header--stacked">
                      <h2 className="lifestyle-discovery__section-title">
                        Packs &amp; Essentials
                      </h2>
                    </div>
                    <div className="lifestyle-discovery__grid">
                      {otherShelfItems.map((item) => (
                        <OfferingCard
                          key={item.offering.id}
                          item={item}
                          userLocation={deliveryLocation}
                          onClick={handleOfferingClick}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            ) : (
              <div className="lifestyle-discovery__grid">
                {gridItems.map((item) => (
                  <OfferingCard
                    key={item.offering.id}
                    item={item}
                    userLocation={deliveryLocation}
                    onClick={handleOfferingClick}
                  />
                ))}
              </div>
            )}

            {/* Infinite scroll sentinel */}
            {hasNextPage && (
              <div
                ref={loadMoreRef}
                className="lifestyle-discovery__load-more"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '20px 0 8px',
                  color: 'var(--text-muted, #8a8a8a)',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {isFetchingNextPage && (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Loading more perks…</span>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Inline Goal Preferences Drawer / Sheet */}
      <BottomSheetModal
        isOpen={isGoalSheetOpen}
        onClose={closeGoalSheet}
        title="Lifestyle Goals"
        subtitle={
          hasNoGoals
            ? 'No priorities currently available'
            : `Choose priorities to tailor your services & bundles (${draftGoalIds.size} selected)`
        }
        maxWidth="540px"
        headerActions={
          !hasNoGoals && (
            <button
              type="button"
              className="goal-sheet__save-btn"
              onClick={handleSaveGoals}
              disabled={setGoalsMutation.isPending}
            >
              {setGoalsMutation.isPending ? (
                <>
                  <Loader2 size={14} className="loader" />
                  <span>Saving</span>
                </>
              ) : (
                <span>Save</span>
              )}
            </button>
          )
        }
      >
        <div className="goal-sheet__body" style={{ padding: 0 }}>
          {hasNoGoals ? (
            <div
              className="lifestyle-discovery__empty-state"
              style={{ margin: '30px 20px', border: 'none', background: 'transparent' }}
            >
              <Target
                size={28}
                color="var(--text-muted)"
                className="lifestyle-discovery__empty-icon"
              />
              <h3 className="lifestyle-discovery__empty-title">
                No lifestyle goals available
              </h3>
              <p className="lifestyle-discovery__empty-desc">
                Priority packages have not been activated for your tenancy yet. Once configured, you can select them here.
              </p>
              <button
                type="button"
                className="lifestyle-discovery__empty-btn"
                onClick={closeGoalSheet}
              >
                Close
              </button>
            </div>
          ) : (
            categories.map((cat) => {
              const goals = (cat.goals || []) as Goal[]
              if (goals.length === 0) return null
              const catTitle = getCategoryTitle(cat) || 'Lifestyle'
              const selectedInCat = goals.filter((g) => draftGoalIds.has(g.id)).length
              const isCatMaxed = selectedInCat >= 3

              return (
                <div key={cat.id} className="goal-sheet__group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <h3 className="goal-sheet__group-title" style={{ margin: 0 }}>{catTitle}</h3>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        background: isCatMaxed ? 'rgba(217, 119, 87, 0.12)' : 'var(--surface-sunken)',
                        color: isCatMaxed ? 'var(--clay)' : 'var(--text-muted)',
                        border: isCatMaxed ? '1px solid rgba(217, 119, 87, 0.3)' : '1px solid var(--border)',
                      }}
                    >
                      {selectedInCat}/3 selected {isCatMaxed ? '(max)' : ''}
                    </span>
                  </div>
                  <div className="goal-sheet__list">
                    {goals.map((goal: Goal) => {
                      const isSelected = draftGoalIds.has(goal.id)
                      const gTitle =
                        getGoalTitle(goal) ||
                        goal.tagline ||
                        'Lifestyle Goal'
                      const gDesc = goal.tagline || goal.description
                      const IconComp = getGoalIconComponent(
                        goal.iconName,
                        goal.slug || cat.slug,
                      )

                      return (
                        <button
                          key={goal.id}
                          type="button"
                          className={`goal-card ${
                            isSelected ? 'goal-card--selected' : ''
                          }`}
                          onClick={() => toggleDraftGoal(goal.id, goals, catTitle)}
                        >
                          <div className="goal-card__icon-box">
                           <IconComp size={18} />
                          </div>
                          <div className="goal-card__body">
                            <div className="goal-card__name">{gTitle}</div>
                            {gDesc && gDesc !== gTitle && (
                              <div className="goal-card__desc">{gDesc}</div>
                            )}
                          </div>
                          <div className="goal-card__checkbox">
                            {isSelected && <Check size={13} strokeWidth={3} />}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </BottomSheetModal>

      <CommerceWalletSheet
        isOpen={isWalletSheetOpen}
        onClose={() => setIsWalletSheetOpen(false)}
      />

      {/* First-Visit & Switchable Estate Location Picker Modal */}
      <BottomSheetModal
        isOpen={isLocationModalOpen}
        onClose={() => {
          markDeliveryLocationConfirmed(user?.uuid)
          setIsLocationModalOpen(false)
        }}
        title="Choose Your Delivery Location"
        subtitle="Select your estate to see accurate delivery days and prices"
        icon={<MapPin size={18} color="var(--clay)" />}
        maxWidth="460px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {availableZones
            .filter((z) => z.isDelivering)
            .map((zone) => {
              const isSelected = deliveryLocation.zoneTag === zone.tag
              const daysSummary =
                zone.deliveryDaysOfMonth && zone.deliveryDaysOfMonth.length > 0
                  ? `${formatDeliveryDaysSummary(zone.deliveryDaysOfMonth)} · ${zone.cutoffHoursBeforeDelivery ?? 72}h cutoff`
                  : zone.estimatedDeliveryDays || 'Scheduled estate delivery'
              return (
                <button
                  key={zone.tag}
                  type="button"
                  onClick={() => handleChooseEstateZone(zone)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '13px 14px',
                    borderRadius: 12,
                    border: isSelected
                      ? '2px solid var(--clay, #d97757)'
                      : '1px solid var(--border, #e5dfd6)',
                    background: isSelected
                      ? 'rgba(217, 119, 87, 0.08)'
                      : 'var(--bg-card, #ffffff)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: 'rgba(217, 119, 87, 0.12)',
                        color: 'var(--clay, #d97757)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <MapPin size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text, #1a1714)' }}>
                        {zone.name}
                      </div>
                      {zone.region &&
                        zone.region.toLowerCase() !== zone.name.toLowerCase() &&
                        !zone.name.includes('(') && (
                        <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary, #4a4238)', marginTop: 2 }}>
                          {zone.region}
                        </div>
                      )}
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted, #6b6560)', marginTop: 2 }}>
                        {zone.state} · Drops on {daysSummary}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check size={16} color="var(--clay, #d97757)" style={{ flexShrink: 0 }} />}
                </button>
              )
            })}

          {/* Other Location option */}
          <button
            type="button"
            onClick={handleChooseOtherLocation}
            style={{
              width: '100%',
              textAlign: 'left',
              padding: '13px 14px',
              borderRadius: 12,
              border:
                deliveryLocation.zoneTag === 'OTHER'
                  ? '2px solid #d97706'
                  : '1px dashed var(--border, #d6cfc5)',
              background:
                deliveryLocation.zoneTag === 'OTHER'
                  ? 'rgba(245, 158, 11, 0.08)'
                  : 'var(--bg, #faf8f5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              cursor: 'pointer',
            }}
          >
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text, #1a1714)' }}>
                Other Location
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted, #6b6560)', marginTop: 2 }}>
                Not in these estates yet — browse catalog freely
              </div>
            </div>
            {deliveryLocation.zoneTag === 'OTHER' && (
              <Check size={16} color="#d97706" style={{ flexShrink: 0 }} />
            )}
          </button>
        </div>
      </BottomSheetModal>
    </div>
  )
}

export function LifestyleDiscoverySkeleton() {
  return (
    <div className="lifestyle-discovery">
      <header className="lifestyle-discovery__header">
        <div className="lifestyle-discovery__header-left">
          <div
            style={{
              width: 140,
              height: 22,
              background: '#EAE3D9',
              borderRadius: 6,
              marginBottom: 6,
            }}
          />
          <div
            style={{
              width: 200,
              height: 12,
              background: '#F0EAE1',
              borderRadius: 4,
            }}
          />
        </div>
      </header>

      <div style={{ padding: '0 20px', marginTop: 14 }}>
        <div
          style={{
            width: '100%',
            height: 48,
            background: '#FFFFFF',
            border: '1.5px solid #ECE4D9',
            borderRadius: 12,
            marginBottom: 20,
          }}
        />
        <div className="lifestyle-discovery__grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="offering-card offering-card--skeleton">
              <div className="offering-card__media-skeleton" />
              <div className="offering-card__body-skeleton" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
