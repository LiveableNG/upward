import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { resolveCoResidentPermissions } from '../../../domains/co-residents/co-resident.entity'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../../domains/co-residents/co-resident.repository'
import {
  USER_REPOSITORY,
  UserRepository,
} from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { UpdateCoResidentPermissionsDto } from './co-resident.dto'
import { toCoResidentMemberDto } from './co-resident.mapper'

@Injectable()
export class UpdateCoResidentPermissionsUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(
    userUuid: string,
    coResidentUuid: string,
    dto: UpdateCoResidentPermissionsDto,
  ) {
    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) throw new NotFoundException('User not found')

    const record = await this.coResidentRepo.findByUuid(coResidentUuid)
    if (!record) throw new NotFoundException('Co-resident record not found')

    if (record.userProperty?.userId !== user.id) {
      throw new ForbiddenException(
        'Only the main resident can update co-resident permissions.',
      )
    }

    if (
      !['ACTIVE', 'PENDING_APPROVAL', 'PENDING_SIGNUP'].includes(record.status)
    ) {
      throw new BadRequestException(
        'Permissions can only be updated for active or pending co-residents.',
      )
    }

    const permissions = resolveCoResidentPermissions(dto.accessPreset, {
      canPayRent: dto.canPayRent,
      canSaveRent: dto.canSaveRent,
      canAccessComplaintsAndVisitors: dto.canAccessComplaintsAndVisitors,
      canAccessBillsAndDocuments: dto.canAccessBillsAndDocuments,
    })

    const updated = await this.coResidentRepo.update(record.id, {
      accessPreset: dto.accessPreset,
      ...permissions,
    })

    if (updated.userId) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: updated.userId,
            title: 'Co-resident access updated',
            message: `Your main resident updated your access permissions (${dto.accessPreset === 'FULL' ? 'Full access' : 'Custom access'}).`,
            type: 'CO_RESIDENT_UPDATED',
            url: '/dashboard/co-residents',
          },
        })
        .catch(() => {})
    }

    return {
      success: true,
      coResident: toCoResidentMemberDto(
        updated,
        record.userProperty?.uuid || '',
        true,
      ),
    }
  }
}
