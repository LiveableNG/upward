import { request } from '@/lib/api-client'
import type {
  CoResidentAccessPreset,
  CoResidentMemberDto,
  CoResidentPermissions,
  PendingCoResidentInviteDto,
  PublicCoResidentInviteDto,
  UnitMembershipRole,
} from '../types'

export interface UnitCoResidentsResponse {
  role: UnitMembershipRole
  propertyUuid: string
  isPmConnected: boolean
  isGtLinked: boolean
  mainResident: {
    uuid: string
    firstName: string
    lastName: string
    email: string | null
  }
  coResidents: CoResidentMemberDto[]
}

export interface InviteCoResidentPayload extends Partial<CoResidentPermissions> {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  relationship?: string
  accessPreset: CoResidentAccessPreset
}

export interface InviteCoResidentResponse {
  success: boolean
  existingUser: boolean
  inviteUrl: string
  coResident: CoResidentMemberDto
}

export interface UpdateCoResidentPermissionsPayload extends Partial<CoResidentPermissions> {
  accessPreset: CoResidentAccessPreset
}

export function getUnitCoResidents(propertyUuid: string) {
  return request<UnitCoResidentsResponse>(
    `/co-residents/properties/${encodeURIComponent(propertyUuid)}`,
    { method: 'GET' },
  )
}

export function inviteCoResident(
  propertyUuid: string,
  payload: InviteCoResidentPayload,
) {
  return request<InviteCoResidentResponse>(
    `/co-residents/properties/${encodeURIComponent(propertyUuid)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function updateCoResidentPermissions(
  coResidentUuid: string,
  payload: UpdateCoResidentPermissionsPayload,
) {
  return request<{ success: boolean; coResident: CoResidentMemberDto }>(
    `/co-residents/${encodeURIComponent(coResidentUuid)}/permissions`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  )
}

export function revokeCoResident(coResidentUuid: string) {
  return request<{ success: boolean; uuid: string; status: string }>(
    `/co-residents/${encodeURIComponent(coResidentUuid)}`,
    { method: 'DELETE' },
  )
}

export function getPendingCoResidentInvites() {
  return request<{ invites: PendingCoResidentInviteDto[] }>(
    '/co-residents/invites/pending',
    { method: 'GET' },
  )
}

export function approveCoResidentInvite(inviteUuid: string) {
  return request<{ success: boolean; status: string; propertyUuid: string | null }>(
    `/co-residents/invites/${encodeURIComponent(inviteUuid)}/approve`,
    { method: 'POST' },
  )
}

export function declineCoResidentInvite(inviteUuid: string) {
  return request<{ success: boolean; status: string; propertyUuid: string | null }>(
    `/co-residents/invites/${encodeURIComponent(inviteUuid)}/decline`,
    { method: 'POST' },
  )
}

export function leaveUnitAsCoResident(coResidentUuid: string) {
  return request<{ success: boolean; uuid: string; status: string }>(
    `/co-residents/${encodeURIComponent(coResidentUuid)}/leave`,
    { method: 'POST' },
  )
}

export function previewPublicCoResidentInvite(token: string) {
  return request<PublicCoResidentInviteDto>(
    `/public/co-resident-invites/${encodeURIComponent(token)}`,
    { method: 'GET' },
  )
}

export function acceptCoResidentInviteByToken(token: string) {
  return request<{
    success: boolean
    alreadyActive?: boolean
    propertyUuid: string | null
  }>(`/public/co-resident-invites/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
  })
}
