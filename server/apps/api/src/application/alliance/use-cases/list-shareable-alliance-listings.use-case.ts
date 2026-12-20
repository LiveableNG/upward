/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';

@Injectable()
export class ListShareableAllianceListingsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  async execute(actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
      select: {
        id: true,
        isEnabled: true,
        parentProfileId: true,
        subAgentStatus: true,
        subAgents: {
          where: { subAgentStatus: 'APPROVED' },
          select: { pmId: true },
        },
      },
    });
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    const agencyTeamPmIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, actor.ownerPmId);
    const supervisedSubAgentPmIds: number[] = (profile.subAgents || [])
      .map((s: any) => s.pmId)
      .filter(Boolean);

    const eligiblePmIds = Array.from(
      new Set<number>([actor.ownerPmId, ...agencyTeamPmIds, ...supervisedSubAgentPmIds]),
    );

    const listings = await (this.prisma as any).upward_alliance_listing.findMany({
      where: {
        pmId: { in: eligiblePmIds },
        status: 'PUBLISHED',
        isSourceDeleted: false,
      },
      orderBy: { publishedAt: 'desc' },
      take: 100,
      select: {
        uuid: true,
        pmId: true,
        title: true,
        price: true,
        currency: true,
        city: true,
        state: true,
        propertyType: true,
        intent: true,
        visibility: true,
        media: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: { storageKey: true, publicUrl: true },
        },
      },
    });

    // Resolve owner names for non-owned listings
    const otherPmIds = Array.from(
      new Set<number>(listings.map((l: any) => l.pmId).filter((id: number) => id !== actor.ownerPmId)),
    );
    const otherProfiles = otherPmIds.length
      ? await (this.prisma as any).upward_alliance_pm_profile.findMany({
          where: { pmId: { in: otherPmIds } },
          select: { pmId: true, displayName: true, companyName: true },
        })
      : [];
    const ownerNameMap = new Map<number, string>(
      otherProfiles.map((p: any) => [
        p.pmId,
        p.companyName || p.displayName || 'Agency Member',
      ]),
    );

    const items = await Promise.all(
      listings.map(async (l: any) => {
        const rawCover = l.media?.[0];
        const coverUrl =
          rawCover && this.s3Service
            ? await this.s3Service.getDownloadUrl(rawCover.storageKey || rawCover.publicUrl)
            : rawCover?.publicUrl || null;

        let group: 'MINE' | 'AGENCY' | 'TEAM' = 'MINE';
        if (l.pmId !== actor.ownerPmId) {
          group = agencyTeamPmIds.includes(l.pmId) ? 'AGENCY' : 'TEAM';
        }

        return {
          uuid: l.uuid,
          title: l.title,
          price: Number(l.price || 0),
          currency: l.currency || 'NGN',
          city: l.city,
          state: l.state,
          propertyType: l.propertyType,
          intent: l.intent,
          visibility: l.visibility,
          coverUrl,
          group,
          ownerName: l.pmId === actor.ownerPmId ? null : ownerNameMap.get(l.pmId) || null,
        };
      }),
    );

    return items;
  }
}
