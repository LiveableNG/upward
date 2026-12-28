import {
  CoResidentMemberDto,
  PendingCoResidentInviteDto,
} from '@upward/shared-types'
import {
  CoResidentRecord,
  extractPermissions,
} from '../../../domains/co-residents/co-resident.entity'

export function buildCoResidentInviteUrl(inviteToken: string): string {
  const rawBase =
    process.env['PAY_APP_URL'] ||
    process.env['UPWARD_PAY_URL'] ||
    process.env['PAY_FRONTEND_URL'] ||
    process.env['FRONTEND_URL'] ||
    process.env['NEXT_PUBLIC_APP_URL'] ||
    'https://upward.goodtenants.io'
  const baseUrl =
    rawBase
      .split(',')
      .map((s) => s.trim())
      .find(Boolean)
      ?.replace(/\/$/, '') || 'https://upward.goodtenants.io'
  return `${baseUrl}/co-resident-invite?token=${encodeURIComponent(inviteToken)}`
}

export function formatPropertyLabel(
  property: any,
  safeDecrypt: (val?: string | null) => string,
): { propertyLabel: string; companyName: string | null; blockName: string | null; unitName: string | null } {
  const companyName = property?.company?.name
    ? safeDecrypt(property.company.name) || null
    : property?.pm?.businessName
      ? safeDecrypt(property.pm.businessName) || null
      : null

  const blockName = property?.blockName || property?.location?.subarea || null
  const unitName = property?.pmUnit?.unitName || property?.unitName || null

  const locationParts = [
    property?.location?.address,
    property?.location?.area,
    property?.location?.state,
  ].filter(Boolean)

  const propertyLabel =
    locationParts.join(', ') ||
    [blockName, unitName, companyName].filter(Boolean).join(', ') ||
    'Shared home'

  return { propertyLabel, companyName, blockName, unitName }
}

export function maskEmail(email?: string | null): string | null {
  if (!email || !email.includes('@')) return null
  const [local, domain] = email.split('@')
  if (!local || !domain) return null
  const prefix = local.slice(0, 2)
  return `${prefix}***@${domain}`
}

export function maskPhone(phone?: string | null): string | null {
  if (!phone) return null
  const digits = phone.trim()
  if (digits.length <= 4) return '****'
  return `${'*'.repeat(Math.max(2, digits.length - 4))}${digits.slice(-4)}`
}

export function toCoResidentMemberDto(
  record: CoResidentRecord,
  propertyUuid: string,
  includeInviteUrl: boolean,
): CoResidentMemberDto {
  const firstName =
    record.user?.firstName || record.inviteeFirstName || 'Co-resident'
  const lastName = record.user?.lastName || record.inviteeLastName || ''
  const email = record.user?.email || record.inviteeEmail || null
  const phone = record.user?.phone || record.inviteePhone || null

  return {
    uuid: record.uuid,
    userPropertyUuid: propertyUuid,
    userUuid: record.user?.uuid ?? null,
    firstName,
    lastName,
    email,
    phone,
    relationship: record.relationship ?? null,
    status: record.status,
    accessPreset: record.accessPreset,
    permissions: extractPermissions(record),
    inviteUrl:
      includeInviteUrl &&
      (record.status === 'PENDING_SIGNUP' || record.status === 'PENDING_APPROVAL')
        ? buildCoResidentInviteUrl(record.inviteToken)
        : null,
    inviteExpiresAt: record.inviteExpiresAt.toISOString(),
    approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  }
}

export function toPendingInviteDto(
  record: CoResidentRecord,
  safeDecrypt: (val?: string | null) => string,
  isPmConnected: boolean,
): PendingCoResidentInviteDto {
  const inviterName = record.invitedBy
    ? `${record.invitedBy.firstName} ${record.invitedBy.lastName}`.trim() ||
      'Main Resident'
    : 'Main Resident'
  const { propertyLabel, companyName, blockName, unitName } =
    formatPropertyLabel(record.userProperty, safeDecrypt)

  return {
    uuid: record.uuid,
    inviteToken: record.inviteToken,
    userPropertyUuid: record.userProperty?.uuid || '',
    inviterName,
    propertyLabel,
    companyName,
    blockName,
    unitName,
    isPmConnected,
    relationship: record.relationship ?? null,
    accessPreset: record.accessPreset,
    permissions: extractPermissions(record),
    inviteExpiresAt: record.inviteExpiresAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
  }
}
