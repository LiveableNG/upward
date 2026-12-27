import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import * as crypto from 'crypto'
import {
  CO_RESIDENT_INVITE_TTL_DAYS,
  MAX_ACTIVE_CO_RESIDENTS_PER_UNIT,
  resolveCoResidentPermissions,
} from '../../../domains/co-residents/co-resident.entity'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../../domains/co-residents/co-resident.repository'
import {
  PASS_PLACEHOLDERS,
  USER_REPOSITORY,
  UserRepository,
} from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { EmailService } from '../../../shared/infrastructure/email/email.service'
import { UnitAccessService } from '../../services/unit-access.service'
import { InviteCoResidentDto } from './co-resident.dto'
import {
  buildCoResidentInviteUrl,
  formatPropertyLabel,
  toCoResidentMemberDto,
} from './co-resident.mapper'

@Injectable()
export class InviteCoResidentUseCase {
  private readonly logger = new Logger(InviteCoResidentUseCase.name)

  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly unitAccessService: UnitAccessService,
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private normalizeEmail(raw?: string): string | null {
    const cleaned = raw?.trim().toLowerCase()
    return cleaned ? cleaned : null
  }

  private normalizePhone(raw?: string): string | null {
    if (!raw) return null
    const cleaned = raw.replace(/[\s\-()]/g, '').trim()
    return cleaned ? cleaned : null
  }

  private safeDecrypt(val?: string | null): string {
    if (!val) return ''
    try {
      return this.encryption.decrypt(val)
    } catch {
      return val
    }
  }

  async execute(
    inviterUuid: string,
    propertyUuid: string,
    dto: InviteCoResidentDto,
  ) {
    const inviter = await this.userRepository.findByUuid(inviterUuid)
    if (!inviter?.id) {
      throw new NotFoundException('User not found')
    }

    const email = this.normalizeEmail(dto.email)
    const phone = this.normalizePhone(dto.phone)
    if (!email && !phone) {
      throw new BadRequestException(
        'Please provide an email address or phone number to invite a co-resident.',
      )
    }

    const access = await this.unitAccessService.resolveUnitAccess(
      inviter.id,
      propertyUuid,
    )

    if (access.role !== 'MAIN_RESIDENT') {
      throw new ForbiddenException(
        'Only the main resident can invite co-residents to this unit.',
      )
    }

    if (access.property.isPastTenancy) {
      throw new BadRequestException(
        'Co-residents cannot be added to a past tenancy.',
      )
    }

    const inviterEmail = this.normalizeEmail(inviter.email)
    const inviterPhone = this.normalizePhone(inviter.phone ?? undefined)
    if (
      (email && inviterEmail && email === inviterEmail) ||
      (phone && inviterPhone && phone === inviterPhone)
    ) {
      throw new BadRequestException('You cannot invite yourself as a co-resident.')
    }

    const currentCount = await this.coResidentRepo.countActiveOrPendingByProperty(
      access.property.id,
    )
    if (currentCount >= MAX_ACTIVE_CO_RESIDENTS_PER_UNIT) {
      throw new BadRequestException(
        `You can have up to ${MAX_ACTIVE_CO_RESIDENTS_PER_UNIT} co-residents or pending invitations on a single unit.`,
      )
    }

    let existingUser = email
      ? await this.userRepository.findByEmail(email)
      : null
    if (!existingUser && phone) {
      existingUser = await this.userRepository.findByPhone(phone)
    }

    const isRegisteredUser = Boolean(
      existingUser?.id &&
        existingUser.passwordHash &&
        existingUser.passwordHash !== PASS_PLACEHOLDERS.INVITED &&
        existingUser.passwordHash !== PASS_PLACEHOLDERS.SHADOW,
    )

    if (isRegisteredUser && existingUser!.id === inviter.id) {
      throw new BadRequestException('You cannot invite yourself as a co-resident.')
    }

    const duplicate = await this.coResidentRepo.findExistingForPropertyByContactOrUser(
      access.property.id,
      {
        email,
        phone,
        userId: isRegisteredUser ? existingUser!.id! : null,
      },
    )
    if (duplicate) {
      throw new ConflictException(
        duplicate.status === 'ACTIVE'
          ? 'This person is already an active co-resident on this unit.'
          : 'An active invitation already exists for this person on this unit.',
      )
    }

    const permissions = resolveCoResidentPermissions(dto.accessPreset, {
      canPayRent: dto.canPayRent,
      canSaveRent: dto.canSaveRent,
      canAccessComplaintsAndVisitors: dto.canAccessComplaintsAndVisitors,
      canAccessBillsAndDocuments: dto.canAccessBillsAndDocuments,
    })

    const inviteToken = crypto.randomBytes(32).toString('hex')
    const inviteExpiresAt = new Date(
      Date.now() + CO_RESIDENT_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
    )

    const status = isRegisteredUser ? 'PENDING_APPROVAL' : 'PENDING_SIGNUP'
    const record = await this.coResidentRepo.create({
      userPropertyId: access.property.id,
      invitedByUserId: inviter.id,
      userId: isRegisteredUser ? existingUser!.id! : null,
      inviteeFirstName: dto.firstName || (isRegisteredUser ? existingUser!.firstName : null),
      inviteeLastName: dto.lastName || (isRegisteredUser ? existingUser!.lastName : null),
      inviteeEmail: email || (isRegisteredUser ? existingUser!.email : null),
      inviteePhone: phone || (isRegisteredUser ? existingUser!.phone ?? null : null),
      relationship: dto.relationship,
      inviteToken,
      inviteExpiresAt,
      status,
      accessPreset: dto.accessPreset,
      ...permissions,
    })

    const inviterName = `${inviter.firstName} ${inviter.lastName}`.trim() || 'Your housemate'
    const { propertyLabel } = formatPropertyLabel(access.property, (v) =>
      this.safeDecrypt(v),
    )
    const inviteUrl = buildCoResidentInviteUrl(inviteToken)

    if (isRegisteredUser && existingUser?.id) {
      await this.prisma.upward_notification
        .create({
          data: {
            userId: existingUser.id,
            title: 'Co-resident invitation',
            message: `${inviterName} invited you to join ${propertyLabel} as a co-resident. Review and approve to connect your account.`,
            type: 'CO_RESIDENT_INVITE',
            url: '/dashboard/co-residents',
          },
        })
        .catch((err: any) =>
          this.logger.warn(`Failed creating co-resident notification: ${err?.message}`),
        )
    }

    const recipientEmail = email || (isRegisteredUser ? existingUser?.email : null)
    if (recipientEmail && this.emailService?.sendGenericEmail) {
      const subject = isRegisteredUser
        ? `${inviterName} invited you as a co-resident on Upward`
        : `Join ${inviterName}'s home on Upward`
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1c1917; max-width: 520px; margin: 0 auto; padding: 24px;">
          <h2 style="margin: 0 0 12px;">You've been invited as a co-resident</h2>
          <p style="line-height: 1.5; color: #57534e;">
            <strong>${inviterName}</strong> invited you to join <strong>${propertyLabel}</strong> on Upward.
          </p>
          <p style="line-height: 1.5; color: #57534e;">
            ${
              isRegisteredUser
                ? 'Since you already have an Upward account, open the link below or check your dashboard to review and approve the invitation.'
                : 'Create your Upward account to get started. Your marketplace wallet and personal goals stay completely separate.'
            }
          </p>
          <p style="margin: 24px 0;">
            <a href="${inviteUrl}" style="display: inline-block; background: #c2501f; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 10px; font-weight: 600;">
              ${isRegisteredUser ? 'Review Invitation' : 'Accept Invitation'}
            </a>
          </p>
          <p style="font-size: 12px; color: #78716c;">
            This invitation expires in ${CO_RESIDENT_INVITE_TTL_DAYS} days.
          </p>
        </div>
      `
      void this.emailService
        .sendGenericEmail(recipientEmail, subject, html, existingUser?.uuid)
        .catch((err: any) =>
          this.logger.warn(`Failed sending co-resident invite email: ${err?.message}`),
        )
    }

    return {
      success: true,
      existingUser: isRegisteredUser,
      inviteUrl,
      coResident: toCoResidentMemberDto(record, access.property.uuid, true),
    }
  }
}
