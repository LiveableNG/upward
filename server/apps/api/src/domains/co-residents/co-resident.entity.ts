export type CoResidentStatus =
  | 'PENDING_SIGNUP'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'DECLINED'
  | 'REVOKED'
  | 'LEFT'

export type CoResidentAccessPreset = 'FULL' | 'CUSTOM'

export interface CoResidentPermissions {
  canPayRent: boolean
  canSaveRent: boolean
  canAccessComplaintsAndVisitors: boolean
  canAccessBillsAndDocuments: boolean
}

export type UnitPermissionKey = keyof CoResidentPermissions

export type UnitMembershipRole = 'MAIN_RESIDENT' | 'CO_RESIDENT'

export const MAX_ACTIVE_CO_RESIDENTS_PER_UNIT = 5
export const CO_RESIDENT_INVITE_TTL_DAYS = 14

export const FULL_CO_RESIDENT_PERMISSIONS: CoResidentPermissions = {
  canPayRent: true,
  canSaveRent: true,
  canAccessComplaintsAndVisitors: true,
  canAccessBillsAndDocuments: true,
}

export interface CoResidentRecord {
  id: number
  uuid: string
  userPropertyId: number
  invitedByUserId: number
  userId: number | null
  inviteeFirstName: string | null
  inviteeLastName: string | null
  inviteeEmail: string | null
  inviteeEmailHash: string | null
  inviteePhone: string | null
  inviteePhoneHash: string | null
  relationship: string | null
  inviteToken: string
  inviteExpiresAt: Date
  status: CoResidentStatus
  accessPreset: CoResidentAccessPreset
  canPayRent: boolean
  canSaveRent: boolean
  canAccessComplaintsAndVisitors: boolean
  canAccessBillsAndDocuments: boolean
  externalCoTenantId: string | null
  gtSyncStatus: string | null
  approvedAt: Date | null
  declinedAt: Date | null
  revokedAt: Date | null
  leftAt: Date | null
  createdAt: Date
  updatedAt: Date
  user?: {
    id: number
    uuid: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
  } | null
  invitedBy?: {
    id: number
    uuid: string
    firstName: string
    lastName: string
    email: string
  } | null
  userProperty?: any
}

export function resolveCoResidentPermissions(
  preset: CoResidentAccessPreset,
  overrides?: Partial<CoResidentPermissions>,
): CoResidentPermissions {
  if (preset === 'FULL') {
    return { ...FULL_CO_RESIDENT_PERMISSIONS }
  }
  return {
    canPayRent: overrides?.canPayRent ?? true,
    canSaveRent: overrides?.canSaveRent ?? true,
    canAccessComplaintsAndVisitors: overrides?.canAccessComplaintsAndVisitors ?? true,
    canAccessBillsAndDocuments: overrides?.canAccessBillsAndDocuments ?? true,
  }
}

export function extractPermissions(record: {
  canPayRent: boolean
  canSaveRent: boolean
  canAccessComplaintsAndVisitors: boolean
  canAccessBillsAndDocuments: boolean
}): CoResidentPermissions {
  return {
    canPayRent: Boolean(record.canPayRent),
    canSaveRent: Boolean(record.canSaveRent),
    canAccessComplaintsAndVisitors: Boolean(record.canAccessComplaintsAndVisitors),
    canAccessBillsAndDocuments: Boolean(record.canAccessBillsAndDocuments),
  }
}
