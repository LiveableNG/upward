import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { PublicCoResidentInviteDto } from '@upward/shared-types'
import { extractPermissions } from '../../../domains/co-residents/co-resident.entity'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../../domains/co-residents/co-resident.repository'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { UnitAccessService } from '../../services/unit-access.service'
import {
  formatPropertyLabel,
  maskEmail,
  maskPhone,
} from './co-resident.mapper'

@Injectable()
export class GetPublicCoResidentInviteUseCase {
  constructor(
    @Inject(CO_RESIDENT_REPOSITORY)
    private readonly coResidentRepo: CoResidentRepository,
    private readonly unitAccessService: UnitAccessService,
    private readonly encryption: EncryptionService,
  ) {}

  private safeDecrypt(val?: string | null): string {
    if (!val) return ''
    try {
      return this.encryption.decrypt(val)
    } catch {
      return val
    }
  }

  async execute(inviteToken: string): Promise<PublicCoResidentInviteDto> {
    if (!inviteToken?.trim()) {
      throw new NotFoundException('Invitation not found.')
    }

    const invite = await this.coResidentRepo.findByToken(inviteToken.trim())
    if (!invite) {
      throw new NotFoundException('Invitation not found.')
    }

    const expired = invite.inviteExpiresAt.getTime() < Date.now()
    const valid =
      !expired &&
      (invite.status === 'PENDING_SIGNUP' || invite.status === 'PENDING_APPROVAL')

    const { propertyLabel, companyName, blockName, unitName } =
      formatPropertyLabel(invite.userProperty, (v) => this.safeDecrypt(v))

    return {
      valid,
      expired,
      status: invite.status,
      inviterFirstName: invite.invitedBy?.firstName || 'Your housemate',
      propertyLabel,
      companyName,
      blockName,
      unitName,
      isPmConnected: this.unitAccessService.isPropertyPmConnected(
        invite.userProperty,
      ),
      relationship: invite.relationship ?? null,
      accessPreset: invite.accessPreset,
      permissions: extractPermissions(invite),
      inviteeEmailMasked: maskEmail(invite.inviteeEmail),
      inviteePhoneMasked: maskPhone(invite.inviteePhone),
    }
  }
}
