import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { RejectExternalPropertyUseCase } from '../external/reject-external-property.use-case'
import { resolveGtUserProperty } from './gt-property-resolver.helper'
import { GtUnitRejectedData } from './gt-webhook.dto'

@Injectable()
export class HandleGtUnitRejectedUseCase {
  private readonly logger = new Logger(HandleGtUnitRejectedUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly rejectExternalPropertyUseCase: RejectExternalPropertyUseCase,
  ) {}

  async execute(platformId: number, data: GtUnitRejectedData) {
    const property = await resolveGtUserProperty(this.prisma, {
      platformId,
      registrationId: data?.registration_id,
      propertyUuid: data?.property_uuid,
      upwardUserId: data?.upward_user_id,
      companyId: data?.company_id ?? data?.goodtenant_company_id,
    })

    if (!property) {
      throw new NotFoundException(
        `No tenant property found for unit.rejected (registration_id=${data?.registration_id ?? 'none'}, property_uuid=${data?.property_uuid ?? 'none'})`,
      )
    }

    const reason = (data?.rejection_reason ?? data?.reason ?? '').trim() || undefined

    if (
      !property.isVerified &&
      property.verificationStatus === 'REJECTED' &&
      (property.rejectionReason ?? undefined) === reason
    ) {
      this.logger.debug(
        `Skipping duplicate unit.rejected for property=${property.uuid}`,
      )
      return {
        alreadyRejected: true,
        propertyUuid: property.uuid,
      }
    }

    return this.rejectExternalPropertyUseCase.execute(
      property.uuid,
      { reason },
      { id: platformId },
    )
  }
}
