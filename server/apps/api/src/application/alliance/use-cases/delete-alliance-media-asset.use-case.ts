/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';

@Injectable()
export class DeleteAllianceMediaAssetUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
  ) {}

  async execute(assetUuid: string, actor: PmActorContext) {
    const asset = await (this.prisma as any).upward_alliance_media_asset.findFirst({
      where: { uuid: assetUuid, pmId: actor.ownerPmId },
    });

    if (!asset) {
      throw new NotFoundException('Media library asset not found');
    }

    if (actor.isEmployee && actor.accessLevel === 'CUSTOM' && asset.propertyId) {
      const allowedPropertyIds = await resolveEmployeeAllowedPropertyIds(this.prisma, actor);
      if (allowedPropertyIds !== null && !allowedPropertyIds.includes(asset.propertyId)) {
        throw new ForbiddenException('You do not have permission to delete this media asset');
      }
    }

    await (this.prisma as any).upward_alliance_media_asset.delete({
      where: { id: asset.id },
    });

    const [listingRefs, assetRefs] = await Promise.all([
      (this.prisma as any).upward_alliance_listing_media?.count
        ? (this.prisma as any).upward_alliance_listing_media.count({
            where: { storageKey: asset.storageKey },
          })
        : Promise.resolve(0),
      (this.prisma as any).upward_alliance_media_asset?.count
        ? (this.prisma as any).upward_alliance_media_asset.count({
            where: { storageKey: asset.storageKey },
          })
        : Promise.resolve(0),
    ]);

    const totalRemaining = Number(listingRefs || 0) + Number(assetRefs || 0);
    if (totalRemaining === 0 && asset.storageKey) {
      await this.s3Service.deleteObject(asset.storageKey);
    }

    return {
      success: true,
      deletedFromStorage: totalRemaining === 0,
    };
  }
}
