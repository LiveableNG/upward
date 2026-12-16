/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceShareDto } from '../dtos/alliance-share.dto';
import { getUpwardPayBaseUrl } from '../utils/alliance-url.util';
import { getAllianceAppBaseUrl } from './issue-upward-pm-alliance-sso-token.use-case';

@Injectable()
export class CreateAllianceShareCollectionUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: CreateAllianceShareDto, actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
    });
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    const uniqueUuids = Array.from(new Set(dto.listingUuids));
    const listings = await (this.prisma as any).upward_alliance_listing.findMany({
      where: {
        uuid: { in: uniqueUuids },
        status: { in: ['PUBLISHED', 'DRAFT'] },
        isSourceDeleted: false,
      },
      select: { id: true, uuid: true, pmId: true, visibility: true, status: true },
    });

    if (listings.length === 0) {
      throw new BadRequestException('No eligible listings found to share');
    }

    // Ensure non-owned listings are published & ALLIANCE-visible
    for (const l of listings) {
      if (l.pmId !== actor.ownerPmId && (l.status !== 'PUBLISHED' || l.visibility !== 'ALLIANCE')) {
        throw new ForbiddenException('One or more selected listings cannot be shared');
      }
    }

    const token = randomUUID();
    const collection = await (this.prisma as any).upward_alliance_share_collection.create({
      data: {
        token,
        creatorProfileId: profile.id,
        audience: dto.audience,
        title: dto.title?.trim() || null,
        note: dto.note?.trim() || null,
        recipientName: dto.recipientName?.trim() || null,
        recipientEmail: dto.recipientEmail?.trim().toLowerCase() || null,
        recipientPhone: dto.recipientPhone?.trim() || null,
        allowOtherAgents: dto.allowOtherAgents ?? true,
        items: {
          create: listings.map((l: any, index: number) => ({
            listingId: l.id,
            sortOrder: index,
          })),
        },
      },
      include: {
        items: {
          include: {
            listing: {
              select: {
                uuid: true,
                title: true,
                price: true,
                currency: true,
                city: true,
                state: true,
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    const shareUrl =
      dto.audience === 'PM'
        ? `${getAllianceAppBaseUrl()}/shared/${token}`
        : `${getUpwardPayBaseUrl()}/alliance/shared/${token}`;

    return {
      ...collection,
      shareUrl,
    };
  }
}
