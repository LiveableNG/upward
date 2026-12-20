/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

@Injectable()
export class ListReceivedAllianceShareCollectionsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  async execute(actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
      select: { id: true, isEnabled: true },
    });
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    // Find all active PM-audience collections this user has previously opened (excluding their own)
    const collections = await (this.prisma as any).upward_alliance_share_collection.findMany({
      where: {
        audience: 'PM',
        isActive: true,
        creatorProfileId: { not: profile.id },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        events: {
          some: { viewerProfileId: profile.id },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      include: {
        creatorProfile: {
          select: {
            displayName: true,
            companyName: true,
            verificationStatus: true,
          },
        },
        items: {
          orderBy: { sortOrder: 'asc' },
          take: 4,
          include: {
            listing: {
              select: {
                uuid: true,
                title: true,
                price: true,
                currency: true,
                city: true,
                state: true,
                media: {
                  orderBy: { sortOrder: 'asc' },
                  take: 1,
                  select: { storageKey: true, publicUrl: true },
                },
              },
            },
          },
        },
        _count: {
          select: { items: true },
        },
        events: {
          where: { viewerProfileId: profile.id },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });

    const results = await Promise.all(
      collections.map(async (c: any) => {
        const previewListings = await Promise.all(
          (c.items || []).map(async (it: any) => {
            const l = it.listing;
            if (!l) return null;
            const rawCover = l.media?.[0];
            const coverUrl =
              rawCover && this.s3Service
                ? await this.s3Service.getDownloadUrl(rawCover.storageKey || rawCover.publicUrl)
                : rawCover?.publicUrl || null;
            return {
              uuid: l.uuid,
              title: l.title,
              price: Number(l.price || 0),
              currency: l.currency || 'NGN',
              city: l.city,
              state: l.state,
              coverUrl,
            };
          }),
        );

        return {
          uuid: c.uuid,
          token: c.token,
          title: c.title || `${c._count?.items || 0} Shared Listing(s)`,
          note: c.note,
          listingCount: c._count?.items || 0,
          sharedBy:
            c.creatorProfile?.companyName ||
            c.creatorProfile?.displayName ||
            'Verified Partner',
          lastOpenedAt: c.events?.[0]?.createdAt || c.createdAt,
          createdAt: c.createdAt,
          previewListings: previewListings.filter(Boolean),
        };
      }),
    );

    results.sort(
      (a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime(),
    );

    return results;
  }
}
