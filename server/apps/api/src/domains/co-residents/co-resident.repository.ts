import {
  CoResidentAccessPreset,
  CoResidentRecord,
  CoResidentStatus,
} from './co-resident.entity'

export interface CreateCoResidentInput {
  userPropertyId: number
  invitedByUserId: number
  userId?: number | null
  inviteeFirstName?: string | null
  inviteeLastName?: string | null
  inviteeEmail?: string | null
  inviteePhone?: string | null
  relationship?: string | null
  inviteToken: string
  inviteExpiresAt: Date
  status: CoResidentStatus
  accessPreset: CoResidentAccessPreset
  canPayRent: boolean
  canSaveRent: boolean
  canAccessComplaintsAndVisitors: boolean
  canAccessBillsAndDocuments: boolean
}

export interface UpdateCoResidentInput {
  userId?: number | null
  status?: CoResidentStatus
  accessPreset?: CoResidentAccessPreset
  canPayRent?: boolean
  canSaveRent?: boolean
  canAccessComplaintsAndVisitors?: boolean
  canAccessBillsAndDocuments?: boolean
  approvedAt?: Date | null
  declinedAt?: Date | null
  revokedAt?: Date | null
  leftAt?: Date | null
}

export interface CoResidentRepository {
  create(data: CreateCoResidentInput): Promise<CoResidentRecord>
  findById(id: number): Promise<CoResidentRecord | null>
  findByUuid(uuid: string): Promise<CoResidentRecord | null>
  findByToken(inviteToken: string): Promise<CoResidentRecord | null>
  findActiveByUserAndProperty(
    userId: number,
    userPropertyId: number,
  ): Promise<CoResidentRecord | null>
  findExistingForPropertyByContactOrUser(
    userPropertyId: number,
    params: { email?: string | null; phone?: string | null; userId?: number | null },
  ): Promise<CoResidentRecord | null>
  findByPropertyId(
    userPropertyId: number,
    statuses?: CoResidentStatus[],
  ): Promise<CoResidentRecord[]>
  findActiveMembershipsByUserId(userId: number): Promise<CoResidentRecord[]>
  findPendingApprovalsForUser(params: {
    userId: number
    email?: string | null
    phone?: string | null
  }): Promise<CoResidentRecord[]>
  countActiveOrPendingByProperty(userPropertyId: number): Promise<number>
  update(id: number, data: UpdateCoResidentInput): Promise<CoResidentRecord>
}

export const CO_RESIDENT_REPOSITORY = Symbol('CO_RESIDENT_REPOSITORY')
