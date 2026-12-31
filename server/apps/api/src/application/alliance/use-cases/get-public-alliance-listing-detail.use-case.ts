import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_RATING_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceListingRepository,
  IAllianceRatingRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import {
  PublicAllianceListingDetailDto,
  PublicPmProfileDto,
} from '../dtos/alliance-public-marketplace.dto';
import { getAgencyTeamPmIdsForSubAgent } from '../utils/alliance-actor-policy';
import { sanitizePackageFees } from '../utils/alliance-stage1-offer.util';
import {
  isBinaryS3DocumentKey,
  isS3HtmlTemplateKey,
  stripHtmlToExcerpt,
} from '../utils/alliance-contract-template.util';
import {
  getConfirmedShortletDateRanges,
  sanitizeShortletConfigOrNull,
} from '../utils/alliance-shortlet.util';

@Injectable()
export class GetPublicAllianceListingDetailUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_RATING_REPOSITORY)
    private readonly ratingRepo: IAllianceRatingRepository,
    private readonly s3Service: S3Service,
    @Optional()
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo?: IAllianceReferralRepository,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  async execute(listingUuid: string, referralToken?: string): Promise<PublicAllianceListingDetailDto> {
    let listing = await this.listingRepo.findPublicByUuid(listingUuid);
    let referringPm: PublicPmProfileDto | null = null;
    const trimmedRef = referralToken?.trim() || '';

    // Support 1-click open agent referral tokens (`agt_<agentProfileUuid>`)
    if (trimmedRef.startsWith('agt_') && this.prisma) {
      const agentProfileUuid = trimmedRef.slice(4).trim();
      if (agentProfileUuid) {
        const agentProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
          where: { uuid: agentProfileUuid },
          select: {
            id: true,
            pmId: true,
            displayName: true,
            companyName: true,
            pmTitle: true,
            bio: true,
            pm: {
              select: {
                uuid: true,
                firstName: true,
                lastName: true,
                businessName: true,
                allianceQualifications: {
                  include: { qualification: true },
                },
              },
            },
          },
        });

        if (agentProfile) {
          // If the listing is PRIVATE, allow viewing only if the agent is eligible to refer it
          if (!listing) {
            const candidate = await this.listingRepo.findPublicByUuid(listingUuid, true);
            if (candidate) {
              let eligible = candidate.pmId === agentProfile.pmId;
              if (!eligible) {
                const teamIds = await getAgencyTeamPmIdsForSubAgent(this.prisma, agentProfile.pmId);
                eligible = teamIds.includes(candidate.pmId);
              }
              if (!eligible) {
                const sharedAccess = await (this.prisma as any).upward_alliance_share_collection_item.findFirst({
                  where: {
                    listingId: candidate.id,
                    collection: {
                      audience: 'PM',
                      isActive: true,
                      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                      events: { some: { viewerProfileId: agentProfile.id } },
                    },
                  },
                  select: { id: true },
                });
                eligible = Boolean(sharedAccess);
              }
              if (eligible) {
                listing = candidate;
              }
            }
          }

          const quals = ((agentProfile.pm as any)?.allianceQualifications || [])
            .filter((q: any) => q?.qualification?.isActive)
            .map((q: any) => ({
              code: q.qualification?.slug || '',
              title: q.qualification?.name || '',
              category: q.qualification?.description || '',
              badgeIcon: null,
            }));

          referringPm = {
            uuid: agentProfile.pm?.uuid || '',
            displayName:
              agentProfile.companyName ||
              agentProfile.displayName ||
              'Alliance Partner',
            companyName: agentProfile.companyName || null,
            pmTitle: agentProfile.pmTitle || null,
            bio: agentProfile.bio || null,
            qualifications: quals,
          };
        }
      }
    }

    // Allow viewing a PRIVATE or ARCHIVED listing if the client arrived via a valid referral/deal token
    if (!listing && trimmedRef && !trimmedRef.startsWith('agt_') && this.referralRepo) {
      const referral = await this.referralRepo.findByShareToken(trimmedRef);
      if (referral && referral.listing?.uuid === listingUuid) {
        listing = await this.listingRepo.findPublicByUuid(listingUuid, true, true);
      }
    }

    if (!listing) {
      throw new NotFoundException('Alliance listing not found or is no longer available');
    }

    let ratingSummary = { averageScore: 0, totalRatings: 0 };
    if (listing.pmId) {
      try {
        const sum = await this.ratingRepo.getRatingSummaryForSubject('PM', listing.pmId);
        ratingSummary = { averageScore: sum.averageScore, totalRatings: sum.totalRatings };
      } catch {
        ratingSummary = { averageScore: 0, totalRatings: 0 };
      }
    }

    const sortedMedia = (listing.media || []).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
    );

    const pmQualifications = ((listing.pm as any)?.qualifications || []).map((q: any) => ({
      code: q.qualification?.slug || q.code || '',
      title: q.qualification?.name || q.title || '',
      category: q.qualification?.description || q.category || '',
      badgeIcon: q.badgeIcon || null,
    }));

    const normalizedShortletConfig = sanitizeShortletConfigOrNull(
      listing.intent,
      listing.shortletConfig,
    );
    const photoLabels = normalizedShortletConfig?.photoLabels || {};

    const signedMedia = await Promise.all(
      sortedMedia.map(async (m) => ({
        uuid: m.uuid,
        publicUrl: await this.s3Service.getDownloadUrl(m.storageKey || m.publicUrl),
        mimeType: m.mimeType,
        sortOrder: m.sortOrder ?? 0,
        label: photoLabels[m.uuid] || (m.storageKey ? photoLabels[m.storageKey] : undefined) || null,
      })),
    );

    const primaryMedia = signedMedia[0] || null;
    const packageFees = sanitizePackageFees(listing.packageFees);
    const totalPackageAmount =
      Math.max(0, Math.round(Number(listing.price || 0))) +
      packageFees.reduce((sum, f) => sum + f.amount, 0);

    let contractPreview: {
      title: string;
      previewUrl?: string | null;
      excerpt?: string | null;
    } | null = null;
    if (listing.documentTemplateId && this.prisma) {
      try {
        const tpl = await (this.prisma as any).upward_pm_document_template.findUnique({
          where: { id: listing.documentTemplateId },
          select: { name: true, content: true },
        });
        if (tpl) {
          const content = String(tpl.content || '').trim();
          if (isS3HtmlTemplateKey(content)) {
            const html = await this.s3Service.getFileContent(content).catch(() => '');
            const excerpt = stripHtmlToExcerpt(html, 600) || null;
            if (excerpt) {
              contractPreview = { title: tpl.name, previewUrl: null, excerpt };
            } else {
              const previewUrl = await this.s3Service
                .getDownloadUrl(content)
                .catch(() => null);
              contractPreview = { title: tpl.name, previewUrl, excerpt: null };
            }
          } else if (isBinaryS3DocumentKey(content)) {
            const previewUrl = await this.s3Service
              .getDownloadUrl(content)
              .catch(() => null);
            contractPreview = { title: tpl.name, previewUrl, excerpt: null };
          } else {
            contractPreview = {
              title: tpl.name,
              previewUrl: null,
              excerpt: stripHtmlToExcerpt(content, 600) || null,
            };
          }
        }
      } catch {
        contractPreview = null;
      }
    }

    const bookedDateRanges =
      listing.intent === 'SHORTLET' && this.prisma
        ? await getConfirmedShortletDateRanges(
            this.prisma,
            listing.id,
            undefined,
            normalizedShortletConfig,
          )
        : undefined;

    return {
      uuid: listing.uuid,
      title: listing.title,
      description: listing.description,
      intent: listing.intent,
      shortletConfig: normalizedShortletConfig,
      titleDocumentType: listing.titleDocumentType ?? null,
      bookedDateRanges,
      targetType: listing.targetType,
      price: listing.price,
      currency: listing.currency || 'NGN',
      coBrokerCommissionType: listing.coBrokerCommissionType ?? 'FIXED',
      coBrokerCommissionRate: listing.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: listing.subAgentCommissionRate ?? null,
      includeCommissionInTotal: false,
      packageFees,
      totalPackageAmount,
      contractPreview,
      propertyType: listing.propertyType,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      address: listing.address,
      city: listing.city,
      state: listing.state,
      country: listing.country || 'Nigeria',
      primaryMedia,
      mediaCount: sortedMedia.length,
      media: signedMedia,
      unitName: listing.targetUnit?.unitName || null,
      propertyName: listing.targetProperty?.name || listing.targetUnit?.property?.name || null,
      pm: {
        uuid: listing.pm?.uuid || '',
        displayName: listing.pm?.companyName || listing.pm?.name || 'Property Manager',
        companyName: listing.pm?.companyName,
        pmTitle: listing.pm?.allianceProfile?.pmTitle || null,
        bio: listing.pm?.allianceProfile?.bio || null,
        qualifications: pmQualifications,
      },
      referringPm,
      ratingSummary,
      publishedAt: listing.publishedAt,
    };
  }
}
