export const ALLIANCE_REAL_ESTATE_PLACEHOLDERS = [
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
];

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

export function getDeterministicPlaceholderImage(seedStr?: string | number | null): string {
  const fallback = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0] ?? '';
  if (!seedStr) return fallback;
  const str = String(seedStr);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % ALLIANCE_REAL_ESTATE_PLACEHOLDERS.length;
  return ALLIANCE_REAL_ESTATE_PLACEHOLDERS[index] ?? fallback;
}

function isUsableRemoteImageUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    (trimmed.startsWith('http://') || trimmed.startsWith('https://')) &&
    !trimmed.includes('mock/listings')
  );
}

export function getAllianceListingImage(listing?: {
  uuid?: string;
  id?: number;
  primaryMedia?: { publicUrl?: string; fileUrl?: string } | null;
  media?: Array<{ publicUrl?: string; fileUrl?: string }>;
} | null): string {
  const fallback = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0] ?? '';
  if (!listing) return fallback;
  const firstMedia = listing.media?.[0];
  const directUrl =
    listing.primaryMedia?.publicUrl ||
    listing.primaryMedia?.fileUrl ||
    (firstMedia ? firstMedia.publicUrl || firstMedia.fileUrl : null);

  if (isUsableRemoteImageUrl(directUrl)) {
    return directUrl;
  }
  return getDeterministicPlaceholderImage(listing.uuid || listing.id);
}

export function getAllianceListingMediaList(listing?: {
  uuid?: string;
  id?: number;
  media?: Array<{
    uuid?: string;
    publicUrl: string;
    mimeType?: string;
    sortOrder?: number;
    label?: string | null;
  }>;
  primaryMedia?: {
    uuid?: string;
    publicUrl: string;
    mimeType?: string;
    sortOrder?: number;
    label?: string | null;
  } | null;
} | null): Array<{
  uuid: string;
  publicUrl: string;
  mimeType: string;
  sortOrder: number;
  label?: string | null;
}> {
  const validMedia = (listing?.media || []).filter((m) => isUsableRemoteImageUrl(m.publicUrl));
  if (validMedia.length > 0) {
    return validMedia.map((m, idx) => ({
      uuid: m.uuid || `media-${idx}`,
      publicUrl: m.publicUrl,
      mimeType: m.mimeType || 'image/jpeg',
      sortOrder: m.sortOrder ?? idx,
      label: m.label ?? null,
    }));
  }

  const seed = listing?.uuid || String(listing?.id || 'upward');
  const primary = getDeterministicPlaceholderImage(seed);
  const secondary = getDeterministicPlaceholderImage(`${seed}-2`);
  const tertiary = getDeterministicPlaceholderImage(`${seed}-3`);

  return [
    { uuid: `${seed}-ph-1`, publicUrl: primary, mimeType: 'image/jpeg', sortOrder: 0, label: null },
    { uuid: `${seed}-ph-2`, publicUrl: secondary, mimeType: 'image/jpeg', sortOrder: 1, label: null },
    { uuid: `${seed}-ph-3`, publicUrl: tertiary, mimeType: 'image/jpeg', sortOrder: 2, label: null },
  ];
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

const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export async function fetchPublicListings(
  params: Record<string, string | number | boolean | undefined | null> = {},
): Promise<{
  items: PublicAllianceListingCard[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  try {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    const url = `${getApiUrl()}/public/alliance/listings${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
    const payload = await res.json();
    return {
      items: payload.data || [],
      meta: payload.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
    };
  } catch (err) {
    console.error('Failed to fetch public alliance listings', err);
    return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
  }
}

export async function fetchPublicListingDetail(
  uuid: string,
  refToken?: string,
): Promise<PublicAllianceListingDetail | null> {
  try {
    const qs = refToken ? `?ref=${encodeURIComponent(refToken)}` : '';
    const url = `${getApiUrl()}/public/alliance/listings/${uuid}${qs}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const payload = await res.json();
    return payload.data || null;
  } catch (err) {
    console.error(`Failed to fetch public listing detail for ${uuid}`, err);
    return null;
  }
}

export async function fetchReferralContext(
  shareToken: string,
): Promise<PublicAllianceReferralContext | null> {
  try {
    const url = `${getApiUrl()}/public/alliance/referrals/${shareToken}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const payload = await res.json();
    return payload.data || null;
  } catch (err) {
    console.error(`Failed to resolve referral token ${shareToken}`, err);
    return null;
  }
}

export async function submitInquiry(
  listingUuid: string,
  data: {
    clientName: string;
    clientEmail?: string;
    clientPhone?: string;
    message?: string;
    referralToken?: string;
    checkInDate?: string;
    checkOutDate?: string;
    guestsCount?: number;
  },
): Promise<{
  success: boolean;
  message: string;
  instantBook?: boolean;
  emailLinkSent?: boolean;
}> {
  const url = `${getApiUrl()}/public/alliance/listings/${listingUuid}/inquiries`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to submit inquiry');
  }
  const payload = await res.json();
  return payload.data || payload;
}
