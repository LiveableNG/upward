/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

@Injectable()
export class RevokeAllianceShareCollectionUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(collectionUuid: string, actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
      select: { id: true, isEnabled: true },
    });
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    const collection = await (this.prisma as any).upward_alliance_share_collection.findUnique({
      where: { uuid: collectionUuid },
      select: { id: true, uuid: true, creatorProfileId: true, isActive: true },
    });

    if (!collection) {
      throw new NotFoundException('Shared link not found');
    }
    if (collection.creatorProfileId !== profile.id) {
      throw new ForbiddenException('You do not have permission to revoke this shared link');
    }

    const updated = await (this.prisma as any).upward_alliance_share_collection.update({
      where: { id: collection.id },
      data: { isActive: false },
      select: { uuid: true, isActive: true },
    });

    return updated;
  }
}
