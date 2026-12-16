/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { getUpwardPayBaseUrl } from '../utils/alliance-url.util';
import { getAllianceAppBaseUrl } from './issue-upward-pm-alliance-sso-token.use-case';

@Injectable()
export class ListAllianceShareCollectionsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
    });
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Alliance is not enabled for this account');
    }

    const collections = await (this.prisma as any).upward_alliance_share_collection.findMany({
      where: { creatorProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        items: {
          include: {
            listing: {
              select: {
                uuid: true,
                title: true,
                price: true,
                currency: true,
                allowFlexibleRent: true,
                allowedPaymentPlans: true,
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        events: {
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: {
            viewerProfile: {
              select: {
                uuid: true,
                displayName: true,
                companyName: true,
                email: true,
                verificationStatus: true,
              },
            },
          },
        },
      },
    });

    const allianceBase = getAllianceAppBaseUrl();
    const payBase = getUpwardPayBaseUrl();

    return collections.map((c: any) => {
      const counts = {
        LINK_OPENED: 0,
        LISTING_VIEWED: 0,
        SAVED: 0,
        REFERRED: 0,
        INQUIRY_SUBMITTED: 0,
      };
      for (const ev of c.events || []) {
        if (ev.eventType in counts) {
          (counts as any)[ev.eventType] += 1;
        }
      }

      return {
        ...c,
        shareUrl:
          c.audience === 'PM'
            ? `${allianceBase}/shared/${c.token}`
            : `${payBase}/alliance/shared/${c.token}`,
        metrics: counts,
      };
    });
  }
}
