'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  X,
  ShieldCheck,
  MapPin,
  Lock,
  Plus,
  Minus,
  Loader2,
  AlertCircle,
  ShoppingBag,
  ChevronDown,
  ChevronRight,
  Check,
  Search,
  Ticket,
  Home,
  Wallet,
  CreditCard,
  User,
  Pencil,
} from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { api } from '@/lib/api'
import { useToast } from '@/components/common/Toast'
import { sessionTracker } from '@/lib/sessionTracker'
import {
  useCreateCommerceOrder,
  useInitializeCommercePayment,
  useVerifyCommercePayment,
  usePreviewCommerceOrder,
  useUserVoucher,
  useCommerceWallet,
  usePayCommerceOrderWithWallet,
  useInitializeCommerceWalletFunding,
  useVerifyCommerceWalletFunding,
} from '../hooks/useCommerceOrders'
import { checkoutMarketList } from '../services/commerceService'
import { useQueryClient } from '@tanstack/react-query'
import { MARKET_LIST_QUERY_KEY, type CartItem } from '../context/CartContext'
import type { GoalOffering } from '../types/goals.types'
import {
  getStoredDeliveryLocation,
  saveStoredDeliveryLocation,
  type UserDeliveryLocation,
  type DeliveryZoneItem,
  isZoneSupportedByOffering,
  isItemDeliverableToZone,
  parseKoboToNgn,
} from '../utils/deliveryLocation'
import { fetchDeliveryZones } from '../services/goalsService'
import { getStoredPreferredCycleKey } from '../utils/estateDeliverySchedule'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import '../styles/goals.css'
import '../styles/checkout.css'
import '../styles/voucher.css'

interface CommerceCheckoutModalProps {
  mode?: 'DIRECT' | 'MARKET_LIST'
  offering?: GoalOffering
  cartItems?: CartItem[]
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  deliveryLocation?: UserDeliveryLocation
  onLocationChange?: (loc: UserDeliveryLocation) => void
}

const checkoutSchema = z.object({
  recipientName: z.string().trim().min(2, 'Please enter your full name'),
  recipientPhone: z.string().trim().min(8, 'Please enter a valid phone number'),
  streetAddress: z.string().trim().optional(),
  landmark: z.string().trim().optional(),
  deliveryNotes: z.string().trim().optional(),
})

type CheckoutFormData = z.infer<typeof checkoutSchema>

function formatNgn(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

import { openPaystackInline } from '../utils/paystackInline'

export function CommerceCheckoutModal({
  mode = 'DIRECT',
  offering,
  cartItems,
  isOpen,
  onClose,
  onSuccess,
  deliveryLocation,
  onLocationChange,
}: CommerceCheckoutModalProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { user, refreshUser } = useAuth()
  const toast = useToast()
  const isMarketListCheckout = mode === 'MARKET_LIST'
  const [mounted, setMounted] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [isProcessing, setIsProcessing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Configured delivery zones & user selected zone
  const [availableZones, setAvailableZones] = useState<DeliveryZoneItem[]>([])
  const [selectedLocation, setSelectedLocation] = useState<UserDeliveryLocation>(() =>
    deliveryLocation || getStoredDeliveryLocation(),
  )
  const [isZonePickerOpen, setIsZonePickerOpen] = useState(false)
  const [zoneSearch, setZoneSearch] = useState('')
  const [isEditingDetails, setIsEditingDetails] = useState(false)
  const [savePhoneToProfile, setSavePhoneToProfile] = useState(true)
  const [updateProfilePhone, setUpdateProfilePhone] = useState(false)

  const createOrder = useCreateCommerceOrder()
  const initializePayment = useInitializeCommercePayment()
  const verifyPayment = useVerifyCommercePayment()
  const previewOrder = usePreviewCommerceOrder()
  const { data: voucherSummary } = useUserVoucher(isOpen)
  const { data: commerceWallet } = useCommerceWallet(isOpen)
  const payWithWallet = usePayCommerceOrderWithWallet()
  const initWalletFunding = useInitializeCommerceWalletFunding()
  const verifyWalletFunding = useVerifyCommerceWalletFunding()

  const walletAvailableKobo = BigInt(commerceWallet?.availableBalanceKobo || '0')
  const walletLifetimeFundedKobo = BigInt(commerceWallet?.lifetimeFundedKobo || '0')
  const isFirstWalletTopUp =
    walletLifetimeFundedKobo <= BigInt(0) && walletAvailableKobo <= BigInt(0)
  const walletAvailableNaira = Number(walletAvailableKobo) / 100
  const [paymentMethod, setPaymentMethod] = useState<'WALLET' | 'PAYSTACK'>('WALLET')
  const [hasChosenMethod, setHasChosenMethod] = useState(false)

  useEffect(() => {
    if (!hasChosenMethod && commerceWallet) {
      setPaymentMethod(walletAvailableNaira > 0 ? 'WALLET' : 'PAYSTACK')
    }
  }, [commerceWallet, walletAvailableNaira, hasChosenMethod])
  const [applyVoucher, setApplyVoucher] = useState(false)
  const [applyOrderVoucher, setApplyOrderVoucher] = useState(false)
  const [serverVoucherMeta, setServerVoucherMeta] = useState<{
    availableNaira: number
    eligibleSubtotalNaira: number
    availableOrderVoucherCount: number
    eligibleOrderVoucherAmountNaira: number
    orderVoucherMinOrderNaira: number
  } | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Sync selectedLocation whenever modal opens or deliveryLocation prop changes
  useEffect(() => {
    if (isOpen) {
      const loc = deliveryLocation || getStoredDeliveryLocation()
      setSelectedLocation(loc)
    }
  }, [isOpen, deliveryLocation])

  // Filter available zones by search query
  const filteredZones = useMemo(() => {
    let result = availableZones
    if (zoneSearch.trim()) {
      const q = zoneSearch.toLowerCase().trim()
      result = result.filter(
        (z) =>
          z.name.toLowerCase().includes(q) ||
          z.areasCovered?.toLowerCase().includes(q) ||
          z.state?.toLowerCase().includes(q),
      )
    }
    return result
  }, [availableZones, zoneSearch])

  // Fetch available zones from API to ensure freshest data
  useEffect(() => {
    let isSubscribed = true
    const load = async () => {
      try {
        const remote = await fetchDeliveryZones()
        if (isSubscribed && remote && remote.length > 0) {
          setAvailableZones(remote)
          setSelectedLocation((prev) => {
            const matched = remote.find((z) => z.tag === prev.zoneTag)
            if (matched) {
              return {
                ...prev,
                zoneName: matched.name,
                isDelivering: matched.isDelivering,
                isEstateScoped: matched.isEstateScoped,
                pauseReason: matched.pauseReason,
                deliveryFeeKobo: matched.deliveryFeeKobo,
              }
            }

            // Default to the first delivery location configured in the system
            const first = remote[0]
            if (first) {
              const updated: UserDeliveryLocation = {
                address: first.areasCovered?.split(',')?.[0]?.trim() || first.name,
                label: first.name,
                zoneTag: first.tag,
                zoneName: first.name,
                state: first.state,
                isDelivering: first.isDelivering,
                pauseReason: first.pauseReason,
                deliveryFeeKobo: first.deliveryFeeKobo,
              }
              saveStoredDeliveryLocation(updated)
              onLocationChange?.(updated)
              return updated
            }
            return prev
          })
        }
      } catch (e) {
        // use preset
      }
    }
    load()
    return () => {
      isSubscribed = false
    }
  }, [onLocationChange])

  // Robust cross-platform body scroll lock & Escape listener
  useBodyScrollLock(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isProcessing, onClose])

  const initialName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim()
    : ''
  const initialPhone = user?.phone || ''

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm<CheckoutFormData>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      recipientName: initialName,
      recipientPhone: initialPhone,
      streetAddress: '',
      landmark: '',
      deliveryNotes: '',
    },
  })

  const watchedRecipientName = watch('recipientName') || ''
  const watchedRecipientPhone = watch('recipientPhone') || ''
  const currentStreetAddress = watch('streetAddress') || ''
  const isEstateDestination = Boolean(
    selectedLocation?.isEstateScoped || isMarketListCheckout,
  )

  const savedRentalAddresses = useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{ id: string; address: string }> = []
    for (const prop of (user?.properties || []) as Array<any>) {
      const loc = prop?.location
      const baseAddr = (loc?.address || prop?.address || '').trim()
      if (!baseAddr) continue
      const areaPart = (loc?.subarea || loc?.area || '').trim()
      const formatted =
        areaPart && !baseAddr.toLowerCase().includes(areaPart.toLowerCase())
          ? `${baseAddr}, ${areaPart}`
          : baseAddr
      const key = formatted.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push({
        id: String(prop.id ?? prop.uuid ?? list.length),
        address: formatted,
      })
    }
    return list
  }, [user?.properties])

  // Synchronize initial recipient defaults, smart rental address prefill,
  // and decide initial Express Summary vs Edit Mode ONLY on modal open (never auto-collapse mid-typing)
  useEffect(() => {
    if (!isOpen) return
    setSavePhoneToProfile(true)
    setUpdateProfilePhone(false)
    if (initialName) setValue('recipientName', initialName)
    if (initialPhone) setValue('recipientPhone', initialPhone)

    let prefilledStreet = ''
    // Auto-prefill only when user has exactly 1 saved rental address;
    // when 2+ rentals exist, leave unselected so they explicitly pick the destination.
    if (savedRentalAddresses.length === 1) {
      prefilledStreet = savedRentalAddresses[0].address
      setValue('streetAddress', prefilledStreet, { shouldValidate: false })
    } else if (savedRentalAddresses.length >= 2) {
      setValue('streetAddress', '', { shouldValidate: false })
    }

    const initialLoc = deliveryLocation || getStoredDeliveryLocation()
    const initialIsEstate = Boolean(initialLoc?.isEstateScoped || isMarketListCheckout)
    const readyForExpress =
      initialName.trim().length >= 2 &&
      initialPhone.trim().length >= 8 &&
      (initialIsEstate || prefilledStreet.trim().length >= 3)

    setIsEditingDetails(!readyForExpress)
  }, [
    isOpen,
    initialName,
    initialPhone,
    savedRentalAddresses,
    deliveryLocation,
    isMarketListCheckout,
    setValue,
  ])

  const isMultiItem = Boolean(cartItems && cartItems.length > 0)
  const effectiveItems: CartItem[] = isMultiItem && cartItems
    ? cartItems
    : offering
      ? [
          {
            offeringId: offering.id,
            offeringUuid: offering.uuid || String(offering.id),
            title: offering.title || offering.name || 'Commerce Offering',
            subtitle: offering.subtitle,
            imageUrl:
              offering.imageUrl ||
              offering.media?.find((m) => m.isPrimary)?.mediaUrl ||
              offering.media?.[0]?.mediaUrl ||
              null,
            price: offering.price ? Number(offering.price) : 0,
            currency: offering.currency || 'NGN',
            quantity,
            vendorName: offering.vendor?.name || 'Upward Partner',
            vendorVerified: offering.vendor?.isVerified ?? false,
            type: (offering.type as CartItem['type']) || 'PRODUCT',
            voucherEligible: Boolean(offering.voucherEligible),
          },
        ]
      : []

  const itemsKey = effectiveItems
    .map((it) => `${it.offeringUuid || it.offeringId}:${it.quantity}`)
    .join('|')

  // Reset voucher toggles when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setApplyVoucher(false)
      setApplyOrderVoucher(false)
      setServerVoucherMeta(null)
    }
  }, [isOpen])

  // Authoritative server-side preview for voucher eligibility & balance
  useEffect(() => {
    if (!isOpen || effectiveItems.length === 0) return
    let cancelled = false
    previewOrder
      .mutateAsync({
        items: effectiveItems.map((it) => ({
          offeringUuid: it.offeringUuid,
          offeringId: it.offeringId,
          quantity: it.quantity,
        })),
        deliveryZoneTag: selectedLocation?.zoneTag,
        applyVoucher,
        applyOrderVoucher,
      })
      .then((res) => {
        if (cancelled) return
        setServerVoucherMeta({
          availableNaira: Number(res.availableVoucherKobo || 0) / 100,
          eligibleSubtotalNaira: Number(res.voucherEligibleSubtotalKobo || 0) / 100,
          availableOrderVoucherCount: res.availableOrderVoucherCount ?? 0,
          eligibleOrderVoucherAmountNaira: Number(res.eligibleOrderVoucherAmountKobo || 0) / 100,
          orderVoucherMinOrderNaira: Number(res.orderVoucherMinOrderKobo || 1_000_000) / 100,
        })
      })
      .catch(() => {
        // Fallback to local wallet & item flags
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, itemsKey, selectedLocation?.zoneTag, applyVoucher, applyOrderVoucher])

  const itemsSubtotal = effectiveItems.reduce(
    (acc, it) => acc + (it.lineTotal ?? it.price * it.quantity),
    0,
  )
  const localEligibleSubtotal = effectiveItems.reduce(
    (acc, it) => acc + (it.voucherEligible ? (it.lineTotal ?? it.price * it.quantity) : 0),
    0,
  )
  const availableVoucherNaira =
    serverVoucherMeta?.availableNaira ??
    voucherSummary?.wallet?.availableBalanceNaira ??
    0
  const voucherEligibleSubtotal =
    serverVoucherMeta?.eligibleSubtotalNaira ?? localEligibleSubtotal

  const availableOrderVoucherCount =
    serverVoucherMeta?.availableOrderVoucherCount ??
    voucherSummary?.orderVouchers?.availableCount ??
    0
  const orderVoucherMinOrderNaira =
    serverVoucherMeta?.orderVoucherMinOrderNaira ??
    voucherSummary?.orderVouchers?.minOrderNaira ??
    10000
  const orderVoucherTicketNaira =
    voucherSummary?.orderVouchers?.ticketAmountNaira ?? 5000
  const eligibleOrderVoucherNaira =
    serverVoucherMeta?.eligibleOrderVoucherAmountNaira ??
    (availableOrderVoucherCount > 0 && voucherEligibleSubtotal >= orderVoucherMinOrderNaira
      ? Math.min(orderVoucherTicketNaira, voucherEligibleSubtotal)
      : 0)

  const canApplyOrderVoucher = availableOrderVoucherCount > 0 && eligibleOrderVoucherNaira > 0
  const orderVoucherDiscount =
    canApplyOrderVoucher && applyOrderVoucher ? eligibleOrderVoucherNaira : 0

  const remainingEligibleForWallet = Math.max(0, voucherEligibleSubtotal - orderVoucherDiscount)
  const canApplyVoucher = availableVoucherNaira > 0 && remainingEligibleForWallet > 0
  const walletVoucherDiscount =
    canApplyVoucher && applyVoucher
      ? Math.min(availableVoucherNaira, remainingEligibleForWallet)
      : 0
  const voucherDiscount = orderVoucherDiscount + walletVoucherDiscount

  const allServices = effectiveItems.length > 0 && effectiveItems.every((it) => it.type === 'SERVICE')
  const deliveryFee = allServices
    ? 0
    : parseKoboToNgn(selectedLocation?.deliveryFeeKobo)
  const grandTotal = Math.max(0, itemsSubtotal - voucherDiscount + deliveryFee)

  const offeringTitle = offering?.title || offering?.name || 'Commerce Offering'
  const vendorName = offering?.vendor?.name || 'Upward Partner'
  const primaryImage =
    offering?.imageUrl ||
    offering?.media?.find((m) => m.isPrimary)?.mediaUrl ||
    offering?.media?.[0]?.mediaUrl
  const isService = (offering?.type === 'SERVICE') || allServices

  // Validate which items in the order can be delivered / serviced in the selected zone
  const undeliverableItems = useMemo(() => {
    if (
      !selectedLocation?.zoneTag ||
      selectedLocation.zoneTag === 'UNCONFIGURED' ||
      selectedLocation.zoneTag === 'UNCOVERED'
    ) {
      return effectiveItems
    }
    return effectiveItems.filter((item) => {
      if (offering && item.offeringId === offering.id) {
        return !isItemDeliverableToZone(offering, selectedLocation.zoneTag)
      }
      return !isItemDeliverableToZone(item, selectedLocation.zoneTag)
    })
  }, [effectiveItems, offering, selectedLocation?.zoneTag])

  const isAllItemsDeliverable = undeliverableItems.length === 0

  const undeliverableSummary = useMemo(() => {
    if (undeliverableItems.length === 0) return null
    if (undeliverableItems.length === 1) {
      const item = undeliverableItems[0]
      return `"${item.title}" cannot be fulfilled in ${selectedLocation?.zoneName || selectedLocation?.address} (${item.vendorName || 'Vendor'} does not service this zone)`
    }
    return `${undeliverableItems.length} items in your order cannot be fulfilled in ${selectedLocation?.zoneName || selectedLocation?.address}`
  }, [undeliverableItems, selectedLocation])

  const isZoneDeliverable = Boolean(
    selectedLocation?.isDelivering &&
      isAllItemsDeliverable &&
      selectedLocation?.zoneTag &&
      selectedLocation.zoneTag !== 'UNCONFIGURED' &&
      selectedLocation.zoneTag !== 'UNCOVERED',
  )

  const normalizePhoneForCompare = (value: string) =>
    value.replace(/[\s\-()]/g, '').trim()

  const hasSavedProfilePhone = Boolean(initialPhone.trim())
  const isPhoneValid = watchedRecipientPhone.trim().length >= 8
  // Show the "Save to profile" toggle immediately when user has no saved phone so the layout stays calm while typing
  const isAddingMissingPhone = !hasSavedProfilePhone
  const isUpdatingExistingPhone =
    hasSavedProfilePhone &&
    isPhoneValid &&
    normalizePhoneForCompare(watchedRecipientPhone) !==
      normalizePhoneForCompare(initialPhone)

  const hasValidRecipient =
    watchedRecipientName.trim().length >= 2 && isPhoneValid
  const hasValidAddress =
    isEstateDestination || currentStreetAddress.trim().length >= 3
  // Only collapse into Express Summary when not actively editing (and zone is deliverable)
  const showExpressSummary = !isEditingDetails && isZoneDeliverable

  const onSubmit = async (data: CheckoutFormData) => {
    if (!isZoneDeliverable) {
      setIsEditingDetails(true)
      setErrorMessage(
        undeliverableSummary ||
          (isService
            ? 'Service coverage is not currently supported for this zone. Please select a supported location to proceed.'
            : 'Delivery is not currently supported for this zone. Please select a supported delivery zone to proceed.'),
      )
      return
    }

    const trimmedStreet = (data.streetAddress || '').trim()
    if (!isEstateDestination && trimmedStreet.length < 3) {
      setIsEditingDetails(true)
      setError('streetAddress', {
        type: 'manual',
        message: 'Specific street address and house/flat number is required',
      })
      return
    }

    if (itemsSubtotal <= 0) {
      setErrorMessage(
        'Services requiring custom quotes cannot be checked out with ₦0. Please submit a Quote Request instead.',
      )
      return
    }

    try {
      setIsProcessing(true)
      setErrorMessage(null)

      // Fire-and-forget profile phone sync (0ms impact on checkout speed)
      const submittedPhone = data.recipientPhone.trim()
      const shouldPersistPhone =
        (!hasSavedProfilePhone && savePhoneToProfile && submittedPhone.length >= 8) ||
        (hasSavedProfilePhone &&
          updateProfilePhone &&
          normalizePhoneForCompare(submittedPhone) !==
            normalizePhoneForCompare(initialPhone))

      if (shouldPersistPhone) {
        void api
          .updateProfile({ phone: submittedPhone })
          .then((res) => {
            if (res?.success !== false) {
              void refreshUser()
            }
          })
          .catch(() => {
            // Non-blocking: never fail checkout if background profile sync fails
          })
      }

      const zoneLabel = selectedLocation.zoneName || selectedLocation.address
      const trimmedLandmark = !isEstateDestination ? (data.landmark || '').trim() : ''
      const trimmedNotes = !isEstateDestination ? (data.deliveryNotes || '').trim() : ''
      const fullDeliveryAddress = trimmedStreet
        ? `${trimmedStreet}, ${zoneLabel}${trimmedLandmark ? ` (Near ${trimmedLandmark})` : ''}`
        : `${zoneLabel}${trimmedLandmark ? ` (Near ${trimmedLandmark})` : ''}`

      // Generate a short, deterministic idempotency key per cart+destination+voucher fingerprint so retries/reboots never create duplicates
      const rawSig = `${effectiveItems
        .map((it) => `${it.offeringId}:${it.quantity}`)
        .sort()
        .join(',')}|${selectedLocation.zoneTag || 'std'}|${canApplyVoucher && applyVoucher ? 'v1' : 'v0'}|${Math.floor(Date.now() / (5 * 60 * 1000))}`
      let hash = 2166136261
      for (let i = 0; i < rawSig.length; i++) {
        hash ^= rawSig.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
      }
      const checkoutKey = `chk-${(hash >>> 0).toString(36)}-${effectiveItems.length}`

      // 1. Create order on the backend (Market List uses authoritative locked prices + cycle date)
      const orderResult = isMarketListCheckout
        ? await checkoutMarketList({
            recipientName: data.recipientName,
            recipientPhone: data.recipientPhone,
            deliveryAddress: fullDeliveryAddress,
            deliveryZoneTag: selectedLocation.zoneTag,
            preferredCycleKey: getStoredPreferredCycleKey(selectedLocation.zoneTag) || undefined,
            deliveryNotes: trimmedNotes || undefined,
            applyVoucher: canApplyVoucher && applyVoucher,
            applyOrderVoucher: canApplyOrderVoucher && applyOrderVoucher,
            idempotencyKey: checkoutKey,
          })
        : await createOrder.mutateAsync({
            recipientName: data.recipientName,
            recipientPhone: data.recipientPhone,
            deliveryAddress: fullDeliveryAddress,
            deliveryZoneTag: selectedLocation.zoneTag,
            deliveryNotes: trimmedNotes || undefined,
            applyVoucher: canApplyVoucher && applyVoucher,
            applyOrderVoucher: canApplyOrderVoucher && applyOrderVoucher,
            idempotencyKey: checkoutKey,
            items: effectiveItems.map((it) => ({
              offeringUuid: it.offeringUuid,
              offeringId: it.offeringId,
              quantity: it.quantity,
            })),
          })
      const createdOrder = orderResult.order

      if (!createdOrder?.uuid) {
        throw new Error('Order could not be created. Please try again.')
      }

      // 1b. If 100% covered by Upward Voucher, order is already confirmed & PAID
      if (orderResult.paymentRequired === false) {
        if (isMarketListCheckout) {
          queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
        }
        toast.success('Order confirmed and paid with your Upward voucher!')
        onSuccess?.()
        onClose()
        router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
        return
      }

      // 2. Payment execution: Wallet (full or shortfall top-up) OR Direct Paystack
      const orderTotalKobo = BigInt(
        createdOrder.totalAmountKobo || String(Math.round(grandTotal * 100)),
      )

      if (paymentMethod === 'WALLET') {
        if (walletAvailableKobo >= orderTotalKobo) {
          // 1-tap instant move: Available -> Held in Upward Escrow
          await payWithWallet.mutateAsync(createdOrder.uuid)
          if (isMarketListCheckout) {
            queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
          }
          toast.success('Paid from Shopping Wallet! Funds are protected in Upward Escrow.')
          onSuccess?.()
          onClose()
          router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
          return
        }

        // Top up shortfall via Paystack (enforcing ₦10,000 minimum on first wallet deposit), then lock order total in Escrow
        const rawShortfallKobo = orderTotalKobo - walletAvailableKobo
        const minFirstTopUpKobo = BigInt(1000000)
        const shortfallKobo =
          isFirstWalletTopUp && rawShortfallKobo < minFirstTopUpKobo
            ? minFirstTopUpKobo
            : rawShortfallKobo
        const shortfallNaira = Math.ceil(Number(shortfallKobo) / 100)
        const fundInit = await initWalletFunding.mutateAsync({
          amountKobo: Number(shortfallKobo),
          orderUuid: createdOrder.uuid,
        })

        if (fundInit.accessCode) {
          try {
            const paidRef = await openPaystackInline(fundInit.accessCode, shortfallNaira)
            const verifyRes = await verifyWalletFunding.mutateAsync({
              reference: paidRef || fundInit.reference,
              orderUuid: createdOrder.uuid,
            })
            if (isMarketListCheckout) {
              queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
            }
            toast.success(
              verifyRes?.voucherPackAwarded
                ? 'Wallet topped up, order paid & 3 × ₦5,000 vouchers unlocked!'
                : 'Wallet topped up & order paid! Funds are protected in Upward Escrow.',
            )
            onSuccess?.()
            onClose()
            router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
            return
          } catch (popupErr: any) {
            if (popupErr?.message === 'Payment cancelled') {
              toast.info(
                isMarketListCheckout
                  ? 'Top-up cancelled. Your Market List items & locked prices are still saved!'
                  : 'Top-up was cancelled. You can resume payment anytime from My Orders.',
              )
              onClose()
              return
            }
            throw popupErr
          }
        } else if (fundInit.authorizationUrl) {
          window.location.href = fundInit.authorizationUrl
          return
        }
      }

      // 2b. Direct Paystack payment (also lands in Upward Escrow)
      const paymentInit = await initializePayment.mutateAsync(createdOrder.uuid)

      // 3. Open Paystack Inline Checkout popup
      if (paymentInit.accessCode) {
        try {
          const paidReference = await openPaystackInline(paymentInit.accessCode, grandTotal)

          // Authoritatively verify with backend so order transitions to PAID in DB
          try {
            await verifyPayment.mutateAsync({
              orderUuid: createdOrder.uuid,
              reference: paidReference || paymentInit.reference,
            })
          } catch (verifyErr) {
            console.warn('Payment direct verification note:', verifyErr)
          }

          if (isMarketListCheckout) {
            queryClient.invalidateQueries({ queryKey: MARKET_LIST_QUERY_KEY })
          }
          toast.success('Payment confirmed! Your order has been placed.')
          onSuccess?.()
          onClose()
          router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
        } catch (popupErr: any) {
          if (popupErr?.message === 'Payment cancelled') {
            toast.info(
              isMarketListCheckout
                ? 'Payment cancelled. Your Market List items & locked prices are still saved!'
                : 'Payment was cancelled. You can resume at any time from My Orders.',
            )
            onClose()
            if (!isMarketListCheckout) {
              onSuccess?.()
              router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
            }
          } else if (paymentInit.authorizationUrl) {
            window.location.href = paymentInit.authorizationUrl
          } else {
            throw popupErr
          }
        }
      } else if (paymentInit.authorizationUrl) {
        window.location.href = paymentInit.authorizationUrl
      } else {
        toast.success('Order placed successfully!')
        onSuccess?.()
        onClose()
        router.push(`/dashboard/lifestyle/orders?uuid=${createdOrder.uuid}`)
      }
    } catch (err: any) {
      console.error('Order creation failed:', err)
      setErrorMessage(
        err?.message || 'Could not initiate checkout. Please try again or contact support.',
      )
    } finally {
      setIsProcessing(false)
    }
  }

  if (!isOpen || !mounted) return null

  return createPortal(
    <div
      className="checkout-sheet__backdrop"
      onClick={() => !isProcessing && onClose()}
      role="presentation"
    >
      <div
        className="checkout-sheet__panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Secure Commerce Checkout"
      >
        {/* Drag handle pill */}
        <div className="checkout-sheet__handle" aria-hidden="true" />

        {/* Modal Header */}
        <div className="checkout-sheet__header">
          <div>
            <h3 className="checkout-sheet__title">
              {isService ? 'Secure Booking' : 'Secure Checkout'}
            </h3>
            <p className="checkout-sheet__subtitle">
              {isService
                ? 'Verify your service location & schedule securely.'
                : 'Verify your delivery address & checkout securely.'}
            </p>
          </div>
          <button
            type="button"
            className="checkout-sheet__close"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Close checkout"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Form Body */}
        <form
          onSubmit={handleSubmit(onSubmit, () => setIsEditingDetails(true))}
          className="checkout-sheet__body"
        >
          {errorMessage && (
            <div className="checkout-sheet__alert" role="alert">
              <AlertCircle size={16} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Item Summary Card */}
          {isMultiItem ? (
            <div className="checkout-sheet__items-multi">
              <div className="checkout-sheet__items-multi-header">
                <span className="checkout-sheet__items-multi-count">
                  Order Items ({effectiveItems.reduce((acc, ci) => acc + ci.quantity, 0)})
                </span>
                <span className="checkout-sheet__items-multi-subtotal">
                  {formatNgn(itemsSubtotal)}
                </span>
              </div>
              <div className="checkout-sheet__items-multi-list">
                {effectiveItems.map((item) => (
                  <div key={item.offeringId} className="checkout-sheet__item-row">
                    <div className="checkout-sheet__item-row-left">
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="checkout-sheet__item-row-thumb"
                        />
                      ) : (
                        <div className="checkout-sheet__item-row-thumb-placeholder">
                          <ShoppingBag size={14} />
                        </div>
                      )}
                      <div className="checkout-sheet__item-row-info">
                        <div className="checkout-sheet__item-row-title">
                          {item.title}
                        </div>
                        <div className="checkout-sheet__item-row-meta">
                          <span>Qty: {item.quantity}</span>
                          <span>•</span>
                          <span>{item.vendorName || 'Upward Partner'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="checkout-sheet__item-row-price">
                      {formatNgn(item.price * item.quantity)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="checkout-sheet__item-card">
              {primaryImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={primaryImage}
                  alt={offeringTitle}
                  className="checkout-sheet__item-thumb"
                />
              ) : (
                <div className="checkout-sheet__item-thumb-placeholder">
                  <MapPin size={24} />
                </div>
              )}
              <div className="checkout-sheet__item-details">
                <div className="checkout-sheet__item-title">{offeringTitle}</div>
                <div className="checkout-sheet__item-merchant">
                  <span>By {vendorName}</span>
                  <ShieldCheck size={13} className="checkout-sheet__verified-icon" />
                </div>
                <div className="checkout-sheet__item-price">
                  {formatNgn(itemsSubtotal / Math.max(1, quantity))}
                  {offering?.pricingModel === 'STARTING_AT' && (
                    <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-muted)' }}>
                      {' '}starting
                    </span>
                  )}
                </div>
              </div>

              {/* Quantity Stepper (for goods/bundles) */}
              {!isService && (
                <div className="checkout-sheet__stepper">
                  <button
                    type="button"
                    className="checkout-sheet__stepper-btn"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1 || isProcessing}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="checkout-sheet__stepper-value">{quantity}</span>
                  <button
                    type="button"
                    className="checkout-sheet__stepper-btn"
                    onClick={() => setQuantity((q) => q + 1)}
                    disabled={isProcessing}
                    aria-label="Increase quantity"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Express 1-Tap Delivery & Contact Summary (when prefilled) vs Full Edit Form */}
          {showExpressSummary ? (
            <div className="checkout-express">
              <div className="checkout-express__header">
                <span className="checkout-express__eyebrow">
                  {isService ? 'Service & Contact' : 'Delivery & Contact'}
                </span>
                <button
                  type="button"
                  className="checkout-express__edit-btn"
                  onClick={() => setIsEditingDetails(true)}
                  disabled={isProcessing}
                >
                  <Pencil size={12} />
                  <span>Edit</span>
                </button>
              </div>

              {/* Row 1: Destination / Estate */}
              <div
                className="checkout-express__row checkout-express__row--interactive"
                onClick={() => !isProcessing && setIsZonePickerOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
                    e.preventDefault()
                    setIsZonePickerOpen(true)
                  }
                }}
              >
                <div className="checkout-express__icon">
                  <MapPin size={15} />
                </div>
                <div className="checkout-express__content">
                  <div className="checkout-express__primary">
                    {selectedLocation.zoneName || selectedLocation.address}
                  </div>
                  <div className="checkout-express__secondary">
                    {currentStreetAddress.trim() ? (
                      <span>{currentStreetAddress.trim()}</span>
                    ) : (
                      <span>
                        {allServices
                          ? 'On-site service'
                          : selectedLocation.deliveryFeeKobo
                            ? `Delivery: ${formatNgn(parseKoboToNgn(selectedLocation.deliveryFeeKobo))}`
                            : 'Free estate delivery'}
                      </span>
                    )}
                  </div>
                </div>
                <span className="checkout-express__chevron">
                  <span>Change</span>
                  <ChevronRight size={13} />
                </span>
              </div>

              {/* Quick inline optional flat/unit prompt or multi-rental chip picker for estates */}
              {isEstateDestination && savedRentalAddresses.length >= 2 && (
                <div className="checkout-express__rentals">
                  <div className="saved-address-picker__chips">
                    {savedRentalAddresses.map((rental) => {
                      const isSelected = currentStreetAddress.trim() === rental.address
                      return (
                        <button
                          key={rental.id}
                          type="button"
                          className={`saved-address-picker__chip ${
                            isSelected ? 'saved-address-picker__chip--selected' : ''
                          }`}
                          onClick={() => {
                            setValue('streetAddress', isSelected ? '' : rental.address, {
                              shouldValidate: true,
                            })
                            clearErrors('streetAddress')
                          }}
                          disabled={isProcessing}
                          title={rental.address}
                        >
                          <Home size={12} style={{ flexShrink: 0 }} />
                          <span className="saved-address-picker__chip-text">
                            {rental.address}
                          </span>
                          {isSelected && <Check size={12} style={{ flexShrink: 0 }} />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {isEstateDestination && !currentStreetAddress.trim() && savedRentalAddresses.length < 2 && (
                <button
                  type="button"
                  className="checkout-express__add-unit"
                  onClick={() => setIsEditingDetails(true)}
                  disabled={isProcessing}
                >
                  <Plus size={12} />
                  <span>Add flat / room number (optional)</span>
                </button>
              )}

              <div className="checkout-express__divider" />

              {/* Row 2: Recipient Name & Phone */}
              <div
                className="checkout-express__row checkout-express__row--interactive"
                onClick={() => !isProcessing && setIsEditingDetails(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
                    e.preventDefault()
                    setIsEditingDetails(true)
                  }
                }}
              >
                <div className="checkout-express__icon">
                  <User size={15} />
                </div>
                <div className="checkout-express__content">
                  <div className="checkout-express__primary">
                    {watchedRecipientName.trim()}
                  </div>
                  <div className="checkout-express__secondary">
                    {watchedRecipientPhone.trim()}
                  </div>
                </div>
                <span className="checkout-express__chevron">
                  <ChevronRight size={13} />
                </span>
              </div>
            </div>
          ) : (
            <div className="checkout-edit-panel">
              {hasValidRecipient && hasValidAddress && isZoneDeliverable && (
                <div className="checkout-edit-panel__bar">
                  <span className="checkout-edit-panel__title">Edit Delivery Details</span>
                  <button
                    type="button"
                    className="checkout-edit-panel__done"
                    onClick={() => setIsEditingDetails(false)}
                    disabled={isProcessing}
                  >
                    <Check size={13} />
                    <span>Done</span>
                  </button>
                </div>
              )}

              {/* Recipient & Contact Details */}
              <div className="checkout-sheet__section">
                <h4 className="checkout-sheet__section-title">Recipient &amp; Contact</h4>
                <div className="checkout-sheet__grid">
                  <div className="checkout-sheet__field">
                    <label className="checkout-sheet__label" htmlFor="recipientName">
                      Full Name
                    </label>
                    <input
                      id="recipientName"
                      type="text"
                      className={`checkout-sheet__input ${
                        errors.recipientName ? 'checkout-sheet__input--error' : ''
                      }`}
                      placeholder="e.g. Samuel Adeleke"
                      disabled={isProcessing}
                      {...register('recipientName')}
                    />
                    {errors.recipientName && (
                      <span className="checkout-sheet__field-error">
                        {errors.recipientName.message}
                      </span>
                    )}
                  </div>

                  <div className="checkout-sheet__field">
                    <label className="checkout-sheet__label" htmlFor="recipientPhone">
                      Phone Number <span style={{ color: 'var(--clay)' }}>*</span>
                    </label>
                    <input
                      id="recipientPhone"
                      type="tel"
                      className={`checkout-sheet__input ${
                        errors.recipientPhone ? 'checkout-sheet__input--error' : ''
                      }`}
                      placeholder="e.g. 08012345678"
                      disabled={isProcessing}
                      {...register('recipientPhone')}
                    />
                    {errors.recipientPhone && (
                      <span className="checkout-sheet__field-error">
                        {errors.recipientPhone.message}
                      </span>
                    )}
                  </div>
                </div>

                {(isAddingMissingPhone || isUpdatingExistingPhone) && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={
                      isAddingMissingPhone ? savePhoneToProfile : updateProfilePhone
                    }
                    className={`checkout-phone-sync ${
                      (isAddingMissingPhone ? savePhoneToProfile : updateProfilePhone)
                        ? 'checkout-phone-sync--on'
                        : ''
                    }`}
                    onClick={() => {
                      if (isAddingMissingPhone) {
                        setSavePhoneToProfile((prev) => !prev)
                      } else {
                        setUpdateProfilePhone((prev) => !prev)
                      }
                    }}
                    disabled={isProcessing}
                  >
                    <span className="checkout-phone-sync__copy">
                      <span className="checkout-phone-sync__title">
                        {isAddingMissingPhone
                          ? 'Save phone number to my profile'
                          : 'Update phone number in my profile'}
                      </span>
                      <span className="checkout-phone-sync__sub">
                        {isAddingMissingPhone
                          ? 'Prefills automatically for 1-tap checkout next time'
                          : 'Replaces your saved number for future orders'}
                      </span>
                    </span>
                    <span
                      className={`checkout-phone-sync__switch ${
                        (isAddingMissingPhone ? savePhoneToProfile : updateProfilePhone)
                          ? 'checkout-phone-sync__switch--on'
                          : ''
                      }`}
                      aria-hidden="true"
                    >
                      <span className="checkout-phone-sync__knob" />
                    </span>
                  </button>
                )}
              </div>

              {/* Delivery / Service Coverage Zone Section */}
              <div className="checkout-sheet__section">
                <div className="checkout-sheet__section-header">
                  <h4 className="checkout-sheet__section-title">
                    {isService ? 'Service Location' : 'Delivery Destination'}{' '}
                    <span style={{ color: 'var(--clay)' }}>*</span>
                  </h4>
                </div>

                {/* Clean Single Location Field */}
                <div
                  className={`checkout-sheet__location-field ${
                    !isZoneDeliverable ? 'checkout-sheet__location-field--error' : ''
                  }`}
                  onClick={() => setIsZonePickerOpen(true)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setIsZonePickerOpen(true)
                    }
                  }}
                >
                  <div
                    className={`checkout-sheet__location-field-icon ${
                      !isZoneDeliverable ? 'checkout-sheet__location-field-icon--warn' : ''
                    }`}
                  >
                    <MapPin size={16} />
                  </div>

                  <div className="checkout-sheet__location-field-body">
                    <div className="checkout-sheet__location-field-name">
                      {selectedLocation.zoneName || selectedLocation.address}
                    </div>
                    <div className="checkout-sheet__location-field-sub">
                      {isZoneDeliverable ? (
                        <span>
                          {selectedLocation.state || 'Selected Zone'} •{' '}
                          {allServices
                            ? 'On-site service'
                            : selectedLocation.deliveryFeeKobo
                              ? `Delivery: ${formatNgn(parseKoboToNgn(selectedLocation.deliveryFeeKobo))}`
                              : 'Free Delivery'}
                        </span>
                      ) : (
                        <span className="checkout-sheet__location-field-error-msg">
                          {undeliverableSummary ||
                            selectedLocation.pauseReason ||
                            'Currently outside active coverage area'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="checkout-sheet__location-field-action">
                    <span>Change</span>
                    <ChevronRight size={13} />
                  </div>
                </div>

                <div className="checkout-sheet__field">
                  <div className="saved-address-picker__header">
                    <label
                      className="checkout-sheet__label"
                      htmlFor="streetAddress"
                      style={{ marginBottom: 0 }}
                    >
                      {isEstateDestination
                        ? 'Apartment / Flat / Room Number (Optional)'
                        : isService
                          ? 'Service Address & House / Apartment Number'
                          : 'Specific Street Address & House / Unit Number'}{' '}
                      {!isEstateDestination && (
                        <span style={{ color: 'var(--clay)' }}>*</span>
                      )}
                    </label>
                    {savedRentalAddresses.length === 1 &&
                      currentStreetAddress?.trim() === savedRentalAddresses[0].address && (
                        <button
                          type="button"
                          className="saved-address-picker__clear"
                          onClick={() =>
                            setValue('streetAddress', '', { shouldValidate: false })
                          }
                          disabled={isProcessing}
                        >
                          Use different
                        </button>
                      )}
                  </div>

                  {savedRentalAddresses.length >= 2 && (
                    <div className="saved-address-picker">
                      <span className="saved-address-picker__label">
                        {isService
                          ? 'Choose a saved rental for this service'
                          : 'Choose a saved rental to deliver to'}
                      </span>
                      <div className="saved-address-picker__chips">
                        {savedRentalAddresses.map((rental) => {
                          const isSelected = currentStreetAddress?.trim() === rental.address
                          return (
                            <button
                              key={rental.id}
                              type="button"
                              className={`saved-address-picker__chip ${
                                isSelected ? 'saved-address-picker__chip--selected' : ''
                              }`}
                              onClick={() => {
                                setValue('streetAddress', isSelected ? '' : rental.address, {
                                  shouldValidate: true,
                                })
                                clearErrors('streetAddress')
                              }}
                              disabled={isProcessing}
                              title={rental.address}
                            >
                              <Home size={13} style={{ flexShrink: 0 }} />
                              <span className="saved-address-picker__chip-text">
                                {rental.address}
                              </span>
                              {isSelected && <Check size={13} style={{ flexShrink: 0 }} />}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="checkout-sheet__input-with-icon">
                    <MapPin size={16} className="checkout-sheet__input-icon" />
                    <input
                      id="streetAddress"
                      type="text"
                      className={`checkout-sheet__input checkout-sheet__input--icon ${
                        errors.streetAddress ? 'checkout-sheet__input--error' : ''
                      }`}
                      placeholder={
                        isEstateDestination
                          ? 'e.g. Block B, Flat 4 (Optional)'
                          : 'e.g. 14 Adeleke Street, Block B Flat 4'
                      }
                      disabled={isProcessing}
                      {...register('streetAddress')}
                    />
                  </div>
                  {errors.streetAddress && (
                    <span className="checkout-sheet__field-error">
                      {errors.streetAddress.message}
                    </span>
                  )}
                </div>

                {/* Nearest Landmark & Gate Code — only shown for non-estate destinations */}
                {!isEstateDestination && (
                  <div className="checkout-sheet__grid">
                    <div className="checkout-sheet__field">
                      <label className="checkout-sheet__label" htmlFor="landmark">
                        Nearest Landmark (Optional)
                      </label>
                      <input
                        id="landmark"
                        type="text"
                        className="checkout-sheet__input"
                        placeholder="e.g. Opposite Ebeano Supermarket"
                        disabled={isProcessing}
                        {...register('landmark')}
                      />
                    </div>

                    <div className="checkout-sheet__field">
                      <label className="checkout-sheet__label" htmlFor="deliveryNotes">
                        {isService
                          ? 'Gate Code / Specialist Notes (Optional)'
                          : 'Gate Code / Driver Notes (Optional)'}
                      </label>
                      <input
                        id="deliveryNotes"
                        type="text"
                        className="checkout-sheet__input"
                        placeholder={
                          isService
                            ? 'e.g. Call at the main gate, apartment floor or specialist access notes'
                            : 'e.g. Call at the main gate'
                        }
                        disabled={isProcessing}
                        {...register('deliveryNotes')}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Opt-in ₦5,000 Order Voucher Ticket (1 per eligible order ≥ ₦10,000, stackable with Voucher Wallet) */}
          {availableOrderVoucherCount > 0 && voucherEligibleSubtotal > 0 && (
            canApplyOrderVoucher ? (
              <button
                type="button"
                className={`voucher-apply-card ${applyOrderVoucher ? 'voucher-apply-card--active' : ''}`}
                onClick={() => setApplyOrderVoucher((prev) => !prev)}
                disabled={isProcessing}
                role="switch"
                aria-checked={applyOrderVoucher}
              >
                <div className="voucher-apply-card__left">
                  <span className="voucher-apply-card__icon" aria-hidden="true">
                    <Ticket size={16} />
                  </span>
                  <div className="voucher-apply-card__copy">
                    <span className="voucher-apply-card__title">
                      Apply {formatNgn(orderVoucherTicketNaira)} Order Voucher ({availableOrderVoucherCount} left)
                    </span>
                    <span
                      className={`voucher-apply-card__sub ${
                        applyOrderVoucher ? 'voucher-apply-card__sub--saving' : ''
                      }`}
                    >
                      {applyOrderVoucher
                        ? `Saving ${formatNgn(orderVoucherDiscount)} on this order`
                        : `1 voucher per eligible order (${formatNgn(orderVoucherMinOrderNaira)}+)`}
                    </span>
                  </div>
                </div>
                <span
                  className={`voucher-apply-card__switch ${
                    applyOrderVoucher ? 'voucher-apply-card__switch--on' : ''
                  }`}
                  aria-hidden="true"
                >
                  <span className="voucher-apply-card__knob" />
                </span>
              </button>
            ) : (
              <div
                className="voucher-apply-card"
                style={{ opacity: 0.65, cursor: 'not-allowed' }}
              >
                <div className="voucher-apply-card__left">
                  <span className="voucher-apply-card__icon" aria-hidden="true">
                    <Ticket size={16} />
                  </span>
                  <div className="voucher-apply-card__copy">
                    <span className="voucher-apply-card__title">
                      {formatNgn(orderVoucherTicketNaira)} Order Voucher ({availableOrderVoucherCount} left)
                    </span>
                    <span className="voucher-apply-card__sub">
                      Add {formatNgn(Math.max(0, orderVoucherMinOrderNaira - voucherEligibleSubtotal))} more in eligible items to unlock
                    </span>
                  </div>
                </div>
              </div>
            )
          )}

          {/* Opt-in Upward Voucher Wallet Card (stackable with ₦5k order voucher) */}
          {canApplyVoucher && (
            <button
              type="button"
              className={`voucher-apply-card ${applyVoucher ? 'voucher-apply-card--active' : ''}`}
              onClick={() => setApplyVoucher((prev) => !prev)}
              disabled={isProcessing}
              role="switch"
              aria-checked={applyVoucher}
            >
              <div className="voucher-apply-card__left">
                <span className="voucher-apply-card__icon" aria-hidden="true">
                  <Ticket size={16} />
                </span>
                <div className="voucher-apply-card__copy">
                  <span className="voucher-apply-card__title">Apply Voucher Wallet Balance</span>
                  <span
                    className={`voucher-apply-card__sub ${
                      applyVoucher ? 'voucher-apply-card__sub--saving' : ''
                    }`}
                  >
                    {applyVoucher
                      ? `Saving ${formatNgn(walletVoucherDiscount)} on this order`
                      : `${formatNgn(availableVoucherNaira)} available`}
                  </span>
                </div>
              </div>
              <span
                className={`voucher-apply-card__switch ${
                  applyVoucher ? 'voucher-apply-card__switch--on' : ''
                }`}
                aria-hidden="true"
              >
                <span className="voucher-apply-card__knob" />
              </span>
            </button>
          )}

          {/* Ledger Breakdown */}
          <div className="checkout-sheet__ledger">
            <div className="checkout-sheet__ledger-row">
              <span className="checkout-sheet__ledger-label">
                Subtotal ({effectiveItems.reduce((sum, it) => sum + it.quantity, 0)}{' '}
                {effectiveItems.reduce((sum, it) => sum + it.quantity, 0) === 1 ? 'item' : 'items'})
              </span>
              <span className="checkout-sheet__ledger-val">
                {formatNgn(itemsSubtotal)}
              </span>
            </div>

            {voucherDiscount > 0 && (
              <div className="checkout-sheet__ledger-row">
                <span className="checkout-sheet__ledger-label">Upward Voucher</span>
                <span className="checkout-sheet__ledger-val voucher-ledger-discount">
                  -{formatNgn(voucherDiscount)}
                </span>
              </div>
            )}

            <div className="checkout-sheet__ledger-row">
              <span className="checkout-sheet__ledger-label">
                {isService ? 'Service Callout' : 'Delivery Fee'}
              </span>
              <span
                className={`checkout-sheet__ledger-val ${
                  deliveryFee === 0 ? 'checkout-sheet__ledger-val--free' : ''
                }`}
              >
                {deliveryFee === 0 ? 'Free' : formatNgn(deliveryFee)}
              </span>
            </div>

            <div className="checkout-sheet__ledger-divider" />

            <div className="checkout-sheet__ledger-row checkout-sheet__ledger-row--total">
              <span className="checkout-sheet__ledger-label-total">Total Due</span>
              <span className="checkout-sheet__ledger-val-total">
                {formatNgn(grandTotal)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector (Wallet / Shortfall Top-Up / Paystack) */}
          {grandTotal > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--text-muted, #7a736a)',
                }}
              >
                Payment Method
              </div>

              <button
                type="button"
                onClick={() => {
                  setHasChosenMethod(true)
                  setPaymentMethod('WALLET')
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 14,
                  border:
                    paymentMethod === 'WALLET'
                      ? '1.5px solid var(--clay, #d97757)'
                      : '1px solid var(--border, #e5dfd6)',
                  background:
                    paymentMethod === 'WALLET' ? 'rgba(217, 119, 87, 0.06)' : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Wallet
                    size={18}
                    style={{
                      color:
                        paymentMethod === 'WALLET'
                          ? 'var(--clay, #d97757)'
                          : 'var(--text-muted, #7a736a)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text, #1a1714)' }}>
                      Upward Shopping Wallet
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted, #6b6560)' }}>
                      {walletAvailableNaira >= grandTotal
                        ? `Available: ${formatNgn(walletAvailableNaira)} · Instant 1-tap checkout`
                        : walletAvailableNaira > 0
                        ? `Use ${formatNgn(walletAvailableNaira)} balance + top up ${formatNgn(Math.max(0, grandTotal - walletAvailableNaira))}`
                        : `Balance: ₦0 · Fund ${formatNgn(grandTotal)} via Paystack & pay`}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    border:
                      paymentMethod === 'WALLET'
                        ? '5px solid var(--clay, #d97757)'
                        : '1.5px solid #cbd5e1',
                    flexShrink: 0,
                  }}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setHasChosenMethod(true)
                  setPaymentMethod('PAYSTACK')
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 14,
                  border:
                    paymentMethod === 'PAYSTACK'
                      ? '1.5px solid var(--clay, #d97757)'
                      : '1px solid var(--border, #e5dfd6)',
                  background:
                    paymentMethod === 'PAYSTACK' ? 'rgba(217, 119, 87, 0.06)' : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CreditCard
                    size={18}
                    style={{
                      color:
                        paymentMethod === 'PAYSTACK'
                          ? 'var(--clay, #d97757)'
                          : 'var(--text-muted, #7a736a)',
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text, #1a1714)' }}>
                      Pay Directly via Paystack
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted, #6b6560)' }}>
                      Bank transfer · Protected in Upward Escrow
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    border:
                      paymentMethod === 'PAYSTACK'
                        ? '5px solid var(--clay, #d97757)'
                        : '1.5px solid #cbd5e1',
                    flexShrink: 0,
                  }}
                />
              </button>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  color: '#065f46',
                }}
              >
                <ShieldCheck size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  <strong>Protected by Upward Escrow:</strong> Your payment remains visible in your
                  Escrow Wallet until you confirm delivery of your items.
                </span>
              </div>
            </div>
          )}

          {/* Checkout CTA */}
          <div className="checkout-sheet__footer">
            {!isZoneDeliverable ? (
              <button
                type="button"
                className="checkout-sheet__pay-btn"
                onClick={() => setIsZonePickerOpen(true)}
              >
                <MapPin size={16} />
                <span>Select Eligible Zone to Continue</span>
              </button>
            ) : (
              <button
                type="submit"
                className="checkout-sheet__pay-btn"
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>
                      {grandTotal === 0
                        ? 'Confirming Order...'
                        : paymentMethod === 'WALLET' && walletAvailableNaira >= grandTotal
                        ? 'Locking Funds in Escrow...'
                        : 'Connecting to Paystack...'}
                    </span>
                  </>
                ) : grandTotal === 0 ? (
                  <>
                    <Ticket size={16} />
                    <span>Confirm Order with Voucher (₦0)</span>
                  </>
                ) : paymentMethod === 'WALLET' ? (
                  walletAvailableNaira >= grandTotal ? (
                    <>
                      <Wallet size={16} />
                      <span>Pay {formatNgn(grandTotal)} from Wallet</span>
                    </>
                  ) : walletAvailableNaira > 0 ? (
                    <>
                      <Wallet size={16} />
                      <span>
                        Top Up {formatNgn(Math.max(0, grandTotal - walletAvailableNaira))} &amp; Pay
                      </span>
                    </>
                  ) : (
                    <>
                      <Wallet size={16} />
                      <span>Fund {formatNgn(grandTotal)} &amp; Pay via Wallet</span>
                    </>
                  )
                ) : (
                  <>
                    <Lock size={16} />
                    <span>
                      {isService ? 'Book & Pay' : 'Pay'} {formatNgn(grandTotal)} with Paystack
                    </span>
                  </>
                )}
              </button>
            )}
            <p className="checkout-sheet__security-note">
              {grandTotal === 0
                ? 'Fully covered by your Upward voucher balance.'
                : paymentMethod === 'WALLET' && walletAvailableNaira >= grandTotal
                ? 'Instant move from your Shopping Wallet into Upward Escrow.'
                : 'Payments are processed securely via Paystack and protected by Upward Escrow.'}
            </p>
          </div>
        </form>
      </div>

      {/* Zone Chooser Modal for In-Checkout Selection */}
      <BottomSheetModal
        isOpen={isZonePickerOpen}
        onClose={() => {
          setIsZonePickerOpen(false)
          setZoneSearch('')
        }}
        title={isService ? 'Choose Service Coverage Zone' : 'Choose Delivery Coverage Zone'}
        subtitle="Select a covered region to update delivery fees and proceed with checkout."
        maxWidth="500px"
      >
        <div className="delivery-sheet__search-box">
          <Search size={16} className="delivery-sheet__search-icon" />
          <input
            type="text"
            placeholder="Search zones by city, state, or area..."
            value={zoneSearch}
            onChange={(e) => setZoneSearch(e.target.value)}
            className="delivery-sheet__search-input"
            autoFocus
          />
          {zoneSearch && (
            <button
              type="button"
              onClick={() => setZoneSearch('')}
              className="delivery-sheet__search-clear"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="delivery-sheet__content" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {filteredZones.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                textAlign: 'center',
                background: 'var(--surface)',
                borderRadius: '16px',
                border: '1px solid var(--shell-border, #f0e9df)',
              }}
            >
              <h4 style={{ margin: '0 0 6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--text)' }}>
                No Matching Zones
              </h4>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                We could not find any active coverage zone matching &quot;{zoneSearch}&quot;.
              </p>
            </div>
          ) : (
            filteredZones.map((zone) => {
              const isSupported = effectiveItems.every((item) => {
                if (offering && item.offeringId === offering.id) {
                  return isItemDeliverableToZone(offering, zone.tag)
                }
                return isItemDeliverableToZone(item, zone.tag)
              })
              const isSelected = selectedLocation.zoneTag === zone.tag
              return (
                <button
                  key={zone.tag}
                  type="button"
                  className={`delivery-sheet__option ${
                    isSelected ? 'delivery-sheet__option--selected' : ''
                  }`}
                  onClick={() => {
                    const updated: UserDeliveryLocation = {
                      address: zone.areasCovered?.split(',')?.[0]?.trim() || zone.name,
                      label: zone.name,
                      zoneTag: zone.tag,
                      zoneName: zone.name,
                      state: zone.state,
                      isDelivering: isSupported && zone.isDelivering,
                      pauseReason: zone.pauseReason,
                      deliveryFeeKobo: zone.deliveryFeeKobo,
                    }
                    setSelectedLocation(updated)
                    saveStoredDeliveryLocation(updated)
                    onLocationChange?.(updated)
                    setIsZonePickerOpen(false)
                    setZoneSearch('')
                  }}
                >
                  <div className="delivery-sheet__option-icon">
                    <MapPin size={16} />
                  </div>
                  <div className="delivery-sheet__option-details">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="delivery-sheet__option-title">{zone.name}</span>
                      {isSupported && zone.isDelivering ? (
                        <span className="delivery-sheet__tag delivery-sheet__tag--active">
                          Covered
                        </span>
                      ) : (
                        <span className="delivery-sheet__tag delivery-sheet__tag--unsupported">
                          Unavailable
                        </span>
                      )}
                    </div>
                    {zone.areasCovered && (
                      <span className="delivery-sheet__option-areas">{zone.areasCovered}</span>
                    )}
                    <span className="delivery-sheet__option-fee">
                      {allServices
                        ? 'Service Area'
                        : zone.deliveryFeeKobo
                          ? `Fee: ${formatNgn(parseKoboToNgn(zone.deliveryFeeKobo))}`
                          : 'Free Delivery'}
                    </span>
                  </div>
                  {isSelected && (
                    <div className="delivery-sheet__check">
                      <Check size={14} strokeWidth={2.5} />
                    </div>
                  )}
                </button>
              )
            })
          )}
        </div>
      </BottomSheetModal>
    </div>,
    document.body,
  )
}
