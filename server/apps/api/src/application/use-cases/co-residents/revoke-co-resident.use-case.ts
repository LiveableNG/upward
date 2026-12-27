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
export class RevokeCoResidentUseCase {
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
    if (!record) throw new NotFoundException('Co-resident record not found')

    if (record.userProperty?.userId !== user.id) {
      throw new ForbiddenException(
        'Only the main resident can remove co-residents or cancel invitations.',
      )
    }

    if (['REVOKED', 'LEFT', 'DECLINED'].includes(record.status)) {
      throw new BadRequestException('This co-resident link is already inactive.')
    }

    const updated = await this.coResidentRepo.update(record.id, {
      status: 'REVOKED',
      revokedAt: new Date(),
    })

    if (updated.userId) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: updated.userId,
            title: 'Co-resident access removed',
            message:
              'Your access to the shared home unit has been removed. Your personal marketplace wallet, orders, and goals remain unchanged.',
            type: 'CO_RESIDENT_REVOKED',
            url: '/dashboard',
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
