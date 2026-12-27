import {
  BadRequestException,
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
export class AcceptCoResidentInviteByTokenUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(userUuidOrId: string | number, inviteToken: string) {
    const user =
      typeof userUuidOrId === 'number'
        ? await this.userRepository.findById(userUuidOrId)
        : await this.userRepository.findByUuid(userUuidOrId)
    if (!user?.id) throw new NotFoundException('User not found')

    const invite = await this.coResidentRepo.findByToken(inviteToken.trim())
    if (!invite) {
      throw new NotFoundException('Co-resident invitation not found.')
    }

    if (invite.status === 'ACTIVE' && invite.userId === user.id) {
      return {
        success: true,
        alreadyActive: true,
        propertyUuid: invite.userProperty?.uuid || null,
      }
    }

    if (
      invite.status !== 'PENDING_SIGNUP' &&
      invite.status !== 'PENDING_APPROVAL'
    ) {
      throw new BadRequestException('This invitation is no longer valid.')
    }

    if (invite.inviteExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('This invitation has expired.')
    }

    if (invite.userProperty?.userId === user.id) {
      throw new BadRequestException(
        'You are already the main resident of this unit.',
      )
    }

    const updated = await this.coResidentRepo.update(invite.id, {
      userId: user.id,
      status: 'ACTIVE',
      approvedAt: new Date(),
    })

    const memberName = `${user.firstName} ${user.lastName}`.trim() || 'Your co-resident'
    if (invite.invitedByUserId) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: invite.invitedByUserId,
            title: 'Co-resident joined your unit',
            message: `${memberName} accepted your co-resident invitation and joined your unit.`,
            type: 'CO_RESIDENT_APPROVED',
            url: '/dashboard/co-residents',
          },
        })
        .catch(() => {})
    }

    return {
      success: true,
      uuid: updated.uuid,
      status: updated.status,
      propertyUuid: invite.userProperty?.uuid || null,
    }
  }
}
