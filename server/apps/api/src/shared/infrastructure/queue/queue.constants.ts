export const BULK_EMAIL_QUEUE = 'bulk-email'
export const ALLIANCE_BULK_LISTINGS_QUEUE = 'alliance-bulk-listings'

export const BULK_EMAIL_JOBS = {
  SEND_RECIPIENT: 'send-campaign-recipient',
} as const

export const ALLIANCE_BULK_LISTINGS_JOBS = {
  CREATE_BATCH: 'create-alliance-listings-batch',
} as const

export interface BulkEmailRecipientJobData {
  campaignId: string
  recipientId: string
}

export interface BulkAllianceListingMediaInput {
  storageKey: string
  publicUrl: string
  mimeType: string
  fileSize: number
}

export interface BulkAllianceListingUnitInput {
  title: string
  description?: string
  targetType?: 'PROPERTY' | 'UNIT'
  intent?: 'RENT' | 'SHORTLET' | 'SALE'
  visibility?: 'ALLIANCE' | 'PRIVATE'
  currency?: string
  price: number
  address?: string
  city?: string
  state?: string
  country?: string
  propertyType?: string
  bedrooms?: number
  bathrooms?: number
  allowFlexibleRent?: boolean
  allowedPaymentPlans?: ('ANNUAL' | 'BIANNUAL' | 'QUARTERLY')[]
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED'
  coBrokerCommissionRate?: number
  subAgentCommissionRate?: number
  sourceType?: 'LINKED_INVENTORY' | 'INDEPENDENT'
  targetPropertyUuid?: string
  targetUnitUuid?: string
  externalPropertyId?: string
  externalUnitId?: string
  externalPropertyLabel?: string
  externalUnitName?: string
  /** When a sub-agent links/creates under their Principal's Upward PM property */
  inventoryOwnerPmId?: number
  settlementAccountId?: number | null
  splitProfileId?: number | null
  includeCommissionInTotal?: boolean
  shareWithParent?: boolean
  packageFees?: Array<{
    label: string
    category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER'
    amount: number
  }>
  documentTemplateId?: number | null
  shortletConfig?: {
    minNights?: number
    maxGuests?: number
    checkInTime?: string
    checkOutTime?: string
    houseRules?: string | null
  } | null
  titleDocumentType?: string | null
  publishImmediately?: boolean
  media?: BulkAllianceListingMediaInput[]
}

export interface BulkAllianceListingsJobData {
  pmId: number
  employeeId?: number
  createdBySubAgentPmId?: number
  units: BulkAllianceListingUnitInput[]
}

export interface BulkAllianceListingsJobError {
  unitIndex: number
  title: string
  message: string
}

export interface BulkAllianceListingsJobProgress {
  total: number
  processed: number
  created: number
  failed: number
  errors: BulkAllianceListingsJobError[]
  createdUuids: string[]
}
