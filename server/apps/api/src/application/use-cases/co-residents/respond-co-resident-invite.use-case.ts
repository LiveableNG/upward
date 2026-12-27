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
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'

@Injectable()
export class RespondCoResidentInviteUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private normalizeEmail(email?: string | null): string | null {
    const cleaned = email?.trim().toLowerCase()
    return cleaned ? cleaned : null
  }

  private normalizePhone(phone?: string | null): string | null {
    if (!phone) return null
    const cleaned = phone.replace(/[\s\-()]/g, '').trim()
    return cleaned ? cleaned : null
  }

  async execute(
    userUuid: string,
    inviteUuid: string,
    action: 'APPROVE' | 'DECLINE',
  ) {
    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) throw new NotFoundException('User not found')

    const invite = await this.coResidentRepo.findByUuid(inviteUuid)
    if (!invite) throw new NotFoundException('Invitation not found')

    const emailNorm = this.normalizeEmail(user.email)
    const phoneNorm = this.normalizePhone(user.phone)
    const matchesUser =
      invite.userId === user.id ||
      (emailNorm &&
        invite.inviteeEmailHash &&
        this.encryption.hash(emailNorm) === invite.inviteeEmailHash) ||
      (phoneNorm &&
        invite.inviteePhoneHash &&
        this.encryption.hash(phoneNorm) === invite.inviteePhoneHash)

    if (!matchesUser) {
      throw new ForbiddenException(
        'This invitation does not belong to your account.',
      )
    }

    if (
      invite.status !== 'PENDING_APPROVAL' &&
      invite.status !== 'PENDING_SIGNUP'
    ) {
      throw new BadRequestException('This invitation is no longer pending.')
    }

    if (invite.inviteExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('This invitation has expired.')
    }

    if (invite.userProperty?.userId === user.id) {
      throw new BadRequestException(
        'You are already the main resident of this unit.',
      )
    }

    const now = new Date()
    const updated = await this.coResidentRepo.update(invite.id, {
      userId: user.id,
      status: action === 'APPROVE' ? 'ACTIVE' : 'DECLINED',
      ...(action === 'APPROVE' ? { approvedAt: now } : { declinedAt: now }),
    })

    const responderName = `${user.firstName} ${user.lastName}`.trim() || 'Your co-resident'
    if (invite.invitedByUserId) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: invite.invitedByUserId,
            title:
              action === 'APPROVE'
                ? 'Co-resident joined your unit'
                : 'Co-resident invitation declined',
            message:
              action === 'APPROVE'
                ? `${responderName} accepted your co-resident invitation.`
                : `${responderName} declined your co-resident invitation.`,
            type:
              action === 'APPROVE'
                ? 'CO_RESIDENT_APPROVED'
                : 'CO_RESIDENT_DECLINED',
            url: '/dashboard/co-residents',
          },
        })
        .catch(() => {})
    }

    return {
      success: true,
      status: updated.status,
      propertyUuid: invite.userProperty?.uuid || null,
    }
  }
}
