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

export type UnitMembershipRole = 'MAIN_RESIDENT' | 'CO_RESIDENT'

export interface CoResidentMemberDto {
  uuid: string
  userPropertyUuid: string
  userUuid?: string | null
  firstName: string
  lastName: string
  email?: string | null
  phone?: string | null
  relationship?: string | null
  status: CoResidentStatus
  accessPreset: CoResidentAccessPreset
  permissions: CoResidentPermissions
  inviteUrl?: string | null
  inviteExpiresAt: string
  approvedAt?: string | null
  createdAt: string
}

export interface PendingCoResidentInviteDto {
  uuid: string
  inviteToken: string
  userPropertyUuid: string
  inviterName: string
  propertyLabel: string
  companyName?: string | null
  blockName?: string | null
  unitName?: string | null
  isPmConnected: boolean
  relationship?: string | null
  accessPreset: CoResidentAccessPreset
  permissions: CoResidentPermissions
  inviteExpiresAt: string
  createdAt: string
}

export interface PublicCoResidentInviteDto {
  valid: boolean
  expired: boolean
  status: CoResidentStatus
  inviterFirstName: string
  propertyLabel: string
  companyName?: string | null
  blockName?: string | null
  unitName?: string | null
  isPmConnected: boolean
  relationship?: string | null
  accessPreset: CoResidentAccessPreset
  permissions: CoResidentPermissions
  inviteeEmailMasked?: string | null
  inviteePhoneMasked?: string | null
}

export interface HouseholdSavingsContributorDto {
  first_name: string
  role: UnitMembershipRole
  saved_kobo: number
  target_kobo: number
}

export interface HouseholdSavingsSummaryDto {
  user_property_uuid: string
  unit_rent_target_kobo: number
  combined_saved_kobo: number
  contributors: HouseholdSavingsContributorDto[]
}
