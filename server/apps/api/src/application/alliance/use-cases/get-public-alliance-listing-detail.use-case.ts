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
import { PublicAllianceListingDetailDto } from '../dtos/alliance-public-marketplace.dto';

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
  ) {}

  async execute(listingUuid: string, referralToken?: string): Promise<PublicAllianceListingDetailDto> {
    let listing = await this.listingRepo.findPublicByUuid(listingUuid);

    // Allow viewing a PRIVATE published listing if the client arrived via a valid active referral/share token
    if (!listing && referralToken && this.referralRepo) {
      const referral = await this.referralRepo.findByShareToken(referralToken.trim());
      if (referral && referral.status !== 'CLOSED' && referral.listing?.uuid === listingUuid) {
        listing = await this.listingRepo.findPublicByUuid(listingUuid, true);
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
    const primary = sortedMedia[0] || null;

    const pmQualifications = ((listing.pm as any)?.qualifications || []).map((q: any) => ({
      code: q.qualification?.slug || q.code || '',
      title: q.qualification?.name || q.title || '',
      category: q.qualification?.description || q.category || '',
      badgeIcon: q.badgeIcon || null,
    }));

    const signedMedia = await Promise.all(
      sortedMedia.map(async (m) => ({
        uuid: m.uuid,
        publicUrl: await this.s3Service.getDownloadUrl(m.storageKey || m.publicUrl),
        mimeType: m.mimeType,
        sortOrder: m.sortOrder ?? 0,
      })),
    );

    const primaryMedia = signedMedia[0] || null;

    return {
      uuid: listing.uuid,
      title: listing.title,
      description: listing.description,
      intent: listing.intent,
      targetType: listing.targetType,
      price: listing.price,
      currency: listing.currency || 'NGN',
      coBrokerCommissionType: listing.coBrokerCommissionType ?? 'FIXED',
      coBrokerCommissionRate: listing.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: listing.subAgentCommissionRate ?? null,
      includeCommissionInTotal: listing.includeCommissionInTotal !== false,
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
      ratingSummary,
      publishedAt: listing.publishedAt,
    };
  }
}
