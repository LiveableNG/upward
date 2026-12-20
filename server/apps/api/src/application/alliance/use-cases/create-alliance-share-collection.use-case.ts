/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceShareDto } from '../dtos/alliance-share.dto';
import { getUpwardPayBaseUrl } from '../utils/alliance-url.util';
import { getAllianceAppBaseUrl } from './issue-upward-pm-alliance-sso-token.use-case';
import {
  getAgencyTeamPmIdsForSubAgent,
  isPrincipalOfListingOwner,
} from '../utils/alliance-actor-policy';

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
    // Only PUBLISHED listings can be included in share links (never Drafts or Archived)
    const listings = await (this.prisma as any).upward_alliance_listing.findMany({
      where: {
        uuid: { in: uniqueUuids },
        status: 'PUBLISHED',
        isSourceDeleted: false,
      },
      select: { id: true, uuid: true, pmId: true, visibility: true, status: true },
    });

    if (listings.length === 0) {
      throw new BadRequestException(
        'No published listings found to share. Publish a listing before creating a share link.',
      );
    }

    const agencyTeamPmIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, actor.ownerPmId);

    // Authorization check for non-owned listings:
    // - ALLIANCE-visible published listings can be shared by any enabled agent
    // - PRIVATE listings can be shared by their owner, by approved sub-agents in the same agency pool,
    //   or by the Principal who supervises the listing owner.
    for (const l of listings) {
      if (l.pmId === actor.ownerPmId) continue;
      if (l.visibility === 'ALLIANCE') continue;
      if (agencyTeamPmIds.includes(l.pmId)) continue;
      const isPrincipal = await isPrincipalOfListingOwner(this.prisma, actor.ownerPmId, l.pmId);
      if (isPrincipal) continue;

      throw new ForbiddenException('One or more selected listings cannot be shared');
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
                id: true,
                uuid: true,
                pmId: true,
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

    // When an agent/sub-agent creates a TENANT (house hunter) share link for non-owned listings,
    // automatically generate referral attribution records so the sharer earns commission if the client converts.
    if (dto.audience === 'TENANT') {
      const clientName = dto.recipientName?.trim() || dto.title?.trim() || 'Shared Link Client';
      for (const l of listings) {
        if (l.pmId === actor.ownerPmId) continue;
        const clientIdentityKey = `share:${token}:${l.id}`;
        await (this.prisma as any).upward_alliance_referral
          .create({
            data: {
              listingId: l.id,
              referringPmId: actor.ownerPmId,
              clientIdentityKey,
              clientName,
              clientEmail: dto.recipientEmail?.trim() || null,
              clientNormalizedEmail: dto.recipientEmail?.trim().toLowerCase() || null,
              clientPhone: dto.recipientPhone?.trim() || null,
              notes: `Auto-attributed from shared portfolio (${token})`,
              status: 'ACTIVE',
              stage: 'NEW',
            },
          })
          .catch(() => undefined);
      }
    }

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
