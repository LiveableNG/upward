import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import {
  CO_RESIDENT_REPOSITORY,
  CoResidentRepository,
} from '../../../domains/co-residents/co-resident.repository'
import {
  USER_REPOSITORY,
  UserRepository,
} from '../../../domains/users/user.repository'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { UnitAccessService } from '../../services/unit-access.service'
import { toPendingInviteDto } from './co-resident.mapper'

@Injectable()
export class GetPendingCoResidentInvitesUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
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

  async execute(userUuid: string) {
    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) throw new NotFoundException('User not found')

    const invites = await this.coResidentRepo.findPendingApprovalsForUser({
      userId: user.id,
      email: user.email,
      phone: user.phone,
    })

    // Auto-attach userId on PENDING_SIGNUP invites where the user signed up independently
    const hydrated = await Promise.all(
      invites.map(async (inv) => {
        if (inv.status === 'PENDING_SIGNUP' && !inv.userId) {
          return this.coResidentRepo
            .update(inv.id, { userId: user.id, status: 'PENDING_APPROVAL' })
            .catch(() => inv)
        }
        return inv
      }),
    )

    return {
      invites: hydrated
        .filter((i) => i.userProperty && !i.userProperty.isPastTenancy)
        .map((inv) =>
          toPendingInviteDto(
            inv,
            (v) => this.safeDecrypt(v),
            this.unitAccessService.isPropertyPmConnected(inv.userProperty),
          ),
        ),
    }
  }
}
