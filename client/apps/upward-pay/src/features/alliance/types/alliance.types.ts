export type AllianceListingIntent = 'RENT' | 'SHORTLET' | 'SALE';
export type AllianceTargetType = 'PROPERTY' | 'UNIT';

export type AllianceShortletCancellationPolicy =
  | 'FLEXIBLE'
  | 'MODERATE'
  | 'STRICT'
  | 'NON_REFUNDABLE';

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
  photoLabels?: Record<string, string>;
}

export interface PublicPmQualification {
  code: string;
  title: string;
  category: string;
  badgeIcon?: string | null;
}

export interface PublicPmProfile {
  uuid: string;
  displayName: string;
  companyName?: string | null;
  pmTitle?: string | null;
  bio?: string | null;
  qualifications: PublicPmQualification[];
}

export interface PublicRatingSummary {
  averageScore: number;
  totalRatings: number;
}

export interface PublicAllianceListingMedia {
  uuid: string;
  publicUrl: string;
  mimeType: string;
  sortOrder: number;
  label?: string | null;
}

export interface PublicAllianceListingCard {
  uuid: string;
  title: string;
  description?: string | null;
  intent: AllianceListingIntent;
  targetType: AllianceTargetType;
  price?: number | null;
  currency: string;
  propertyType?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  allowFlexibleRent?: boolean;
  allowedPaymentPlans?: string[];
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  primaryMedia?: PublicAllianceListingMedia | null;
  mediaCount: number;
  pm: PublicPmProfile;
  ratingSummary?: PublicRatingSummary;
  publishedAt?: string | null;
  shortletConfig?: AllianceShortletConfig | null;
  titleDocumentType?: string | null;
}

export interface PublicAllianceListingDetail extends PublicAllianceListingCard {
  media: PublicAllianceListingMedia[];
  unitName?: string | null;
  propertyName?: string | null;
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED' | null;
  coBrokerCommissionRate?: number | null;
  subAgentCommissionRate?: number | null;
  includeCommissionInTotal?: boolean;
  packageFees?: Array<{
    label: string;
    category: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';
    amount: number;
  }>;
  totalPackageAmount?: number;
  contractPreview?: {
    title: string;
    previewUrl?: string | null;
    excerpt?: string | null;
  } | null;
  referringPm?: PublicPmProfile | null;
  bookedDateRanges?: Array<{ checkInDate: string; checkOutDate: string }>;
}

export interface PublicAllianceReferralContext {
  referralUuid: string;
  shareToken: string;
  status: string;
  clientName: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  listing: PublicAllianceListingDetail;
  referringPm: PublicPmProfile;
}

export interface PublicAllianceMarketplaceQuery {
  page?: number;
  limit?: number;
  intent?: AllianceListingIntent;
  targetType?: AllianceTargetType;
  propertyType?: string;
  city?: string;
  state?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  bathrooms?: number;
  search?: string;
  sortBy?: 'newest' | 'price_asc' | 'price_desc';
}

export interface SubmitAllianceInquiryData {
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  message?: string;
  referralToken?: string;
  checkInDate?: string;
  checkOutDate?: string;
  guestsCount?: number;
}

export interface SubmitClientRatingData {
  referralUuid: string;
  score: number;
  review?: string;
}

export interface UserAllianceJourneyStageItem {
  key: string;
  label: string;
  description: string;
  isCompleted: boolean;
  isCurrent: boolean;
}

export interface UserAllianceJourney {
  referralUuid: string;
  shareToken: string;
  status: string;
  stage: string;
  stageIndex: number;
  stageLabel: string;
  stageDescription: string;
  stages: UserAllianceJourneyStageItem[];
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  convertedAt?: string | null;
  listing: {
    uuid: string;
    title: string;
    description?: string | null;
    price: number;
    currency: string;
    intent: string;
    shortletConfig?: AllianceShortletConfig | null;
    titleDocumentType?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    propertyType?: string | null;
    bedrooms?: number | null;
    bathrooms?: number | null;
    media: Array<{
      uuid: string;
      publicUrl: string;
      sortOrder: number;
    }>;
  };
  referringPm: {
    uuid?: string;
    displayName: string;
    companyName?: string | null;
  };
  listingPm?: {
    uuid?: string;
    displayName: string;
    companyName?: string | null;
  };
  hasRated: boolean;
  latestOffer?: {
    uuid: string;
    status: 'PENDING_APPROVAL' | 'SENT' | 'SIGNED' | 'PAID' | 'DECLINED' | 'EXPIRED';
    totalPackageAmount: number;
    baseRent: number;
    currency: string;
    hasContract: boolean;
    signedAt?: string | null;
    paidAt?: string | null;
    checkInDate?: string | null;
    checkOutDate?: string | null;
    nightsCount?: number | null;
    guestsCount?: number | null;
    isDepositOnly?: boolean;
  } | null;
}

