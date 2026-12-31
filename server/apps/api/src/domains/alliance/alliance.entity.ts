export type AllianceIdentitySource = 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
export type AllianceVerificationStatus = 'UNVERIFIED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
export type AllianceVerificationMethod = 'NIESV' | 'COMPANY_DIRECTORY' | 'PRINCIPAL_SUPERVISION' | 'ADMIN_OVERRIDE';
export type AllianceCompanyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AllianceSubAgentStatus = 'PENDING' | 'APPROVED' | 'REVOKED';
export type AllianceShareAudience = 'PM' | 'TENANT';
export type AllianceShareEventType = 'LINK_OPENED' | 'LISTING_VIEWED' | 'SAVED' | 'REFERRED' | 'INQUIRY_SUBMITTED';

export interface AlliancePmProfileEntity {
  id: number;
  uuid: string;
  pmId: number;
  source?: AllianceIdentitySource;
  externalPmId?: string | null;
  externalCompanyId?: string | null;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  avatarUrl?: string | null;
  verificationStatus?: AllianceVerificationStatus;
  verificationMethod?: AllianceVerificationMethod | null;
  verifiedAt?: Date | null;
  niesvNumber?: string | null;
  verificationDocUrl?: string | null;
  companyId?: number | null;
  companyMembershipStatus?: AllianceCompanyStatus | null;
  parentProfileId?: number | null;
  subAgentStatus?: AllianceSubAgentStatus | null;
  principalSlug?: string | null;
  isEnabled: boolean;
  enabledAt: Date | null;
  disabledAt: Date | null;
  pmTitle: string | null;
  bio: string | null;
  selectedWorkspaceMode?: 'LITE' | 'FULL' | null;
  workspaceModeSelectedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AllianceQualificationEntity {
  id: number;
  uuid: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AlliancePmQualificationEntity {
  id: number;
  uuid: string;
  pmId: number;
  qualificationId: number;
  assignedByAdminId: string | null;
  assignedAt: Date;
  qualification?: AllianceQualificationEntity;
}

export type AllianceSourceType = 'LINKED_INVENTORY' | 'INDEPENDENT';
export type AllianceTargetType = 'PROPERTY' | 'UNIT';
export type AllianceListingIntent = 'RENT' | 'SHORTLET' | 'SALE';
export type AllianceListingStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
export type AllianceListingVisibility = 'ALLIANCE' | 'PRIVATE';

export type AllianceShortletCancellationPolicy =
  | 'FLEXIBLE'
  | 'MODERATE'
  | 'STRICT'
  | 'NON_REFUNDABLE';

export interface AllianceShortletBlockedRange {
  id: string;
  startDate: string;
  endDate: string;
  note?: string | null;
}

export interface AllianceShortletConfig {
  minNights?: number;
  maxGuests?: number;
  checkInTime?: string;
  checkOutTime?: string;
  houseRules?: string | null;
  requireHostApproval?: boolean;
  amenities?: string[];
  cancellationPolicy?: AllianceShortletCancellationPolicy;
  cautionRefundNote?: string | null;
  blockedDates?: AllianceShortletBlockedRange[];
  photoLabels?: Record<string, string>;
}

export interface AllianceListingPackageFee {
  label: string;
  category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';
  amount: number;
}

export interface AllianceListingEntity {
  id: number;
  uuid: string;
  pmId: number;
  sourceType: AllianceSourceType;
  targetType: AllianceTargetType;
  intent: AllianceListingIntent;
  status: AllianceListingStatus;
  visibility: AllianceListingVisibility;
  targetPropertyId: number | null;
  targetUnitId: number | null;
  externalPropertyId?: string | null;
  externalUnitId?: string | null;
  externalPropertyLabel?: string | null;
  externalUnitName?: string | null;
  isSourceDeleted: boolean;
  sourceDeletedAt: Date | null;
  title: string;
  description: string | null;
  currency: string;
  price: number;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  propertyType: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  allowFlexibleRent?: boolean;
  allowedPaymentPlans?: string[];
  coBrokerCommissionType?: AllianceCommissionType | null;
  coBrokerCommissionRate?: number | null;
  subAgentCommissionRate?: number | null;
  includeCommissionInTotal?: boolean;
  shareWithParent?: boolean;
  packageFees?: AllianceListingPackageFee[] | null;
  documentTemplateId?: number | null;
  shortletConfig?: AllianceShortletConfig | null;
  titleDocumentType?: string | null;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  unpublishedAt: Date | null;
  archivedAt: Date | null;
  targetProperty?: {
    id: number;
    uuid: string;
    name: string;
    address: string | null;
  } | null;
  targetUnit?: {
    id: number;
    uuid: string;
    unitName: string;
    rentAmount: number;
    propertyId: number;
    status?: string;
    property?: {
      id: number;
      uuid: string;
      name: string;
    };
  } | null;
  media?: AllianceListingMediaEntity[];
  pm?: {
    id: number;
    uuid: string;
    name: string;
    companyName?: string | null;
    allianceProfile?: {
      pmTitle: string | null;
      bio: string | null;
      isEnabled: boolean;
    } | null;
    qualifications?: Array<{
      qualification: {
        id: number;
        uuid: string;
        name: string;
        slug: string;
        isActive: boolean;
      };
    }>;
  };
  trackerCount?: number;
  isTrackedByCurrentPm?: boolean;
}

export interface AllianceDiscoveredListingSummary {
  uuid: string;
  title: string;
  intent: AllianceListingIntent;
  targetType: AllianceTargetType;
  sourceType: AllianceSourceType;
  price: number;
  currency: string;
  location: {
    address: string | null;
    city: string | null;
    state: string | null;
    country: string;
  };
  specs: {
    propertyType: string | null;
    bedrooms: number | null;
    bathrooms: number | null;
  };
  coverImage: string | null;
  mediaCount: number;
  publishedAt: Date | null;
  shortletConfig?: AllianceShortletConfig | null;
  titleDocumentType?: string | null;
  isTrackedByCurrentPm?: boolean;
  ownerPm: {
    name: string;
    pmTitle: string | null;
    qualifications: Array<{
      uuid: string;
      name: string;
      slug: string;
    }>;
  };
}

export interface AllianceDiscoveredListingDetail extends AllianceDiscoveredListingSummary {
  description: string | null;
  media: AllianceListingMediaEntity[];
  ownerPm: {
    name: string;
    pmTitle: string | null;
    bio: string | null;
    qualifications: Array<{
      uuid: string;
      name: string;
      slug: string;
    }>;
  };
  canonicalContext: {
    isLinked: boolean;
    propertyName?: string;
    unitName?: string;
    currentOccupancyStatus?: string;
  } | null;
}

export interface AllianceListingMediaEntity {
  id: number;
  uuid: string;
  listingId: number;
  storageKey: string;
  publicUrl: string;
  mimeType: string;
  fileSize: number;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AllianceListingTrackerEntity {
  id: number;
  uuid: string;
  listingId: number;
  trackerPmId: number;
  createdAt: Date;
  updatedAt: Date;
}

export type AllianceReferralStatus = 'ACTIVE' | 'CONVERTED' | 'LOST' | 'CLOSED';
export type AllianceLeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'VIEWING'
  | 'APPLICATION'
  | 'CONVERTED'
  | 'LOST';

export interface AllianceReferralEntity {
  id: number;
  uuid: string;
  listingId: number;
  referringPmId: number;
  matchedUserId: number | null;
  clientIdentityKey: string;
  clientName: string;
  clientEmail: string | null;
  clientPhone: string | null;
  clientNormalizedEmail: string | null;
  clientNormalizedPhone: string | null;
  shareToken: string;
  shareUrl?: string;
  status: AllianceReferralStatus;
  stage: AllianceLeadStage;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  convertedAt: Date | null;
  closedAt: Date | null;
  listing?: AllianceListingEntity;
  referringPm?: {
    id: number;
    uuid: string;
    name: string;
    companyName?: string | null;
  };
  matchedUser?: {
    id: number;
    uuid: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
  } | null;
}

export type AllianceCommissionStatus = 'PENDING' | 'EARNED' | 'PAYABLE' | 'PAID' | 'REVERSED';
export type AllianceCommissionType = 'PERCENTAGE' | 'FIXED';

export interface AllianceCommissionEntity {
  id: number;
  uuid: string;
  referralId: number;
  referringPmId: number;
  listingId: number;
  sourceTransactionId: number | null;
  sourceRentPaymentId: number | null;
  transactionReference: string | null;
  commissionType: AllianceCommissionType;
  sourceAmount: number;
  commissionRate: number;
  commissionAmount: number;
  currency: string;
  status: AllianceCommissionStatus;
  notes: string | null;
  earnedAt: Date;
  payableAt: Date | null;
  paidAt: Date | null;
  reversedAt: Date | null;
  reversalReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  referral?: AllianceReferralEntity;
  listing?: AllianceListingEntity;
  referringPm?: {
    id: number;
    uuid: string;
    name: string;
    companyName?: string | null;
  };
}

export type AllianceRatingAuthorType = 'PM' | 'CLIENT';
export type AllianceRatingSubjectType = 'CLIENT' | 'PM' | 'LISTING';

export interface AllianceRatingEntity {
  id: number;
  uuid: string;
  referralId: number;
  authorType: AllianceRatingAuthorType;
  authorPmId: number | null;
  authorUserId: number | null;
  subjectType: AllianceRatingSubjectType;
  subjectPmId: number | null;
  subjectUserId: number | null;
  subjectListingId: number | null;
  score: number;
  review: string | null;
  createdAt: Date;
  updatedAt: Date;
  referral?: AllianceReferralEntity;
  authorPm?: {
    id: number;
    uuid: string;
    name: string;
    companyName?: string | null;
  } | null;
  authorUser?: {
    id: number;
    uuid: string;
    firstName: string;
    lastName: string;
  } | null;
  subjectPm?: {
    id: number;
    uuid: string;
    name: string;
    companyName?: string | null;
  } | null;
  subjectUser?: {
    id: number;
    uuid: string;
    firstName: string;
    lastName: string;
  } | null;
  subjectListing?: {
    id: number;
    uuid: string;
    title: string;
  } | null;
}

export interface AllianceRatingSummaryEntity {
  averageScore: number;
  totalRatings: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}


