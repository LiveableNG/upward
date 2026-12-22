import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { RejectExternalPropertyDto } from '../company-connection/company-connection.dto'

@Injectable()
export class RejectExternalPropertyUseCase {
  private readonly logger = new Logger(RejectExternalPropertyUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async execute(
    propertyUuid: string,
    dto: RejectExternalPropertyDto,
    platform: { id: number },
  ) {
    if (!propertyUuid) {
      throw new BadRequestException('Property UUID is required.')
    }

    const property = await this.prisma.upward_user_property.findUnique({
      where: { uuid: propertyUuid },
      include: {
        company: true,
        location: true,
      },
    })

    if (!property) {
      throw new NotFoundException(
        `Property with UUID '${propertyUuid}' not found.`,
      )
    }

    if (property.platformId && property.platformId !== platform.id) {
      throw new ForbiddenException(
        'You do not have permission to update this property.',
      )
    }
    if (
      property.company?.platformId &&
      property.company.platformId !== platform.id
    ) {
      throw new ForbiddenException(
        'This property is linked to another platform.',
      )
    }

    const reason = dto?.reason?.trim() || null

    const updated = await this.prisma.upward_user_property.update({
      where: { id: property.id },
      data: {
        isVerified: false,
        verificationStatus: 'REJECTED',
        rejectionReason: reason,
      },
    })

    const companyName = property.company?.name
      ? this.safeDecrypt(property.company.name)
      : 'your property'

    await this.prisma.upward_notification
      .create({
        data: {
          userId: property.userId,
          title: 'Property connection not approved',
          message: reason
            ? `Your connection request to ${companyName} was not approved: ${reason}`
            : `We couldn't confirm your unit details with ${companyName}. You can review your details and try again.`,
          type: 'PROPERTY_REJECTED',
          url: '/dashboard/setup/connect',
        },
      })
      .catch((err: any) =>
        this.logger.warn(
          `Failed to create rejection notification: ${err?.message || err}`,
        ),
      )

    return {
      success: true,
      message: 'Property connection request marked as rejected.',
      data: {
        propertyUuid: updated.uuid,
        isVerified: updated.isVerified,
        verificationStatus: updated.verificationStatus,
        rejectionReason: updated.rejectionReason,
      },
    }
  }

  private safeDecrypt(value: string): string {
    try {
      return this.encryption.decrypt(value)
    } catch {
      return value
    }
  }
}
