import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../shared/infrastructure/common/encryption.service'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../domains/co-residents/co-resident.repository'
import {
  CoResidentPermissions,
  CoResidentRecord,
  extractPermissions,
  FULL_CO_RESIDENT_PERMISSIONS,
  UnitMembershipRole,
  UnitPermissionKey,
} from '../../domains/co-residents/co-resident.entity'

export interface ResolvedUnitAccess {
  role: UnitMembershipRole
  property: any
  permissions: CoResidentPermissions
  membership: CoResidentRecord | null
  isPmConnected: boolean
  isGtLinked: boolean
}

export interface ResolvedLandlordPayout {
  landlordName: string
  bankCode: string | null
  bankName: string | null
  accountNumber: string | null
  subaccountId: number | null
  manualAccountId: number | null
}

const ACCESS_PROPERTY_INCLUDE = {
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
  user: {
    select: {
      id: true,
      uuid: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
    },
  },
}

const PERMISSION_DENIED_MESSAGES: Record<UnitPermissionKey, string> = {
  canPayRent: 'Your main resident has not enabled rent payment access for your account.',
  canSaveRent: 'Your main resident has not enabled rent savings access for your account.',
  canAccessComplaintsAndVisitors:
    'Your main resident has not enabled complaints and visitor access for your account.',
  canAccessBillsAndDocuments:
    'Your main resident has not enabled estate bills and documents access for your account.',
}

@Injectable()
export class UnitAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
  ) {}

  private safeDecrypt(value?: string | null): string {
    if (!value) return ''
    try {
      return this.encryption.decrypt(value)
    } catch {
      return value
    }
  }

  isPropertyPmConnected(property: any): boolean {
    if (!property) return false
    return Boolean(
      property.isVerified &&
        (property.pmId || property.companyId || property.platformId),
    )
  }

  isPropertyGtLinked(property: any): boolean {
    if (!property) return false
    return Boolean(property.isVerified && property.externalUnitId)
  }

  async resolveUnitAccess(
    userId: number,
    propertyUuid: string,
  ): Promise<ResolvedUnitAccess> {
    if (!propertyUuid) {
      throw new NotFoundException('Property not found')
    }

    const property = await this.prisma.upward_user_property.findUnique({
      where: { uuid: propertyUuid },
      include: ACCESS_PROPERTY_INCLUDE,
    })

    if (!property) {
      throw new NotFoundException('Property not found')
    }

    const isPmConnected = this.isPropertyPmConnected(property)
    const isGtLinked = this.isPropertyGtLinked(property)

    if (property.userId === userId) {
      return {
        role: 'MAIN_RESIDENT',
        property,
        permissions: { ...FULL_CO_RESIDENT_PERMISSIONS },
        membership: null,
        isPmConnected,
        isGtLinked,
      }
    }

    const membership = await this.coResidentRepo.findActiveByUserAndProperty(
      userId,
      property.id,
    )

    if (!membership) {
      throw new NotFoundException('Property not found')
    }

    return {
      role: 'CO_RESIDENT',
      property,
      permissions: extractPermissions(membership),
      membership,
      isPmConnected,
      isGtLinked,
    }
  }

  async resolveUnitAccessById(
    userId: number,
    userPropertyId: number,
  ): Promise<ResolvedUnitAccess | null> {
    const property = await this.prisma.upward_user_property.findUnique({
      where: { id: userPropertyId },
      include: ACCESS_PROPERTY_INCLUDE,
    })
    if (!property) return null

    const isPmConnected = this.isPropertyPmConnected(property)
    const isGtLinked = this.isPropertyGtLinked(property)

    if (property.userId === userId) {
      return {
        role: 'MAIN_RESIDENT',
        property,
        permissions: { ...FULL_CO_RESIDENT_PERMISSIONS },
        membership: null,
        isPmConnected,
        isGtLinked,
      }
    }

    const membership = await this.coResidentRepo.findActiveByUserAndProperty(
      userId,
      property.id,
    )
    if (!membership) return null

    return {
      role: 'CO_RESIDENT',
      property,
      permissions: extractPermissions(membership),
      membership,
      isPmConnected,
      isGtLinked,
    }
  }

  assertPermission(access: ResolvedUnitAccess, key: UnitPermissionKey): void {
    if (access.role === 'CO_RESIDENT' && !access.permissions[key]) {
      throw new ForbiddenException(PERMISSION_DENIED_MESSAGES[key])
    }
  }

  assertPmConnected(access: ResolvedUnitAccess | null): void {
    if (!access || !access.isPmConnected) {
      throw new ForbiddenException(
        'Connect your unit to a property manager to unlock this feature.',
      )
    }
  }

  /**
   * Resolves the user's primary active unit (Decision #3 Option A):
   * 1. Verified PM-connected unit (owned or active co-resident).
   * 2. Most recently approved active co-resident unit.
   * 3. Most recently created owned active property.
   */
  async resolveUserPrimaryActiveUnit(
    userId: number,
  ): Promise<ResolvedUnitAccess | null> {
    const [ownedProps, memberships] = await Promise.all([
      this.prisma.upward_user_property.findMany({
        where: { userId, isPastTenancy: false },
        include: ACCESS_PROPERTY_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.coResidentRepo.findActiveMembershipsByUserId(userId),
    ])

    const activeCoRes = memberships.filter(
      (m) => m.userProperty && !m.userProperty.isPastTenancy,
    )

    const verifiedOwned = ownedProps.find((p) => this.isPropertyPmConnected(p))
    if (verifiedOwned) {
      return {
        role: 'MAIN_RESIDENT',
        property: verifiedOwned,
        permissions: { ...FULL_CO_RESIDENT_PERMISSIONS },
        membership: null,
        isPmConnected: true,
        isGtLinked: this.isPropertyGtLinked(verifiedOwned),
      }
    }

    const verifiedCoRes = activeCoRes.find((m) =>
      this.isPropertyPmConnected(m.userProperty),
    )
    if (verifiedCoRes) {
      return {
        role: 'CO_RESIDENT',
        property: verifiedCoRes.userProperty,
        permissions: extractPermissions(verifiedCoRes),
        membership: verifiedCoRes,
        isPmConnected: true,
        isGtLinked: this.isPropertyGtLinked(verifiedCoRes.userProperty),
      }
    }

    const latest = activeCoRes[0]
    if (latest) {
      return {
        role: 'CO_RESIDENT',
        property: latest.userProperty,
        permissions: extractPermissions(latest),
        membership: latest,
        isPmConnected: false,
        isGtLinked: this.isPropertyGtLinked(latest.userProperty),
      }
    }

    const latestOwned = ownedProps[0]
    if (latestOwned) {
      return {
        role: 'MAIN_RESIDENT',
        property: latestOwned,
        permissions: { ...FULL_CO_RESIDENT_PERMISSIONS },
        membership: null,
        isPmConnected: false,
        isGtLinked: this.isPropertyGtLinked(latestOwned),
      }
    }

    return null
  }

  resolveUnitLandlordPayout(property: any): ResolvedLandlordPayout {
    const pmPropManual =
      property?.pmUnit?.property?.settlementAccount?.manualAccount ||
      property?.pmUnit?.property?.manualAccount

    const pmSettlementAccounts =
      property?.pmUnit?.property?.pm?.settlementAccounts ||
      property?.pm?.settlementAccounts ||
      []
    const primaryPmSettlement =
      pmSettlementAccounts.find((a: any) => a.isPrimary) ||
      pmSettlementAccounts[0]

    const pmManualAccounts =
      property?.pmUnit?.property?.pm?.manualAccounts ||
      property?.pm?.manualAccounts ||
      []
    const primaryPmManual =
      pmManualAccounts.find((a: any) => a.isPrimary) || pmManualAccounts[0]

    const chosenAccount =
      pmPropManual ||
      primaryPmSettlement?.manualAccount ||
      primaryPmManual ||
      property?.manualAccount ||
      property?.subaccount ||
      null

    const companyName = property?.company?.name
      ? this.safeDecrypt(property.company.name)
      : ''
    const managerName = property?.manager
      ? [
          this.safeDecrypt(property.manager.firstName),
          this.safeDecrypt(property.manager.lastName),
        ]
          .filter(Boolean)
          .join(' ')
      : ''
    const pmBusinessName = property?.pm?.businessName
      ? this.safeDecrypt(property.pm.businessName)
      : ''

    const landlordName =
      chosenAccount?.accountName ||
      chosenAccount?.businessName ||
      companyName ||
      pmBusinessName ||
      managerName ||
      'Landlord'

    return {
      landlordName,
      bankCode: chosenAccount?.bankCode || null,
      bankName: chosenAccount?.bankName || null,
      accountNumber: chosenAccount?.accountNumber || null,
      subaccountId: property?.subaccountId ?? null,
      manualAccountId:
        property?.manualAccountId ??
        property?.pmUnit?.property?.manualAccountId ??
        chosenAccount?.id ??
        null,
    }
  }
}
