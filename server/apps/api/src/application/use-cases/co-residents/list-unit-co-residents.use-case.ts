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
import { toCoResidentMemberDto } from './co-resident.mapper'

@Injectable()
export class ListUnitCoResidentsUseCase {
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

  async execute(userUuid: string, propertyUuid: string) {
    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) {
      throw new NotFoundException('User not found')
    }

    const access = await this.unitAccessService.resolveUnitAccess(
      user.id,
      propertyUuid,
    )

    const isMain = access.role === 'MAIN_RESIDENT'
    const statuses = isMain
      ? (['ACTIVE', 'PENDING_APPROVAL', 'PENDING_SIGNUP'] as const)
      : (['ACTIVE'] as const)

    const records = await this.coResidentRepo.findByPropertyId(
      access.property.id,
      [...statuses],
    )

    const mainUser = access.property.user
    const mainResident = {
      uuid: mainUser?.uuid || '',
      firstName: this.safeDecrypt(mainUser?.firstName) || 'Main Resident',
      lastName: this.safeDecrypt(mainUser?.lastName) || '',
      email: isMain ? this.safeDecrypt(mainUser?.email) || null : null,
    }

    return {
      role: access.role,
      propertyUuid: access.property.uuid,
      isPmConnected: access.isPmConnected,
      isGtLinked: access.isGtLinked,
      mainResident,
      coResidents: records.map((r) =>
        toCoResidentMemberDto(r, access.property.uuid, isMain),
      ),
    }
  }
}
