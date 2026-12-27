import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../../domains/co-residents/co-resident.repository'
import {
  USER_REPOSITORY,
  UserRepository,
} from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'

@Injectable()
export class LeaveUnitAsCoResidentUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(userUuid: string, coResidentUuid: string) {
    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) throw new NotFoundException('User not found')

    const record = await this.coResidentRepo.findByUuid(coResidentUuid)
    if (!record) throw new NotFoundException('Co-resident membership not found')

    if (record.userId !== user.id) {
      throw new ForbiddenException(
        'You can only leave your own co-resident membership.',
      )
    }

    if (record.status !== 'ACTIVE') {
      throw new BadRequestException('You are not an active co-resident on this unit.')
    }

    const updated = await this.coResidentRepo.update(record.id, {
      status: 'LEFT',
      leftAt: new Date(),
    })

    const leaverName = `${user.firstName} ${user.lastName}`.trim() || 'A co-resident'
    if (record.invitedByUserId) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: record.invitedByUserId,
            title: 'Co-resident left your unit',
            message: `${leaverName} has left your shared home unit on Upward.`,
            type: 'CO_RESIDENT_LEFT',
            url: '/dashboard/co-residents',
          },
        })
        .catch(() => {})
    }

    return {
      success: true,
      uuid: updated.uuid,
      status: updated.status,
    }
  }
}
