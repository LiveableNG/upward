import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'

export interface GtPropertyLookupKeys {
  platformId: number
  registrationId?: string | number | null
  propertyUuid?: string | null
  upwardUserId?: string | null
  companyId?: string | number | null
}

/**
 * Resolves a tenant's upward_user_property record for an inbound GT webhook
 * using registration_id first, then property_uuid, then userUuid + companyId.
 */
export async function resolveGtUserProperty(
  prisma: PrismaService,
  keys: GtPropertyLookupKeys,
) {
  const regId =
    keys.registrationId !== undefined && keys.registrationId !== null
      ? String(keys.registrationId).trim()
      : ''

  if (regId) {
    const byReg = await prisma.upward_user_property.findFirst({
      where: {
        platformId: keys.platformId,
        externalRegistrationId: regId,
      },
      orderBy: { updatedAt: 'desc' },
    })
    if (byReg) return byReg
  }

  const propUuid = keys.propertyUuid?.trim()
  if (propUuid) {
    const byUuid = await prisma.upward_user_property.findUnique({
      where: { uuid: propUuid },
    })
    if (byUuid && (!byUuid.platformId || byUuid.platformId === keys.platformId)) {
      return byUuid
    }
  }

  const userUuid = keys.upwardUserId?.trim()
  const extCompId =
    keys.companyId !== undefined && keys.companyId !== null
      ? String(keys.companyId).trim()
      : ''

  if (userUuid) {
    const where: Record<string, any> = {
      isPastTenancy: false,
      user: { uuid: userUuid },
    }
    if (extCompId) {
      where.company = {
        platformId: keys.platformId,
        externalCompanyId: extCompId,
      }
    } else {
      where.platformId = keys.platformId
    }

    const pendingByUser = await prisma.upward_user_property.findFirst({
      where: {
        ...where,
        isVerified: false,
      },
      orderBy: { updatedAt: 'desc' },
    })
    if (pendingByUser) return pendingByUser

    const byUser = await prisma.upward_user_property.findFirst({
      where,
      orderBy: { updatedAt: 'desc' },
    })
    if (byUser) return byUser
  }

  return null
}
