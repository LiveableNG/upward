/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveEmployeeAllowedPropertyIds } from '../utils/alliance-employee-scope.util';

export interface AllianceMediaLibraryItem {
  assetUuid: string | null;
  storageKey: string;
  publicUrl: string;
  previewUrl: string;
  mimeType: string;
  fileSize: number;
  propertyUuid: string | null;
  label: string | null;
  source: 'LIBRARY' | 'LISTING';
  createdAt: Date;
}

@Injectable()
export class ListAllianceMediaLibraryUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
  ) {}

  async execute(actor: PmActorContext): Promise<{ items: AllianceMediaLibraryItem[] }> {
    const allowedPropertyIds = await resolveEmployeeAllowedPropertyIds(this.prisma, actor);

    const [libraryRows, listingMediaRows] = await Promise.all([
      (this.prisma as any).upward_alliance_media_asset?.findMany
        ? (this.prisma as any).upward_alliance_media_asset.findMany({
            where: {
              pmId: actor.ownerPmId,
              ...(allowedPropertyIds !== null
                ? {
                    OR: [
                      { propertyId: null },
                      { propertyId: { in: allowedPropertyIds } },
                    ],
                  }
                : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : Promise.resolve([]),
      (this.prisma as any).upward_alliance_listing_media?.findMany
        ? (this.prisma as any).upward_alliance_listing_media.findMany({
            where: {
              listing: {
                pmId: actor.ownerPmId,
                ...(allowedPropertyIds !== null
                  ? {
                      OR: [
                        { targetPropertyId: null },
                        { targetPropertyId: { in: allowedPropertyIds } },
                      ],
                    }
                  : {}),
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 150,
            include: {
              listing: {
                select: {
                  title: true,
                  targetProperty: { select: { uuid: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const seenKeys = new Set<string>();
    const merged: Array<Omit<AllianceMediaLibraryItem, 'previewUrl'>> = [];

    for (const row of libraryRows || []) {
      if (!row?.storageKey || seenKeys.has(row.storageKey)) continue;
      seenKeys.add(row.storageKey);
      merged.push({
        assetUuid: row.uuid,
        storageKey: row.storageKey,
        publicUrl: row.publicUrl,
        mimeType: row.mimeType,
        fileSize: row.fileSize,
        propertyUuid: row.propertyUuid ?? null,
        label: row.label ?? null,
        source: 'LIBRARY',
        createdAt: row.createdAt,
      });
    }

    for (const row of listingMediaRows || []) {
      if (!row?.storageKey || seenKeys.has(row.storageKey)) continue;
      seenKeys.add(row.storageKey);
      merged.push({
        assetUuid: null,
        storageKey: row.storageKey,
        publicUrl: row.publicUrl,
        mimeType: row.mimeType,
        fileSize: row.fileSize,
        propertyUuid: row.listing?.targetProperty?.uuid ?? null,
        label: row.listing?.title ?? null,
        source: 'LISTING',
        createdAt: row.createdAt,
      });
    }

    const capped = merged.slice(0, 80);

    const items = await Promise.all(
      capped.map(async (item) => {
        const previewUrl = await this.s3Service
          .getDownloadUrl(item.storageKey)
          .catch(() => item.publicUrl);
        return {
          ...item,
          previewUrl: previewUrl || item.publicUrl,
        };
      }),
    );

    return { items };
  }
}
