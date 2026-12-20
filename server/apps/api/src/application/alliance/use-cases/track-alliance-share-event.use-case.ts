/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { TrackAllianceShareEventDto } from '../dtos/alliance-share.dto';

@Injectable()
export class TrackAllianceShareEventUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(token: string, dto: TrackAllianceShareEventDto, viewerPmId?: number) {
    const collection = await (this.prisma as any).upward_alliance_share_collection.findUnique({
      where: { token },
      select: { id: true, isActive: true, creatorProfileId: true },
    });
    if (!collection || !collection.isActive) {
      throw new NotFoundException('Shared property link not found');
    }

    let listingId: number | null = null;
    if (dto.listingUuid) {
      const listing = await (this.prisma as any).upward_alliance_listing.findUnique({
        where: { uuid: dto.listingUuid },
        select: { id: true },
      });
      listingId = listing?.id ?? null;
    }

    let viewerProfile: any = null;
    if (viewerPmId) {
      viewerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: viewerPmId },
        select: { id: true, displayName: true, email: true },
      });
    }

    // Never count the creator's own previews/clicks as recipient activity
    if (viewerProfile?.id && viewerProfile.id === collection.creatorProfileId) {
      return { skipped: true };
    }

    // Deduplicate identical viewer + eventType + listing within a 5-minute window
    const cooldownSince = new Date(Date.now() - 5 * 60 * 1000);
    const existingRecent = await (this.prisma as any).upward_alliance_share_event.findFirst({
      where: {
        collectionId: collection.id,
        eventType: dto.eventType,
        listingId,
        viewerProfileId: viewerProfile?.id ?? null,
        createdAt: { gte: cooldownSince },
      },
      select: { id: true },
    });
    if (existingRecent) {
      return existingRecent;
    }

    return (this.prisma as any).upward_alliance_share_event.create({
      data: {
        collectionId: collection.id,
        listingId,
        eventType: dto.eventType,
        viewerProfileId: viewerProfile?.id ?? null,
        viewerName: viewerProfile?.displayName || dto.viewerName?.trim() || null,
        viewerEmail: viewerProfile?.email || dto.viewerEmail?.trim().toLowerCase() || null,
      },
    });
  }
}
