export type AllianceSourceType = 'LINKED_INVENTORY' | 'INDEPENDENT'
export type AllianceTargetType = 'PROPERTY' | 'UNIT'
export type AllianceListingIntent = 'RENT' | 'SHORTLET' | 'SALE'
export type AllianceListingStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED'
export type AllianceListingVisibility = 'ALLIANCE' | 'PRIVATE'

export type AllianceShortletCancellationPolicy =
  | 'FLEXIBLE'
  | 'MODERATE'
  | 'STRICT'
  | 'NON_REFUNDABLE'

export interface AllianceShortletBlockedRange {
  id: string
  startDate: string
  endDate: string
  note?: string | null
}

export interface HostShortletBookingSummary {
  offerUuid: string
  referralUuid: string
  guestName: string
  guestPhone: string | null
  guestEmail: string | null
  checkInDate: string
  checkOutDate: string
  nightsCount: number
  guestsCount: number
  totalPackageAmount: number
  currency: string
  status: string
}

export interface AllianceShortletConfig {
  minNights?: number
  maxGuests?: number
  checkInTime?: string
  checkOutTime?: string
  houseRules?: string | null
  requireHostApproval?: boolean
  amenities?: string[]
  cancellationPolicy?: AllianceShortletCancellationPolicy
  cautionRefundNote?: string | null
  blockedDates?: AllianceShortletBlockedRange[]
  photoLabels?: Record<string, string>
}

export interface AllianceQualification {
  id: number
  uuid: string
  slug: string
  name: string
  description?: string | null
  assignedAt: string
}

export interface AlliancePayoutAccount {
  bankName: string
  bankCode?: string | null
  accountNumber: string
  accountName: string
  managedBy: 'UPWARD_PM_SETTLEMENT' | 'ALLIANCE_DIRECT'
}

export interface AllianceSettlementAccount {
  uuid: string
  bankName: string
  bankCode?: string | null
  accountNumber: string
  accountName: string
  title?: string | null
  isPrimary: boolean
  assignedPropertiesCount: number
}

export interface AllianceParentProfileSummary {
  id: number
  uuid: string
  displayName?: string | null
  companyName?: string | null
}

export interface AllianceListingPackageFee {
  label: string
  category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER'
  amount: number
}

export interface AlliancePmProfile {
  id: number
  uuid: string
  pmId: number
  pmUuid?: string
  source?: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT'
  externalPmId?: string | null
  displayName?: string | null
  email?: string | null
  phone?: string | null
  companyName?: string | null
  avatarUrl?: string | null
  verificationStatus?: 'UNVERIFIED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED'
  verificationMethod?: string | null
  verifiedAt?: string | null
  niesvNumber?: string | null
  parentProfileId?: number | null
  parentProfile?: AllianceParentProfileSummary | null
  subAgentStatus?: 'PENDING' | 'APPROVED' | 'REVOKED' | null
  principalSlug?: string | null
  subscriptionTier?: 'FREE' | 'TIER_2' | 'TIER_3' | null
  payoutAccount?: AlliancePayoutAccount | null
  settlementAccounts?: AllianceSettlementAccount[]
  hasExistingUpwardPmAccount?: boolean
  needsUpwardPmPassword?: boolean
  isEnabled: boolean
  canPublishListings?: boolean
  workspaceMode?: 'LITE' | 'FULL'
  selectedWorkspaceMode?: 'LITE' | 'FULL' | null
  workspaceModeSelectedAt?: string | null
  hasSelectedWorkspaceMode?: boolean
  enabledAt?: string | null
  disabledAt?: string | null
  pmTitle?: string | null
  bio?: string | null
  qualifications: AllianceQualification[]
}

export interface UpdateAllianceProfilePayload {
  pmTitle?: string
  bio?: string
  bankName?: string
  bankCode?: string
  accountNumber?: string
  accountName?: string
}

export interface AllianceListing {
  id: number
  uuid: string
  pmId: number
  sourceType: AllianceSourceType
  targetType: AllianceTargetType
  intent: AllianceListingIntent
  status: AllianceListingStatus
  visibility: AllianceListingVisibility
  targetPropertyId: number | null
  targetUnitId: number | null
  isSourceDeleted: boolean
  sourceDeletedAt: string | null
  title: string
  description: string | null
  currency: string
  price: number
  address: string | null
  city: string | null
  state: string | null
  country: string
  propertyType: string | null
  bedrooms: number | null
  bathrooms: number | null
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED' | null
  coBrokerCommissionRate?: number | null
  subAgentCommissionRate?: number | null
  includeCommissionInTotal?: boolean
  packageFees?: AllianceListingPackageFee[]
  documentTemplateId?: number | null
  shortletConfig?: AllianceShortletConfig | null
  shortletBookings?: HostShortletBookingSummary[]
  bookedDateRanges?: Array<{
    checkInDate: string
    checkOutDate: string
    source?: 'BOOKING' | 'HOST_BLOCK'
  }>
  titleDocumentType?: string | null
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  unpublishedAt: string | null
  archivedAt: string | null
  targetProperty?: {
    id: number
    uuid: string
    name: string
    address: string | null
  } | null
  targetUnit?: {
    id: number
    uuid: string
    unitName: string
    rentAmount: number
    status?: string | null
    propertyId: number
    property?: {
      id: number
      uuid: string
      name: string
    }
  } | null
  media?: AllianceListingMedia[]
  trackerCount?: number
  postedBy?: {
    name: string
    email?: string | null
  }
  documentTemplate?: {
    id: number
    uuid: string
    name: string
    type: string
  } | null
  createdBy?: {
    name: string
    email?: string | null
    role: 'Owner' | 'Admin' | 'Team Member'
  } | null
}

export interface AllianceListingMedia {
  id: number
  uuid: string
  listingId: number
  storageKey: string
  publicUrl: string
  mimeType: string
  fileSize: number
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface RequestMediaUploadPayload {
  filename: string
  mimeType: string
  fileSize: number
}

export interface UploadUrlResponse {
  storageKey: string
  uploadUrl: string
  publicUrl: string
  mediaUuid: string
  maxFileSize: number
}

export interface ConfirmMediaUploadPayload {
  storageKey: string
  mimeType: string
  fileSize: number
  publicUrl: string
}

export interface CreateAllianceListingPayload {
  sourceType: AllianceSourceType
  targetType: AllianceTargetType
  intent?: AllianceListingIntent
  visibility?: AllianceListingVisibility
  targetPropertyUuid?: string
  targetUnitUuid?: string
  title: string
  description?: string
  currency?: string
  price?: number
  address?: string
  city?: string
  state?: string
  country?: string
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED'
  coBrokerCommissionRate?: number
  subAgentCommissionRate?: number
  includeCommissionInTotal?: boolean
  packageFees?: AllianceListingPackageFee[]
  documentTemplateId?: number | null
  shortletConfig?: AllianceShortletConfig | null
  shortletBookings?: HostShortletBookingSummary[]
  bookedDateRanges?: Array<{
    checkInDate: string
    checkOutDate: string
    source?: 'BOOKING' | 'HOST_BLOCK'
  }>
  titleDocumentType?: string | null
}

export interface UpdateAllianceListingPayload {
  title?: string
  description?: string
  currency?: string
  price?: number
  intent?: AllianceListingIntent
  visibility?: AllianceListingVisibility
  address?: string
  city?: string
  state?: string
  country?: string
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED'
  coBrokerCommissionRate?: number
  subAgentCommissionRate?: number
  includeCommissionInTotal?: boolean
  packageFees?: AllianceListingPackageFee[]
  documentTemplateId?: number | null
  shortletConfig?: AllianceShortletConfig | null
  shortletBookings?: HostShortletBookingSummary[]
  bookedDateRanges?: Array<{
    checkInDate: string
    checkOutDate: string
    source?: 'BOOKING' | 'HOST_BLOCK'
  }>
  titleDocumentType?: string | null
}

export interface ListAllianceListingsParams {
  scope?: 'MINE' | 'TEAM'
  status?: AllianceListingStatus
  excludeArchived?: boolean
  draftsOnly?: boolean
  search?: string
  targetType?: AllianceTargetType
  sourceType?: AllianceSourceType
  page?: number
  limit?: number
}

export interface ListAllianceListingsResponse {
  items: AllianceListing[]
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasSubAgents?: boolean
    statusCounts?: {
      active: number
      published: number
      draft: number
      archived: number
      total: number
    }
  }
}

// Stage 1E: Discovery Types
export interface DiscoverAllianceOwnerPm {
  uuid: string
  name: string
  companyName?: string | null
  allianceTitle?: string | null
  allianceBio?: string | null
  qualifications: {
    code?: string
    name: string
    description?: string | null
    icon?: string | null
    slug?: string
  }[]
}

export interface AllianceDiscoveredListingSummary {
  id?: number
  uuid: string
  title: string
  headline?: string | null
  description: string | null
  intent: AllianceListingIntent
  shortletConfig?: AllianceShortletConfig | null
  shortletBookings?: HostShortletBookingSummary[]
  bookedDateRanges?: Array<{
    checkInDate: string
    checkOutDate: string
    source?: 'BOOKING' | 'HOST_BLOCK'
  }>
  titleDocumentType?: string | null
  targetType: AllianceTargetType
  sourceType: AllianceSourceType
  propertyType?: string | null
  price: number
  currency: string
  rentPeriod?: string | null
  state?: string | null
  city?: string | null
  area?: string | null
  address?: string | null
  country?: string | null
  bedrooms?: number | null
  bathrooms?: number | null
  toilets?: number | null
  visibility: AllianceListingVisibility
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED' | null
  coBrokerCommissionRate?: number | null
  subAgentCommissionRate?: number | null
  includeCommissionInTotal?: boolean
  viewerRoleForListing?: 'SUB_AGENT' | 'EXTERNAL_AGENT'
  publishedAt?: string | null
  primaryMedia?: {
    uuid: string
    fileUrl?: string
    publicUrl?: string
    mediaType?: string
    caption?: string | null
  } | null
  mediaCount?: number
  media?: AllianceListingMedia[]
  targetProperty?: {
    id: number
    uuid: string
    name: string
    address: string | null
  } | null
  targetUnit?: {
    id: number
    uuid: string
    unitName: string
    rentAmount: number
    status?: string | null
    propertyId: number
    property?: {
      id: number
      uuid: string
      name: string
    }
  } | null
  pm?: {
    id: number
    uuid: string
    name: string
    companyName?: string | null
    allianceProfile?: {
      pmTitle?: string | null
      bio?: string | null
      hasExistingUpwardPmAccount?: boolean
  needsUpwardPmPassword?: boolean
  isEnabled: boolean
    } | null
    qualifications?: {
      qualification: {
        id: number
        uuid: string
        name: string
        slug: string
        description?: string | null
        isActive: boolean
      }
    }[]
  }
  ratingSummary?: {
    averageScore: number
    totalRatings: number
  }
  trackerCount?: number
  isTrackedByCurrentPm?: boolean
}

export interface TrackAllianceListingResponse {
  success: boolean
  isTracked: boolean
}

export interface AllianceDiscoveredListingDetail extends AllianceDiscoveredListingSummary {
  canonicalContext?: {
    isLinked: boolean
    propertyTitle?: string | null
    unitNumber?: string | null
    unitStatus?: string | null
  } | null
}

export interface DiscoverAllianceListingsParams {
  intent?: AllianceListingIntent
  targetType?: AllianceTargetType
  propertyType?: string
  city?: string
  state?: string
  search?: string
  trackedOnly?: boolean
  sortBy?: 'newest' | 'price_asc' | 'price_desc'
  page?: number
  limit?: number
}

export interface DiscoverAllianceListingsResponse {
  items: AllianceDiscoveredListingSummary[]
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// Stage 2: Referral & Lead Types
export type AllianceReferralStatus = 'ACTIVE' | 'CONVERTED' | 'CLOSED'
export type AllianceLeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'VIEWING'
  | 'APPLICATION'
  | 'CONVERTED'
  | 'LOST'

export interface AllianceReferral {
  id: number
  uuid: string
  shareToken?: string
  referralToken?: string
  listingId: number
  referringPmId: number
  matchedUserId: number | null
  clientName: string | null
  clientEmail: string | null
  clientPhone: string | null
  clientNotes?: string | null
  notes?: string | null
  status: AllianceReferralStatus
  stage?: AllianceLeadStage
  leadStage?: AllianceLeadStage
  stageUpdatedAt?: string
  convertedAt: string | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
  shareUrl?: string
  isListingOwner?: boolean
  latestOffer?: {
    uuid: string
    status: string
    totalPackageAmount: number
    checkInDate?: string | null
    checkOutDate?: string | null
    nightsCount?: number | null
    guestsCount?: number | null
    isDepositOnly?: boolean
  } | null
  referralSource?: {
    name: string
    companyName?: string | null
    role: 'OWNER' | 'ADMIN' | 'TEAM_MEMBER' | 'SUB_AGENT' | 'EXTERNAL_AGENT' | 'DIRECT_INQUIRY'
    roleLabel: string
  } | null
  listing?: {
    id: number
    uuid: string
    title: string
    intent: AllianceListingIntent
    targetType: AllianceTargetType
    propertyType: string | null
    price: number
    currency: string
    status: AllianceListingStatus
    address: string | null
    city: string | null
    state: string | null
    country: string | null
    primaryMedia?: {
      uuid: string
      fileUrl?: string
      publicUrl?: string
    } | null
    pm?: {
      id: number
      uuid: string
      name: string
      companyName?: string | null
    }
  }
  matchedUser?: {
    id: number
    uuid: string
    firstName: string | null
    lastName: string | null
    email: string
    phone: string | null
  } | null
}

export interface CreateAllianceReferralPayload {
  clientName?: string
  clientEmail?: string
  clientPhone?: string
  clientNotes?: string
  notes?: string
}

export interface UpdateAllianceLeadStagePayload {
  stage?: AllianceLeadStage
  leadStage?: AllianceLeadStage
  notes?: string
}

export interface CloseAllianceReferralPayload {
  reason?: string
}

export interface ListAllianceReferralsParams {
  status?: AllianceReferralStatus | 'ALL'
  stage?: AllianceLeadStage | 'ALL'
  leadStage?: AllianceLeadStage | 'ALL'
  listingUuid?: string
  search?: string
  page?: number
  limit?: number
}

export interface ListAllianceReferralsResponse {
  items: AllianceReferral[]
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// Stage 3: Commission & Rating Types
export type AllianceCommissionStatus = 'PENDING' | 'EARNED' | 'PAYABLE' | 'PAID' | 'REVERSED'
export type AllianceCommissionType = 'PERCENTAGE' | 'FIXED'

export interface AllianceCommission {
  id: number
  uuid: string
  referralId: number
  referringPmId: number
  listingId: number
  sourceTransactionId: number | null
  sourceRentPaymentId: number | null
  transactionReference: string | null
  commissionType: AllianceCommissionType
  sourceAmount: number
  commissionRate: number
  commissionAmount: number
  currency: string
  status: AllianceCommissionStatus
  notes: string | null
  earnedAt: string
  payableAt: string | null
  paidAt: string | null
  reversedAt: string | null
  reversalReason: string | null
  createdAt: string
  updatedAt: string
  referral?: AllianceReferral
  listing?: {
    id: number
    uuid: string
    title: string
    price: number
    currency: string
    city: string | null
    state: string | null
  }
  referringPm?: {
    id: number
    uuid: string
    name: string
    companyName?: string | null
  }
}

export interface AllianceCommissionStats {
  totalEarned: number
  totalPayable: number
  totalPaid: number
  totalPending: number
  count: number
}

export interface ListAllianceCommissionsParams {
  status?: AllianceCommissionStatus
  listingUuid?: string
  search?: string
  page?: number
  limit?: number
}

export interface ListAllianceCommissionsResponse {
  items: AllianceCommission[]
  stats: AllianceCommissionStats
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface ConvertAllianceReferralPayload {
  sourceAmount: number
  sourceTransactionId?: number
  transactionReference?: string
  commissionRate?: number
  commissionType?: AllianceCommissionType
  moveInDate?: string
  tenancyDurationMonths?: number
  notes?: string
  receiptUrl?: string
  receiptFileName?: string
  receiptFileType?: string
  receiptFileSize?: number
}

export interface UploadAllianceReferralReceiptResponse {
  receiptUrl: string
  receiptFileName: string
  receiptFileType: string
  receiptFileSize: number
}

export interface QuickCloseAllianceListingPayload {
  referralUuid?: string
  tenantName?: string
  tenantEmail?: string
  tenantPhone?: string
  amountPaid: number
  moveInDate?: string
  tenancyDurationMonths?: number
  transactionReference?: string
  notes?: string
  receiptUrl?: string
  receiptFileName?: string
  receiptFileType?: string
  receiptFileSize?: number
}

export interface ConvertAllianceReferralResponse {
  referral: AllianceReferral
  commission: AllianceCommission
  isNew: boolean
}

export type AllianceRatingAuthorType = 'PM' | 'CLIENT'
export type AllianceRatingSubjectType = 'CLIENT' | 'PM' | 'LISTING'

export interface AllianceRating {
  id: number
  uuid: string
  referralId: number
  authorType: AllianceRatingAuthorType
  authorPmId: number | null
  authorUserId: number | null
  subjectType: AllianceRatingSubjectType
  subjectPmId: number | null
  subjectUserId: number | null
  subjectListingId: number | null
  score: number
  review: string | null
  createdAt: string
  updatedAt: string
  authorPm?: {
    name: string
    companyName?: string | null
  } | null
  authorUser?: {
    firstName: string
    lastName: string
  } | null
}

export interface AllianceRatingSummary {
  averageScore: number
  totalRatings: number
  distribution: {
    1: number
    2: number
    3: number
    4: number
    5: number
  }
}

export interface SubmitAllianceRatingPayload {
  referralUuid: string
  score: number
  review?: string
}
