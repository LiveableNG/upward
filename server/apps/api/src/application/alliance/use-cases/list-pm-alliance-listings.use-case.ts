import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  IAllianceListingRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ListAllianceListingsQueryDto } from '../dtos/alliance-listing.dto';
import {
  resolveEmployeeAllowedPropertyIds,
  resolveListingCreatorsMap,
} from '../utils/alliance-employee-scope.util';

@Injectable()
export class ListPmAllianceListingsUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    private readonly s3Service: S3Service,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(query: ListAllianceListingsQueryDto, actor: PmActorContext) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? Math.min(query.limit, 100) : 20;
    const skip = (page - 1) * limit;

    // Discover approved sub-agents under this Principal (if any) so we can show Team Listings tab
    let subAgentPmIds: number[] = [];
    const subAgentMetaByPmId = new Map<number, { name: string; email: string | null }>();

    if (this.prisma) {
      const principalProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: actor.ownerPmId },
        select: {
          id: true,
          subAgents: {
            where: { subAgentStatus: 'APPROVED' },
            select: { pmId: true, displayName: true, email: true },
          },
        },
      });
      if (principalProfile?.subAgents?.length) {
        for (const sa of principalProfile.subAgents) {
          subAgentPmIds.push(sa.pmId);
          subAgentMetaByPmId.set(sa.pmId, {
            name: sa.displayName || sa.email || 'Sub-Agent',
            email: sa.email || null,
          });
        }
      }
    }

    let items: any[] = [];
    let total = 0;

    const allowedPropertyIds = await resolveEmployeeAllowedPropertyIds(this.prisma, actor);
    const searchQuery = query.search?.trim() || undefined;
    const searchWhere = searchQuery
      ? {
          OR: [
            { title: { contains: searchQuery, mode: 'insensitive' } },
            { address: { contains: searchQuery, mode: 'insensitive' } },
            { city: { contains: searchQuery, mode: 'insensitive' } },
            { state: { contains: searchQuery, mode: 'insensitive' } },
          ],
        }
      : null;

    if (query.scope === 'TEAM') {
      if (this.prisma && subAgentPmIds.length > 0 && allowedPropertyIds === null) {
        const where: any = {
          pmId: { in: subAgentPmIds },
          shareWithParent: true,
        };
        if (query.status) {
          where.status = query.status;
        } else if (query.draftsOnly) {
          where.status = { in: ['DRAFT', 'UNPUBLISHED'] };
        } else if (query.excludeArchived) {
          where.status = { not: 'ARCHIVED' };
        }
        if (query.targetType) where.targetType = query.targetType;
        if (query.sourceType) where.sourceType = query.sourceType;
        if (searchWhere) where.OR = searchWhere.OR;

        const [rawItems, rawTotal] = await Promise.all([
          (this.prisma as any).upward_alliance_listing.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
            include: {
              targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
              targetUnit: {
                select: {
                  id: true,
                  uuid: true,
                  unitName: true,
                  rentAmount: true,
                  propertyId: true,
                  property: { select: { id: true, uuid: true, name: true } },
                },
              },
              media: { orderBy: { sortOrder: 'asc' } },
              _count: { select: { trackers: true } },
            },
          }),
          (this.prisma as any).upward_alliance_listing.count({ where }),
        ]);

        items = rawItems.map((it: any) => ({
          ...it,
          trackerCount: it._count?.trackers ?? 0,
          postedBy: subAgentMetaByPmId.get(it.pmId) || { name: 'Sub-Agent', email: null },
        }));
        total = rawTotal;
      }
    } else {
      const res = await this.listingRepo.findPmListings(actor.ownerPmId, {
        status: query.status,
        excludeArchived: query.excludeArchived,
        draftsOnly: query.draftsOnly,
        search: searchQuery,
        targetType: query.targetType,
        sourceType: query.sourceType,
        skip,
        take: limit,
      });
      items = res.items;
      total = res.total;

      if (allowedPropertyIds !== null) {
        const allowedSet = new Set(allowedPropertyIds);
        items = items.filter((it: any) => {
          const propId = it.targetPropertyId ?? it.targetUnit?.propertyId ?? null;
          return propId !== null && allowedSet.has(propId);
        });
        total = items.length;
      }

      const creatorsMap = await resolveListingCreatorsMap(
        this.prisma,
        actor.ownerPmId,
        items.map((it: any) => it.uuid).filter(Boolean),
      );
      if (creatorsMap.size > 0) {
        items = items.map((it: any) => ({
          ...it,
          createdBy: creatorsMap.get(it.uuid) ?? null,
        }));
      }
    }

    const signedItems = await Promise.all(
      items.map(async (item) => {
        let media = item.media || [];
        if (media.length > 0) {
          media = await Promise.all(
            media.map(async (m: any) => ({
              ...m,
              publicUrl: await this.s3Service.getDownloadUrl(m.storageKey || m.publicUrl),
            })),
          );
        }

        const sortedMedia = [...media].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const primary = sortedMedia[0] || null;
        const primaryMedia = primary
          ? {
              uuid: primary.uuid,
              publicUrl: primary.publicUrl,
              mimeType: primary.mimeType,
              sortOrder: primary.sortOrder ?? 0,
            }
          : null;

        return {
          ...item,
          primaryMedia,
          mediaCount: sortedMedia.length,
          media: sortedMedia,
        };
      }),
    );

    // Prioritize active published listings ahead of drafts, unpublished, and archived items
    if (!query.status && signedItems.length > 1) {
      const STATUS_PRIORITY: Record<string, number> = {
        PUBLISHED: 0,
        DRAFT: 1,
        UNPUBLISHED: 2,
        ARCHIVED: 3,
      };
      signedItems.sort((a, b) => {
        const pa = STATUS_PRIORITY[a.status] ?? 9;
        const pb = STATUS_PRIORITY[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        const ta = new Date(a.createdAt || 0).getTime();
        const tb = new Date(b.createdAt || 0).getTime();
        return tb - ta;
      });
    }

    let statusCounts:
      | { active: number; published: number; draft: number; archived: number; total: number }
      | undefined;

    if ((this.prisma as any)?.upward_alliance_listing?.groupBy) {
      try {
        const baseScopeWhere: any =
          query.scope === 'TEAM'
            ? { pmId: { in: subAgentPmIds.length > 0 ? subAgentPmIds : [-1] } }
            : { pmId: actor.ownerPmId };
        if (query.scope === 'TEAM' && allowedPropertyIds !== null) {
          baseScopeWhere.pmId = -1;
        }
        if (query.targetType) baseScopeWhere.targetType = query.targetType;
        if (query.sourceType) baseScopeWhere.sourceType = query.sourceType;
        if (searchWhere) baseScopeWhere.OR = searchWhere.OR;

        const grouped = await (this.prisma as any).upward_alliance_listing.groupBy({
          by: ['status'],
          where: baseScopeWhere,
          _count: { _all: true },
        });
        let published = 0;
        let draft = 0;
        let unpublished = 0;
        let archived = 0;
        for (const row of grouped || []) {
          const count = Number(row?._count?._all ?? 0);
          if (row.status === 'PUBLISHED') published += count;
          else if (row.status === 'DRAFT') draft += count;
          else if (row.status === 'UNPUBLISHED') unpublished += count;
          else if (row.status === 'ARCHIVED') archived += count;
        }
        const active = published + draft + unpublished;
        statusCounts = {
          active,
          published,
          draft: draft + unpublished,
          archived,
          total: active + archived,
        };
      } catch {
        statusCounts = undefined;
      }
    }

    return {
      items: signedItems,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasSubAgents: subAgentPmIds.length > 0,
        ...(statusCounts ? { statusCounts } : {}),
      },
    };
  }
}
