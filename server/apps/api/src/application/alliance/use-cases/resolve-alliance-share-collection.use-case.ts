/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';

@Injectable()
export class ResolveAllianceShareCollectionUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  async execute(token: string, viewerPmId?: number) {
    const collection = await (this.prisma as any).upward_alliance_share_collection.findUnique({
      where: { token },
      include: {
        creatorProfile: {
          select: {
            id: true,
            uuid: true,
            pmId: true,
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

    // Log LINK_OPENED event automatically (skip creator self-views & deduplicate within 15 minutes
    // so React StrictMode double-mounts and Back-button navigation never inflate counts)
    let viewerProfile: any = null;
    if (viewerPmId) {
      viewerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: viewerPmId },
        select: { id: true, displayName: true, email: true, verificationStatus: true },
      });
    }

    const isCreatorSelfView = Boolean(
      viewerProfile?.id && viewerProfile.id === collection.creatorProfileId,
    );
    if (!isCreatorSelfView) {
      const cooldownSince = new Date(Date.now() - 15 * 60 * 1000);
      const existingRecentOpen = await (this.prisma as any).upward_alliance_share_event
        .findFirst({
          where: {
            collectionId: collection.id,
            eventType: 'LINK_OPENED',
            viewerProfileId: viewerProfile?.id ?? null,
            createdAt: { gte: cooldownSince },
          },
          select: { id: true },
        })
        .catch(() => null);

      if (!existingRecentOpen) {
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
      }
    }

    const activeListings = collection.items
      .map((item: any) => item.listing)
      .filter((l: any) => l && !l.isSourceDeleted);

    // Fetch owner profiles (+ parent agency & active qualifications) for all listings in one batch
    const ownerPmIds = Array.from(
      new Set<number>(activeListings.map((l: any) => Number(l.pmId)).filter(Boolean)),
    );
    const ownerProfiles = ownerPmIds.length
      ? await (this.prisma as any).upward_alliance_pm_profile.findMany({
          where: { pmId: { in: ownerPmIds } },
          select: {
            pmId: true,
            uuid: true,
            displayName: true,
            companyName: true,
            pmTitle: true,
            avatarUrl: true,
            verificationStatus: true,
            parentProfileId: true,
            subAgentStatus: true,
            pm: {
              select: {
                allianceQualifications: {
                  include: { qualification: true },
                },
              },
            },
            parentProfile: {
              select: {
                displayName: true,
                companyName: true,
                pm: {
                  select: {
                    allianceQualifications: {
                      include: { qualification: true },
                    },
                  },
                },
              },
            },
          },
        })
      : [];
    const ownerProfileMap = new Map<number, any>(
      ownerProfiles.map((p: any) => [p.pmId, p]),
    );

    // Determine agency pool for viewer (PM share) or creator (TENANT share)
    const viewerAgencyTeamPmIds =
      collection.audience === 'PM' && viewerPmId
        ? await getAgencyTeamPmIdsForSubAgent(this.prisma, viewerPmId)
        : [];
    const creatorAgencyTeamPmIds =
      collection.audience === 'TENANT' && collection.creatorProfile?.pmId
        ? await getAgencyTeamPmIdsForSubAgent(this.prisma, collection.creatorProfile.pmId)
        : [];

    // Look up auto-generated referral tokens for TENANT shares
    const referralMap = new Map<number, string>();
    if (collection.audience === 'TENANT' && activeListings.length > 0) {
      const referrals = await (this.prisma as any).upward_alliance_referral.findMany({
        where: {
          clientIdentityKey: {
            in: activeListings.map((l: any) => `share:${collection.token}:${l.id}`),
          },
        },
        select: { listingId: true, shareToken: true },
      });
      for (const r of referrals) {
        referralMap.set(r.listingId, r.shareToken);
      }
    }

    const enrichedListings = await Promise.all(
      activeListings.map(async (listing: any) => {
        const rawMedia = listing.media || [];
        const signedMedia = this.s3Service
          ? await Promise.all(
              rawMedia.map(async (m: any) => ({
                ...m,
                publicUrl: await this.s3Service!.getDownloadUrl(m.storageKey || m.publicUrl),
              })),
            )
          : rawMedia;

        const sortedMedia = [...signedMedia].sort(
          (a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
        );
        const primary = sortedMedia[0] || null;
        const primaryMedia = primary
          ? {
              uuid: primary.uuid,
              publicUrl: primary.publicUrl,
              mimeType: primary.mimeType,
              sortOrder: primary.sortOrder ?? 0,
            }
          : null;

        const ownerProfile = ownerProfileMap.get(listing.pmId);
        const isSubAgentOwner = Boolean(
          ownerProfile?.parentProfileId &&
            ownerProfile?.subAgentStatus === 'APPROVED' &&
            ownerProfile?.parentProfile,
        );
        const agencyName =
          ownerProfile?.parentProfile?.companyName ||
          ownerProfile?.parentProfile?.displayName ||
          null;
        const baseName =
          ownerProfile?.companyName || ownerProfile?.displayName || 'Verified Manager';
        const displayName =
          isSubAgentOwner && agencyName ? `${baseName} via ${agencyName}` : baseName;

        const rawOwnQuals = ownerProfile?.pm?.allianceQualifications || [];
        const rawParentQuals = isSubAgentOwner
          ? ownerProfile?.parentProfile?.pm?.allianceQualifications || []
          : [];
        const mergedQualifications = [...rawOwnQuals, ...rawParentQuals]
          .map((q: any) => q?.qualification)
          .filter((q: any) => q && q.isActive)
          .map((q: any) => ({
            id: q.id,
            label: q.name || q.label || q.slug,
            code: q.slug || q.code || q.name,
          }))
          .filter(
            (q: any, idx: number, arr: any[]) =>
              arr.findIndex((x: any) => x.id === q.id || x.label === q.label) === idx,
          );

        let viewerRoleForListing: 'SUB_AGENT' | 'EXTERNAL_AGENT' | 'OWNER' = 'EXTERNAL_AGENT';
        if (collection.audience === 'PM' && viewerPmId) {
          if (listing.pmId === viewerPmId) {
            viewerRoleForListing = 'OWNER';
          } else if (viewerAgencyTeamPmIds.includes(listing.pmId)) {
            viewerRoleForListing = 'SUB_AGENT';
          }
        } else if (collection.audience === 'TENANT' && collection.creatorProfile?.pmId) {
          if (listing.pmId === collection.creatorProfile.pmId) {
            viewerRoleForListing = 'OWNER';
          } else if (creatorAgencyTeamPmIds.includes(listing.pmId)) {
            viewerRoleForListing = 'SUB_AGENT';
          }
        }

        const priceNum = Number(listing.price || 0);
        const subFee = Number(listing.subAgentCommissionRate ?? 0);
        const coBrokerFee = Number(listing.coBrokerCommissionRate ?? 0);
        const applicableFee =
          viewerRoleForListing === 'OWNER'
            ? 0
            : viewerRoleForListing === 'SUB_AGENT'
              ? subFee
              : coBrokerFee;
        const includeInTotal = Boolean(listing.includeCommissionInTotal ?? true);
        const totalPackageAmount =
          applicableFee > 0 && includeInTotal ? priceNum + applicableFee : priceNum;

        return {
          ...listing,
          price: priceNum,
          media: sortedMedia,
          primaryMedia,
          mediaCount: sortedMedia.length,
          viewerRoleForListing,
          applicableCommissionFee: applicableFee,
          totalPackageAmount,
          referralShareToken: referralMap.get(listing.id) ?? null,
          pm: ownerProfile
            ? {
                displayName,
                companyName: ownerProfile.companyName || agencyName || null,
                pmTitle: ownerProfile.pmTitle || (isSubAgentOwner ? 'Agency Sub-Agent' : null),
                avatarUrl: ownerProfile.avatarUrl || null,
                qualifications: mergedQualifications,
              }
            : null,
        };
      }),
    );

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
      listings: enrichedListings,
    };
  }
}
