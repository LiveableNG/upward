/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class ResolveAllianceShareCollectionUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(token: string, viewerPmId?: number) {
    const collection = await (this.prisma as any).upward_alliance_share_collection.findUnique({
      where: { token },
      include: {
        creatorProfile: {
          select: {
            id: true,
            uuid: true,
            displayName: true,
            companyName: true,
            pmTitle: true,
            verificationStatus: true,
          },
        },
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            listing: {
              include: {
                media: { orderBy: { sortOrder: 'asc' } },
              },
            },
          },
        },
      },
    });

    if (!collection || !collection.isActive) {
      throw new NotFoundException('Shared property link not found or has expired');
    }

    if (collection.expiresAt && new Date(collection.expiresAt).getTime() < Date.now()) {
      throw new NotFoundException('Shared property link has expired');
    }

    // PRD rule: PM-audience share links require lightweight web sign-in before revealing full details
    if (collection.audience === 'PM' && !viewerPmId) {
      return {
        requiresAuth: true,
        audience: collection.audience,
        token: collection.token,
        preview: {
          title: collection.title || `${collection.items.length} Shared Property Listing(s)`,
          listingCount: collection.items.length,
          sharedBy:
            collection.creatorProfile?.companyName ||
            collection.creatorProfile?.displayName ||
            'Verified Property Manager',
          note: collection.note,
        },
      };
    }

    // Log LINK_OPENED event automatically
    let viewerProfile: any = null;
    if (viewerPmId) {
      viewerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: viewerPmId },
        select: { id: true, displayName: true, email: true, verificationStatus: true },
      });
    }

    await (this.prisma as any).upward_alliance_share_event
      .create({
        data: {
          collectionId: collection.id,
          eventType: 'LINK_OPENED',
          viewerProfileId: viewerProfile?.id ?? null,
          viewerName: viewerProfile?.displayName ?? null,
          viewerEmail: viewerProfile?.email ?? null,
        },
      })
      .catch(() => undefined);

    return {
      requiresAuth: false,
      uuid: collection.uuid,
      token: collection.token,
      audience: collection.audience,
      title: collection.title,
      note: collection.note,
      allowOtherAgents: collection.allowOtherAgents,
      sharedBy: collection.creatorProfile,
      viewerVerificationStatus: viewerProfile?.verificationStatus ?? null,
      listings: collection.items
        .map((item: any) => item.listing)
        .filter((l: any) => l && !l.isSourceDeleted),
    };
  }
}
