import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { VerifyAndAssignExternalPropertyUseCase } from '../external/verify-and-assign-property.use-case'
import { VerifyAndAssignPropertyDto } from '../external/external-api.dto'
import { resolveGtUserProperty } from './gt-property-resolver.helper'
import { GtUnitApprovedData } from './gt-webhook.dto'

@Injectable()
export class HandleGtUnitApprovedUseCase {
  private readonly logger = new Logger(HandleGtUnitApprovedUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly verifyAndAssignUseCase: VerifyAndAssignExternalPropertyUseCase,
  ) {}

  async execute(platformId: number, data: GtUnitApprovedData) {
    const property = await resolveGtUserProperty(this.prisma, {
      platformId,
      registrationId: data?.registration_id,
      propertyUuid: data?.property_uuid,
      upwardUserId: data?.upward_user_id,
      companyId: data?.company_id ?? data?.goodtenant_company_id,
    })

    if (!property) {
      throw new NotFoundException(
        `No tenant property found for unit.approved (registration_id=${data?.registration_id ?? 'none'}, property_uuid=${data?.property_uuid ?? 'none'})`,
      )
    }

    const resolvedExternalUnitId = String(
      data?.goodtenant_unit_id ??
        data?.external_unit_id ??
        data?.unit_id ??
        data?.registration_id ??
        property.uuid,
    ).trim()

    if (
      property.isVerified &&
      property.externalUnitId === resolvedExternalUnitId
    ) {
      this.logger.debug(
        `Skipping duplicate unit.approved for already verified property=${property.uuid}`,
      )
      return {
        alreadyApproved: true,
        propertyUuid: property.uuid,
        externalUnitId: property.externalUnitId,
      }
    }

    const dto = new VerifyAndAssignPropertyDto()
    dto.externalUnitId = resolvedExternalUnitId
    if (typeof data?.is_landlord === 'boolean') {
      dto.residentType = data.is_landlord ? 'LANDLORD' : 'TENANT'
    } else if (typeof data?.resident_type === 'string') {
      const normalized = data.resident_type.trim().toUpperCase()
      if (normalized === 'LANDLORD' || normalized === 'TENANT') {
        dto.residentType = normalized
      }
    }
    if (data?.external_property_id ?? data?.property_id) {
      dto.externalPropertyId = String(
        data.external_property_id ?? data.property_id,
      ).trim()
    }
    if (data?.rent_amount !== undefined && data.rent_amount !== null) {
      const parsedRent = Number(data.rent_amount)
      if (!Number.isNaN(parsedRent) && parsedRent > 0) {
        dto.rentAmount = parsedRent
      }
    }
    if (data?.rent_start_date) dto.rentStartDate = data.rent_start_date
    if (data?.rent_end_date) dto.rentEndDate = data.rent_end_date
    if (data?.rent_type) dto.rentType = data.rent_type
    if (data?.lease_years !== undefined && data.lease_years !== null) {
      const parsedYears = Number(data.lease_years)
      if (!Number.isNaN(parsedYears) && parsedYears > 0) {
        dto.leaseYears = parsedYears
      }
    }
    if (data?.settlement_account) {
      dto.settlementAccount = data.settlement_account as any
    }
    if (Array.isArray(data?.rent_history)) {
      dto.rentHistory = data.rent_history as any
    }

    if (
      data?.registration_id !== undefined &&
      data?.registration_id !== null &&
      !property.externalRegistrationId
    ) {
      await this.prisma.upward_user_property.update({
        where: { id: property.id },
        data: {
          externalRegistrationId: String(data.registration_id).trim(),
          gtSyncStatus: 'SENT',
        },
      })
    }

    return this.verifyAndAssignUseCase.execute(property.uuid, dto, {
      id: platformId,
    })
  }
}
