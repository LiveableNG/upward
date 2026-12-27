import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import { EncryptionService } from '../../common/encryption.service'
import {
  CoResidentAccessPreset,
  CoResidentRecord,
  CoResidentStatus,
} from '../../../../domains/co-residents/co-resident.entity'
import {
  CoResidentRepository,
  CreateCoResidentInput,
  UpdateCoResidentInput,
} from '../../../../domains/co-residents/co-resident.repository'

const USER_SUMMARY_SELECT = {
  id: true,
  uuid: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
}

const PROPERTY_INCLUDE = {
  location: true,
  company: true,
  manager: true,
  pm: {
    include: {
      manualAccounts: true,
      settlementAccounts: { include: { manualAccount: true } },
    },
  },
  subaccount: true,
  dedicatedAccounts: true,
  manualAccount: true,
  pmUnit: {
    include: {
      property: {
        include: {
          manualAccount: true,
          settlementAccount: { include: { manualAccount: true } },
          pm: {
            include: {
              manualAccounts: true,
              settlementAccounts: { include: { manualAccount: true } },
            },
          },
        },
      },
    },
  },
  user: { select: USER_SUMMARY_SELECT },
}

@Injectable()
export class PrismaCoResidentRepository implements CoResidentRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private normalizeEmail(email?: string | null): string | null {
    const cleaned = email?.trim().toLowerCase()
    return cleaned ? cleaned : null
  }

  private normalizePhone(phone?: string | null): string | null {
    if (!phone) return null
    const cleaned = phone.replace(/[\s\-()]/g, '').trim()
    return cleaned ? cleaned : null
  }

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null
    try {
      return this.encryption.decrypt(value)
    } catch {
      return value
    }
  }

  private toDomain(model: any): CoResidentRecord {
    return {
      id: model.id,
      uuid: model.uuid,
      userPropertyId: model.userPropertyId,
      invitedByUserId: model.invitedByUserId,
      userId: model.userId ?? null,
      inviteeFirstName: this.safeDecrypt(model.inviteeFirstName),
      inviteeLastName: this.safeDecrypt(model.inviteeLastName),
      inviteeEmail: this.safeDecrypt(model.inviteeEmail),
      inviteeEmailHash: model.inviteeEmailHash ?? null,
      inviteePhone: this.safeDecrypt(model.inviteePhone),
      inviteePhoneHash: model.inviteePhoneHash ?? null,
      relationship: model.relationship ?? null,
      inviteToken: model.inviteToken,
      inviteExpiresAt: model.inviteExpiresAt,
      status: model.status as CoResidentStatus,
      accessPreset: (model.accessPreset === 'CUSTOM' ? 'CUSTOM' : 'FULL') as CoResidentAccessPreset,
      canPayRent: Boolean(model.canPayRent),
      canSaveRent: Boolean(model.canSaveRent),
      canAccessComplaintsAndVisitors: Boolean(model.canAccessComplaintsAndVisitors),
      canAccessBillsAndDocuments: Boolean(model.canAccessBillsAndDocuments),
      externalCoTenantId: model.externalCoTenantId ?? null,
      gtSyncStatus: model.gtSyncStatus ?? null,
      approvedAt: model.approvedAt ?? null,
      declinedAt: model.declinedAt ?? null,
      revokedAt: model.revokedAt ?? null,
      leftAt: model.leftAt ?? null,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
      user: model.user
        ? {
            id: model.user.id,
            uuid: model.user.uuid,
            firstName: this.safeDecrypt(model.user.firstName) || '',
            lastName: this.safeDecrypt(model.user.lastName) || '',
            email: this.safeDecrypt(model.user.email) || '',
            phone: this.safeDecrypt(model.user.phone),
          }
        : null,
      invitedBy: model.invitedBy
        ? {
            id: model.invitedBy.id,
            uuid: model.invitedBy.uuid,
            firstName: this.safeDecrypt(model.invitedBy.firstName) || '',
            lastName: this.safeDecrypt(model.invitedBy.lastName) || '',
            email: this.safeDecrypt(model.invitedBy.email) || '',
          }
        : null,
      userProperty: model.userProperty ?? undefined,
    }
  }

  async create(data: CreateCoResidentInput): Promise<CoResidentRecord> {
    const emailNorm = this.normalizeEmail(data.inviteeEmail)
    const phoneNorm = this.normalizePhone(data.inviteePhone)
    const record = await this.prisma.upward_co_resident.create({
      data: {
        userPropertyId: data.userPropertyId,
        invitedByUserId: data.invitedByUserId,
        userId: data.userId ?? null,
        inviteeFirstName: data.inviteeFirstName
          ? this.encryption.encrypt(data.inviteeFirstName.trim())
          : null,
        inviteeLastName: data.inviteeLastName
          ? this.encryption.encrypt(data.inviteeLastName.trim())
          : null,
        inviteeEmail: emailNorm ? this.encryption.encrypt(emailNorm) : null,
        inviteeEmailHash: emailNorm ? this.encryption.hash(emailNorm) : null,
        inviteePhone: phoneNorm ? this.encryption.encrypt(phoneNorm) : null,
        inviteePhoneHash: phoneNorm ? this.encryption.hash(phoneNorm) : null,
        relationship: data.relationship?.trim() || null,
        inviteToken: data.inviteToken,
        inviteExpiresAt: data.inviteExpiresAt,
        status: data.status,
        accessPreset: data.accessPreset,
        canPayRent: data.canPayRent,
        canSaveRent: data.canSaveRent,
        canAccessComplaintsAndVisitors: data.canAccessComplaintsAndVisitors,
        canAccessBillsAndDocuments: data.canAccessBillsAndDocuments,
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
    })
    return this.toDomain(record)
  }

  async findById(id: number): Promise<CoResidentRecord | null> {
    const record = await this.prisma.upward_co_resident.findUnique({
      where: { id },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findByUuid(uuid: string): Promise<CoResidentRecord | null> {
    const record = await this.prisma.upward_co_resident.findUnique({
      where: { uuid },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findByToken(inviteToken: string): Promise<CoResidentRecord | null> {
    const record = await this.prisma.upward_co_resident.findUnique({
      where: { inviteToken },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findActiveByUserAndProperty(
    userId: number,
    userPropertyId: number,
  ): Promise<CoResidentRecord | null> {
    const record = await this.prisma.upward_co_resident.findFirst({
      where: {
        userId,
        userPropertyId,
        status: 'ACTIVE',
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findExistingForPropertyByContactOrUser(
    userPropertyId: number,
    params: { email?: string | null; phone?: string | null; userId?: number | null },
  ): Promise<CoResidentRecord | null> {
    const orClauses: any[] = []
    const emailNorm = this.normalizeEmail(params.email)
    const phoneNorm = this.normalizePhone(params.phone)
    if (params.userId) orClauses.push({ userId: params.userId })
    if (emailNorm) orClauses.push({ inviteeEmailHash: this.encryption.hash(emailNorm) })
    if (phoneNorm) orClauses.push({ inviteePhoneHash: this.encryption.hash(phoneNorm) })
    if (!orClauses.length) return null

    const record = await this.prisma.upward_co_resident.findFirst({
      where: {
        userPropertyId,
        status: { in: ['ACTIVE', 'PENDING_APPROVAL', 'PENDING_SIGNUP'] },
        OR: orClauses,
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findByPropertyId(
    userPropertyId: number,
    statuses?: CoResidentStatus[],
  ): Promise<CoResidentRecord[]> {
    const records = await this.prisma.upward_co_resident.findMany({
      where: {
        userPropertyId,
        ...(statuses && statuses.length > 0 ? { status: { in: statuses } } : {}),
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    })
    return records.map((r) => this.toDomain(r))
  }

  async findActiveMembershipsByUserId(userId: number): Promise<CoResidentRecord[]> {
    const records = await this.prisma.upward_co_resident.findMany({
      where: {
        userId,
        status: 'ACTIVE',
      },
      include: {
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
      orderBy: { approvedAt: 'desc' },
    })
    return records.map((r) => this.toDomain(r))
  }

  async findPendingApprovalsForUser(params: {
    userId: number
    email?: string | null
    phone?: string | null
  }): Promise<CoResidentRecord[]> {
    const now = new Date()
    const orClauses: any[] = [{ userId: params.userId, status: 'PENDING_APPROVAL' }]
    const emailNorm = this.normalizeEmail(params.email)
    const phoneNorm = this.normalizePhone(params.phone)

    if (emailNorm) {
      orClauses.push({
        inviteeEmailHash: this.encryption.hash(emailNorm),
        status: { in: ['PENDING_SIGNUP', 'PENDING_APPROVAL'] },
      })
    }
    if (phoneNorm) {
      orClauses.push({
        inviteePhoneHash: this.encryption.hash(phoneNorm),
        status: { in: ['PENDING_SIGNUP', 'PENDING_APPROVAL'] },
      })
    }

    const records = await this.prisma.upward_co_resident.findMany({
      where: {
        OR: orClauses,
        inviteExpiresAt: { gt: now },
      },
      include: {
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
      orderBy: { createdAt: 'desc' },
    })
    return records.map((r) => this.toDomain(r))
  }

  async countActiveOrPendingByProperty(userPropertyId: number): Promise<number> {
    return this.prisma.upward_co_resident.count({
      where: {
        userPropertyId,
        status: { in: ['ACTIVE', 'PENDING_APPROVAL', 'PENDING_SIGNUP'] },
      },
    })
  }

  async update(id: number, data: UpdateCoResidentInput): Promise<CoResidentRecord> {
    const record = await this.prisma.upward_co_resident.update({
      where: { id },
      data: {
        ...(data.userId !== undefined ? { userId: data.userId } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.accessPreset !== undefined ? { accessPreset: data.accessPreset } : {}),
        ...(data.canPayRent !== undefined ? { canPayRent: data.canPayRent } : {}),
        ...(data.canSaveRent !== undefined ? { canSaveRent: data.canSaveRent } : {}),
        ...(data.canAccessComplaintsAndVisitors !== undefined
          ? { canAccessComplaintsAndVisitors: data.canAccessComplaintsAndVisitors }
          : {}),
        ...(data.canAccessBillsAndDocuments !== undefined
          ? { canAccessBillsAndDocuments: data.canAccessBillsAndDocuments }
          : {}),
        ...(data.approvedAt !== undefined ? { approvedAt: data.approvedAt } : {}),
        ...(data.declinedAt !== undefined ? { declinedAt: data.declinedAt } : {}),
        ...(data.revokedAt !== undefined ? { revokedAt: data.revokedAt } : {}),
        ...(data.leftAt !== undefined ? { leftAt: data.leftAt } : {}),
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        invitedBy: { select: USER_SUMMARY_SELECT },
        userProperty: { include: PROPERTY_INCLUDE },
      },
    })
    return this.toDomain(record)
  }
}
