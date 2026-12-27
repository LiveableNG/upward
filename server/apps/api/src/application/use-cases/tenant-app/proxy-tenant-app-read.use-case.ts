import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import {
  PROPERTY_REPOSITORY,
  PropertyRepository,
} from '../../../domains/companies/property.repository'
import { GoodTenantTenantAppClient } from '../../../shared/infrastructure/goodtenant/goodtenant-tenant-app.client'
import {
  ResolvedUnitAccess,
  UnitAccessService,
} from '../../services/unit-access.service'
import { UnitPermissionKey } from '../../../domains/co-residents/co-resident.entity'

interface BridgeContext {
  externalUnitId: string
  actorRole: 'MAIN_RESIDENT' | 'CO_RESIDENT'
  actorName: string
}

@Injectable()
export class ProxyTenantAppReadUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: UserRepository,
    @Inject(PROPERTY_REPOSITORY) private readonly propertyRepository: PropertyRepository,
    private readonly gtClient: GoodTenantTenantAppClient,
    @Optional() private readonly unitAccessService?: UnitAccessService,
  ) {}

  private resolvePermissionForPath(path: string): UnitPermissionKey | null {
    const clean = path.replace(/^\//, '').toLowerCase()
    if (
      clean.startsWith('complaints') ||
      clean.startsWith('visitors') ||
      clean === 'files'
    ) {
      return 'canAccessComplaintsAndVisitors'
    }
    if (
      clean.startsWith('transactions') ||
      clean.startsWith('documents')
    ) {
      return 'canAccessBillsAndDocuments'
    }
    return null
  }

  private async resolveBridgeContext(
    userUuid: string,
    propertyUuid: string,
    path: string,
  ): Promise<BridgeContext> {
    if (!propertyUuid) {
      throw new BadRequestException('propertyUuid is required')
    }

    const user = await this.userRepository.findByUuid(userUuid)
    if (!user?.id) {
      throw new NotFoundException('User not found')
    }

    const actorName =
      `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Co-resident'

    let access: ResolvedUnitAccess | null = null
    if (this.unitAccessService) {
      access = await this.unitAccessService.resolveUnitAccess(
        user.id,
        propertyUuid,
      )
      const requiredPerm = this.resolvePermissionForPath(path)
      if (requiredPerm) {
        this.unitAccessService.assertPermission(access, requiredPerm)
      }
    }

    const property =
      access?.property ?? (await this.propertyRepository.findByUuid(propertyUuid))
    if (!property || (!access && property.userId !== user.id)) {
      throw new NotFoundException('Property not found')
    }

    if (property.isPastTenancy) {
      throw new NotFoundException('This home is not an active tenancy')
    }

    if (!property.externalUnitId) {
      throw new NotFoundException('This home is not linked to your building yet')
    }

    return {
      externalUnitId: property.externalUnitId,
      actorRole: access?.role ?? 'MAIN_RESIDENT',
      actorName,
    }
  }

  private appendCoResidentAttribution(
    path: string,
    body: Record<string, unknown>,
    actorName: string,
  ): Record<string, unknown> {
    const clean = path.replace(/^\//, '').toLowerCase()
    const next = { ...body }

    if (clean === 'complaints' && typeof next.details === 'string') {
      next.details = `${next.details.trim()}\n\n(Submitted by ${actorName}, Co-resident)`
    } else if (
      clean.startsWith('complaints/') &&
      clean.endsWith('/dispute') &&
      typeof next.reason === 'string'
    ) {
      next.reason = `${next.reason.trim()}\n\n(Submitted by ${actorName}, Co-resident)`
    } else if (clean === 'visitors/generate') {
      const existingNotes =
        typeof next.notes === 'string' ? next.notes.trim() : ''
      next.notes = existingNotes
        ? `${existingNotes} — By ${actorName} (Co-resident)`
        : `By ${actorName} (Co-resident)`
    }

    return next
  }

  /**
   * Resolve propertyUuid → externalUnitId, then forward the read to GT.
   */
  async execute(
    userUuid: string,
    propertyUuid: string,
    path: string,
    query: Record<string, string | undefined | null> = {},
  ): Promise<unknown> {
    const ctx = await this.resolveBridgeContext(userUuid, propertyUuid, path)
    const { propertyUuid: _ignored, ...forwardQuery } = query

    return this.gtClient.get(path, {
      ...forwardQuery,
      externalUnitId: ctx.externalUnitId,
    })
  }

  /**
   * Resolve propertyUuid → externalUnitId, then forward the write to GT.
   */
  async executeWrite(
    userUuid: string,
    propertyUuid: string,
    path: string,
    body: Record<string, unknown>,
  ): Promise<unknown> {
    const ctx = await this.resolveBridgeContext(userUuid, propertyUuid, path)
    const payload =
      ctx.actorRole === 'CO_RESIDENT'
        ? this.appendCoResidentAttribution(path, body, ctx.actorName)
        : body

    return this.gtClient.post(path, payload, {
      externalUnitId: ctx.externalUnitId,
    })
  }

  async executeUpload(
    userUuid: string,
    propertyUuid: string,
    file: {
      buffer: Buffer
      filename: string
      mimeType: string
      fileType: string
      caption: string
    },
  ): Promise<unknown> {
    const ctx = await this.resolveBridgeContext(userUuid, propertyUuid, 'files')
    const form = new FormData()
    form.append('file_type', file.fileType)
    form.append('caption', file.caption)
    form.append(
      'file',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimeType }),
      file.filename,
    )

    return this.gtClient.postMultipart('files', form, {
      externalUnitId: ctx.externalUnitId,
    })
  }

  async executeDelete(
    userUuid: string,
    propertyUuid: string,
    path: string,
  ): Promise<unknown> {
    const ctx = await this.resolveBridgeContext(userUuid, propertyUuid, path)

    return this.gtClient.delete(path, { externalUnitId: ctx.externalUnitId })
  }

  async executePatch(
    userUuid: string,
    propertyUuid: string,
    path: string,
  ): Promise<unknown> {
    const ctx = await this.resolveBridgeContext(userUuid, propertyUuid, path)

    return this.gtClient.patch(path, { externalUnitId: ctx.externalUnitId })
  }
}
