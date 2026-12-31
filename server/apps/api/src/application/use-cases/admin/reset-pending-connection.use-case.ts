import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { CompanyConnectionCacheService } from '../company-connection/company-connection-cache.service'

export interface ResetPendingConnectionResult {
  deletedPropertyUuid: string
  userUuid: string
  previousStatus: string
}

@Injectable()
export class ResetPendingConnectionUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: CompanyConnectionCacheService,
  ) {}

  async execute(propertyUuid: string): Promise<ResetPendingConnectionResult> {
    const property = await this.prisma.upward_user_property.findUnique({
      where: { uuid: propertyUuid },
      select: {
        id: true,
        uuid: true,
        locationId: true,
        verificationStatus: true,
        isVerified: true,
        externalUnitId: true,
        user: { select: { uuid: true } },
        _count: {
          select: {
            paymentProofs: true,
            paymentRequests: true,
            platformRentPayments: true,
            rentCycles: true,
            tenancyPeriods: true,
            rentDepositBalances: true,
            rentDepositTransactions: true,
          },
        },
      },
    })

    if (!property) {
      throw new NotFoundException(`Connection '${propertyUuid}' not found.`)
    }

    if (
      property.verificationStatus === 'APPROVED' ||
      property.isVerified ||
      Boolean(property.externalUnitId)
    ) {
      throw new BadRequestException(
        'Cannot reset an approved, verified, or linked external unit connection.',
      )
    }

    const c = property._count
    const totalLinkedRecords =
      c.paymentProofs +
      c.paymentRequests +
      c.platformRentPayments +
      c.rentCycles +
      c.tenancyPeriods +
      c.rentDepositBalances +
      c.rentDepositTransactions

    if (totalLinkedRecords > 0) {
      throw new BadRequestException(
        'Cannot reset a connection that already has financial or tenancy records.',
      )
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.upward_user_property.delete({
        where: { id: property.id },
      })

      if (property.locationId) {
        const remaining = await tx.upward_user_property.count({
          where: { locationId: property.locationId },
        })
        if (remaining === 0) {
          await tx.upward_location.delete({
            where: { id: property.locationId },
          })
        }
      }
    })

    await this.cache?.invalidateAll()

    return {
      deletedPropertyUuid: property.uuid,
      userUuid: property.user.uuid,
      previousStatus: property.verificationStatus ?? 'PENDING',
    }
  }
}
