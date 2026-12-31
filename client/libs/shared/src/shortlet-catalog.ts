export type ShortletCancellationPolicy =
  | 'FLEXIBLE'
  | 'MODERATE'
  | 'STRICT'
  | 'NON_REFUNDABLE';

export interface ShortletAmenityDefinition {
  id: string;
  label: string;
  category: 'essentials' | 'comfort' | 'safety' | 'leisure';
}

export const SHORTLET_AMENITIES: readonly ShortletAmenityDefinition[] = [
  { id: 'power_24_7', label: '24/7 Power / Inverter', category: 'essentials' },
  { id: 'wifi', label: 'High-speed Wi-Fi', category: 'essentials' },
  { id: 'ac', label: 'Air conditioning', category: 'essentials' },
  { id: 'kitchen', label: 'Fitted kitchen', category: 'essentials' },
  { id: 'smart_tv', label: 'Smart TV & streaming', category: 'comfort' },
  { id: 'security', label: '24/7 Estate security', category: 'safety' },
  { id: 'parking', label: 'Free parking on premises', category: 'essentials' },
  { id: 'self_checkin', label: 'Self check-in', category: 'essentials' },
  { id: 'workspace', label: 'Dedicated workspace', category: 'comfort' },
  { id: 'washer', label: 'Washer / Laundry', category: 'comfort' },
  { id: 'housekeeping', label: 'Housekeeping', category: 'comfort' },
  { id: 'balcony', label: 'Private balcony', category: 'comfort' },
  { id: 'pool', label: 'Swimming pool', category: 'leisure' },
  { id: 'gym', label: 'Gym access', category: 'leisure' },
  { id: 'entertainment', label: 'PS5 / Games lounge', category: 'leisure' },
  { id: 'pets_allowed', label: 'Pets allowed', category: 'leisure' },
] as const;

export const SHORTLET_AMENITY_MAP: Record<string, ShortletAmenityDefinition> =
  Object.fromEntries(SHORTLET_AMENITIES.map((a) => [a.id, a]));

export interface ShortletCancellationPolicyInfo {
  value: ShortletCancellationPolicy;
  label: string;
  shortLabel: string;
  description: string;
}

export const SHORTLET_CANCELLATION_POLICIES: readonly ShortletCancellationPolicyInfo[] =
  [
    {
      value: 'FLEXIBLE',
      label: 'Flexible',
      shortLabel: 'Free cancellation up to 48h before check-in',
      description:
        'Full refund if cancelled at least 48 hours before check-in.',
    },
    {
      value: 'MODERATE',
      label: 'Moderate',
      shortLabel: 'Free cancellation up to 5 days before check-in',
      description:
        'Full refund if cancelled at least 5 days before check-in.',
    },
    {
      value: 'STRICT',
      label: 'Strict',
      shortLabel: '50% refund up to 7 days before check-in',
      description:
        '50% refund if cancelled at least 7 days before check-in.',
    },
    {
      value: 'NON_REFUNDABLE',
      label: 'Non-refundable',
      shortLabel: 'Non-refundable once confirmed',
      description: 'Payment is non-refundable once the stay is confirmed.',
    },
  ] as const;

export function getShortletCancellationPolicyInfo(
  policy?: string | null,
): ShortletCancellationPolicyInfo {
  const found = SHORTLET_CANCELLATION_POLICIES.find((p) => p.value === policy);
  return found ?? SHORTLET_CANCELLATION_POLICIES[0]!;
}

export const SHORTLET_PHOTO_ROOM_TAGS = [
  'Living room',
  'Bedroom',
  'Kitchen',
  'Dining area',
  'Bathroom',
  'Balcony',
  'Pool & Lounge',
  'Workspace',
  'Exterior',
] as const;
