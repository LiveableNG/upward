/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';
import { getAllianceAppBaseUrl } from './issue-upward-pm-alliance-sso-token.use-case';

@Injectable()
export class GetPrincipalTeamOverviewUseCase {
  constructor(private readonly prisma: PrismaService) {}

  private buildSlug(name: string, id: number): string {
    const base = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `${base || 'agent'}-${id}`;
  }

  async execute(actor: PmActorContext) {
    let profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
      include: {
        parentProfile: {
          select: {
            id: true,
            uuid: true,
            pmId: true,
            displayName: true,
            companyName: true,
            pmTitle: true,
            principalSlug: true,
            verificationStatus: true,
          },
        },
        subAgents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            uuid: true,
            pmId: true,
            displayName: true,
            email: true,
            phone: true,
            companyName: true,
            subAgentStatus: true,
            verificationStatus: true,
            createdAt: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    const isSubAgent = Boolean(profile.parentProfileId);
    const isVerifiedPrincipal =
      !isSubAgent &&
      Boolean(profile.isEnabled) &&
      (profile.verificationStatus === 'VERIFIED' ||
        profile.source === 'UPWARD_PM' ||
        profile.source === 'GOOD_TENANTS');

    // Auto-assign a clean invite slug for eligible Principals
    if (isVerifiedPrincipal && !profile.principalSlug) {
      const slug = this.buildSlug(
        profile.companyName || profile.displayName || 'principal',
        profile.id,
      );
      profile = await (this.prisma as any).upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: { principalSlug: slug },
        include: {
          parentProfile: {
            select: {
              id: true,
              uuid: true,
              pmId: true,
              displayName: true,
              companyName: true,
              pmTitle: true,
              principalSlug: true,
              verificationStatus: true,
            },
          },
          subAgents: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              uuid: true,
              pmId: true,
              displayName: true,
              email: true,
              phone: true,
              companyName: true,
              subAgentStatus: true,
              verificationStatus: true,
              createdAt: true,
            },
          },
        },
      });
    }

    // Sub-agent view: automatically surface all published listings from their agency pool
    // (their Principal + any approved sibling sub-agents under the same Principal)
    let principalListings: any[] = [];
    if (isSubAgent && profile.subAgentStatus === 'APPROVED' && profile.parentProfile?.pmId) {
      const agencyTeamPmIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, actor.ownerPmId);
      if (agencyTeamPmIds.length > 0) {
        principalListings = await (this.prisma as any).upward_alliance_listing.findMany({
          where: {
            pmId: { in: agencyTeamPmIds },
            status: 'PUBLISHED',
            isSourceDeleted: false,
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            media: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        });
      }
    }

    // Principal view: surface sub-agent listings where shareWithParent = true
    let subAgentSharedListings: any[] = [];
    if (!isSubAgent && profile.subAgents?.length > 0) {
      const approvedSubAgentPmIds = profile.subAgents
        .filter((s: any) => s.subAgentStatus === 'APPROVED')
        .map((s: any) => s.pmId);

      if (approvedSubAgentPmIds.length > 0) {
        subAgentSharedListings = await (this.prisma as any).upward_alliance_listing.findMany({
          where: {
            pmId: { in: approvedSubAgentPmIds },
            shareWithParent: true,
            status: { in: ['PUBLISHED', 'DRAFT'] },
            isSourceDeleted: false,
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            media: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        });
      }
    }

    return {
      role: isSubAgent ? 'SUB_AGENT' : isVerifiedPrincipal ? 'PRINCIPAL' : 'UNVERIFIED',
      principalSlug: profile.principalSlug ?? null,
      inviteUrl: profile.principalSlug
        ? `${getAllianceAppBaseUrl()}/join/${profile.principalSlug}`
        : null,
      subAgentStatus: profile.subAgentStatus ?? null,
      parentProfile: profile.parentProfile ?? null,
      subAgents: profile.subAgents || [],
      principalListings,
      subAgentSharedListings,
    };
  }
}
