import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { GetPublicAllianceListingsUseCase } from '@application/alliance/use-cases/get-public-alliance-listings.use-case';
import { GetPublicAllianceListingDetailUseCase } from '@application/alliance/use-cases/get-public-alliance-listing-detail.use-case';
import { ResolvePublicAllianceReferralUseCase } from '@application/alliance/use-cases/resolve-public-alliance-referral.use-case';
import { SubmitAllianceInquiryUseCase } from '@application/alliance/use-cases/submit-alliance-inquiry.use-case';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  ALLIANCE_RATING_REPOSITORY,
} from '@domains/alliance/alliance.repository.interface';
import { ActivityLogService } from '@shared/application/activity-log.service';
import { NotificationService } from '@shared/infrastructure/common/notification.service';
import { S3Service } from '@shared/infrastructure/common/s3/s3.service';

describe('Alliance Public Marketplace & Client Integration Use Cases (Stage 4)', () => {
  let getPublicListingsUc: GetPublicAllianceListingsUseCase;
  let getPublicListingDetailUc: GetPublicAllianceListingDetailUseCase;
  let resolveReferralUc: ResolvePublicAllianceReferralUseCase;
  let submitInquiryUc: SubmitAllianceInquiryUseCase;

  const mockS3Service = {
    getDownloadUrl: jest.fn().mockImplementation((url: string) => Promise.resolve(url)),
    getUploadUrl: jest.fn().mockResolvedValue('https://s3.signed-upload-url.com'),
    uploadBuffer: jest.fn().mockResolvedValue('https://s3.signed-upload-url.com'),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };

  const mockListingRepo = {
    findPublicMarketplaceListings: jest.fn(),
    findPublicByUuid: jest.fn(),
  };

  const mockReferralRepo = {
    findByShareToken: jest.fn(),
    findActiveReferral: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };

  const mockRatingRepo = {
    getRatingSummaryForSubject: jest.fn(),
  };

  const mockActivityLogService = {
    log: jest.fn().mockResolvedValue({}),
  };

  const mockNotificationService = {
    notifyUser: jest.fn().mockResolvedValue({}),
  };

  const mockSampleListing: any = {
    id: 10,
    uuid: 'listing-uuid-1',
    pmId: 100,
    title: 'Luxury 3-Bedroom Apartment',
    description: 'Beautiful spacious apartment in Ikoyi',
    intent: 'RENT',
    targetType: 'PROPERTY',
    price: 3500000,
    currency: 'NGN',
    propertyType: 'Flat / Apartment',
    bedrooms: 3,
    bathrooms: 3,
    address: '10 Queens Drive',
    city: 'Ikoyi',
    state: 'Lagos',
    country: 'Nigeria',
    status: 'PUBLISHED',
    visibility: 'ALLIANCE',
    isSourceDeleted: false,
    publishedAt: new Date('2026-09-01'),
    media: [
      {
        id: 1,
        uuid: 'media-uuid-1',
        publicUrl: 'https://s3.example.com/photo1.jpg',
        mimeType: 'image/jpeg',
        sortOrder: 0,
      },
      {
        id: 2,
        uuid: 'media-uuid-2',
        publicUrl: 'https://s3.example.com/photo2.jpg',
        mimeType: 'image/jpeg',
        sortOrder: 1,
      },
    ],
    pm: {
      id: 100,
      uuid: 'pm-uuid-100',
      name: 'Prime PM Ltd',
      companyName: 'Prime Property Managers',
      allianceProfile: {
        pmTitle: 'Senior Partner',
        bio: 'Over 10 years of property management experience in Lagos.',
        isEnabled: true,
      },
      qualifications: [
        {
          qualification: {
            slug: 'rics-certified',
            name: 'RICS Certified',
            description: 'Chartered Valuation & Property Management',
          },
        },
      ],
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetPublicAllianceListingsUseCase,
        GetPublicAllianceListingDetailUseCase,
        ResolvePublicAllianceReferralUseCase,
        SubmitAllianceInquiryUseCase,
        { provide: ALLIANCE_LISTING_REPOSITORY, useValue: mockListingRepo },
        { provide: ALLIANCE_REFERRAL_REPOSITORY, useValue: mockReferralRepo },
        { provide: ALLIANCE_RATING_REPOSITORY, useValue: mockRatingRepo },
        { provide: ActivityLogService, useValue: mockActivityLogService },
        { provide: NotificationService, useValue: mockNotificationService },
        { provide: S3Service, useValue: mockS3Service },
      ],
    }).compile();

    getPublicListingsUc = module.get<GetPublicAllianceListingsUseCase>(GetPublicAllianceListingsUseCase);
    getPublicListingDetailUc = module.get<GetPublicAllianceListingDetailUseCase>(GetPublicAllianceListingDetailUseCase);
    resolveReferralUc = module.get<ResolvePublicAllianceReferralUseCase>(ResolvePublicAllianceReferralUseCase);
    submitInquiryUc = module.get<SubmitAllianceInquiryUseCase>(SubmitAllianceInquiryUseCase);
  });

  describe('GetPublicAllianceListingsUseCase', () => {
    it('should return paginated public listing cards with public-safe fields', async () => {
      mockListingRepo.findPublicMarketplaceListings.mockResolvedValue({
        items: [mockSampleListing],
        total: 1,
      });
      mockRatingRepo.getRatingSummaryForSubject.mockResolvedValue({
        averageScore: 4.8,
        totalRatings: 12,
      });

      const result = await getPublicListingsUc.execute({
        intent: 'RENT',
        city: 'Ikoyi',
        page: 1,
        limit: 20,
      });

      expect(result.items).toHaveLength(1);
      const card = result.items[0]!;
      expect(card.uuid).toBe('listing-uuid-1');
      expect(card.title).toBe('Luxury 3-Bedroom Apartment');
      expect(card.price).toBe(3500000);
      expect(card.primaryMedia?.publicUrl).toBe('https://s3.example.com/photo1.jpg');
      expect(card.pm.displayName).toBe('Prime Property Managers');
      expect(card.pm.qualifications[0]?.code).toBe('rics-certified');
      expect(card.ratingSummary?.averageScore).toBe(4.8);
      // Verify internal IDs are not leaked
      expect((card as any).id).toBeUndefined();
      expect((card as any).pmId).toBeUndefined();
    });
  });

  describe('GetPublicAllianceListingDetailUseCase', () => {
    it('should return full public listing detail with gallery and PM info', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      mockRatingRepo.getRatingSummaryForSubject.mockResolvedValue({
        averageScore: 4.8,
        totalRatings: 12,
      });

      const result = await getPublicListingDetailUc.execute('listing-uuid-1');
      expect(result.uuid).toBe('listing-uuid-1');
      expect(result.media).toHaveLength(2);
      expect(result.pm.uuid).toBe('pm-uuid-100');
    });

    it('should throw NotFoundException if listing not found or not published', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(null);
      await expect(getPublicListingDetailUc.execute('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('ResolvePublicAllianceReferralUseCase', () => {
    it('should resolve referral context by shareToken with referring PM and listing detail', async () => {
      mockReferralRepo.findByShareToken.mockResolvedValue({
        id: 50,
        uuid: 'ref-uuid-50',
        shareToken: 'tok_abc123',
        status: 'ACTIVE',
        clientName: 'Jane Doe',
        referringPmId: 200,
        listing: mockSampleListing,
        referringPm: {
          id: 200,
          uuid: 'pm-uuid-200',
          name: 'Referring Agent',
          companyName: 'Acme Realty',
          allianceProfile: { pmTitle: 'Lead Broker', isEnabled: true },
          qualifications: [],
        },
      });
      mockRatingRepo.getRatingSummaryForSubject.mockResolvedValue({
        averageScore: 5.0,
        totalRatings: 3,
      });

      const result = await resolveReferralUc.execute('tok_abc123');
      expect(result.referralUuid).toBe('ref-uuid-50');
      expect(result.clientName).toBe('Jane Doe');
      expect(result.referringPm.displayName).toBe('Acme Realty');
      expect(result.listing.title).toBe('Luxury 3-Bedroom Apartment');
    });

    it('should throw BadRequestException for empty token', async () => {
      await expect(resolveReferralUc.execute('')).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException for invalid token', async () => {
      mockReferralRepo.findByShareToken.mockResolvedValue(null);
      await expect(resolveReferralUc.execute('invalid_token')).rejects.toThrow(NotFoundException);
    });
  });

  describe('SubmitAllianceInquiryUseCase', () => {
    it('should submit client inquiry and advance referral stage to CONTACTED if NEW', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      mockReferralRepo.findByShareToken.mockResolvedValue({
        id: 50,
        uuid: 'ref-uuid-50',
        shareToken: 'tok_abc123',
        listingId: 10,
        referringPmId: 200,
        status: 'ACTIVE',
        stage: 'NEW',
      });

      const result = await submitInquiryUc.execute(
        'listing-uuid-1',
        {
          clientName: 'Jane Doe',
          clientEmail: 'jane@example.com',
          clientPhone: '+2348012345678',
          message: 'I would like to schedule a physical viewing this Saturday.',
          referralToken: 'tok_abc123',
        },
        999, // user ID
      );

      expect(result.success).toBe(true);
      expect(result.referralUuid).toBe('ref-uuid-50');
      expect(mockReferralRepo.update).toHaveBeenCalledWith(50, {
        stage: 'INTERESTED',
        matchedUserId: 999,
        notes: '[Client Inquiry]: I would like to schedule a physical viewing this Saturday.',
      });
      expect(mockActivityLogService.log).toHaveBeenCalled();
    });

    it('should reject inquiry with missing client name', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      await expect(
        submitInquiryUc.execute('listing-uuid-1', {
          clientName: '',
          clientEmail: 'jane@example.com',
          message: 'Hello',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject inquiry with missing email and phone', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      await expect(
        submitInquiryUc.execute('listing-uuid-1', {
          clientName: 'Jane',
          message: 'Hello',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should create direct lead for listing owner when inquiry is submitted without referral token', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      mockReferralRepo.findActiveReferral.mockResolvedValue(null);
      mockReferralRepo.create.mockResolvedValue({
        id: 99,
        uuid: 'direct-lead-uuid-99',
        status: 'ACTIVE',
        stage: 'CONTACTED',
      });

      const result = await submitInquiryUc.execute(
        'listing-uuid-1',
        {
          clientName: 'Direct Buyer',
          clientEmail: 'buyer@example.com',
          clientPhone: '+2348099999999',
          message: 'Interested in this property directly from marketplace.',
        },
      );

      expect(result.success).toBe(true);
      expect(result.referralUuid).toBe('direct-lead-uuid-99');
      expect(mockReferralRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          listingId: mockSampleListing.id,
          referringPmId: mockSampleListing.pmId,
          clientName: 'Direct Buyer',
          stage: 'INTERESTED',
        }),
      );
    });

    it('should resolve referringPm for open agent referral token (agt_...) on listing detail', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      mockRatingRepo.getRatingSummaryForSubject.mockResolvedValue({
        averageScore: 4.9,
        totalRatings: 4,
      });

      const mockPrisma: any = {
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 7,
            pmId: 200,
            displayName: 'Tunde Agent',
            companyName: 'Lagos Homes',
            pmTitle: 'Partner Agent',
            bio: 'Trusted agent',
            pm: { uuid: 'pm-uuid-200', allianceQualifications: [] },
          }),
        },
      };

      const ucWithPrisma = new GetPublicAllianceListingDetailUseCase(
        mockListingRepo as any,
        mockRatingRepo as any,
        mockS3Service as any,
        mockReferralRepo as any,
        mockPrisma,
      );

      const detail = await ucWithPrisma.execute('listing-uuid-1', 'agt_agent-profile-uuid');
      expect(detail.referringPm?.displayName).toBe('Lagos Homes');
      expect(detail.includeCommissionInTotal).toBe(false);
    });

    it('should auto-create attributed referral for open agent link (agt_...) and respect first-click exclusivity', async () => {
      mockListingRepo.findPublicByUuid.mockResolvedValue(mockSampleListing);
      const mockPrisma: any = {
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({ id: 7, pmId: 200 }),
        },
        upward_pm_notification: { create: jest.fn().mockResolvedValue({}) },
      };

      const ucWithPrisma = new SubmitAllianceInquiryUseCase(
        mockListingRepo as any,
        mockReferralRepo as any,
        mockNotificationService as any,
        mockActivityLogService as any,
        mockPrisma,
      );

      // Case 1: no existing active referral -> auto-creates attributed to agent 200
      mockReferralRepo.findActiveReferral.mockResolvedValueOnce(null);
      mockReferralRepo.create.mockResolvedValueOnce({
        id: 120,
        uuid: 'open-ref-uuid-120',
        status: 'ACTIVE',
        stage: 'INTERESTED',
        referringPmId: 200,
      });

      const createdRes = await ucWithPrisma.execute('listing-uuid-1', {
        clientName: 'Cold Prospect',
        clientPhone: '08022223333',
        referralToken: 'agt_agent-profile-uuid',
      });

      expect(createdRes.success).toBe(true);
      expect(createdRes.referralUuid).toBe('open-ref-uuid-120');
      expect(mockReferralRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          listingId: mockSampleListing.id,
          referringPmId: 200,
          clientNormalizedPhone: '+2348022223333',
          stage: 'INTERESTED',
        }),
      );

      // Case 2: existing active referral from agent 150 -> keeps original referring agent
      mockReferralRepo.findActiveReferral.mockResolvedValueOnce({
        id: 55,
        uuid: 'first-agent-ref-55',
        listingId: mockSampleListing.id,
        referringPmId: 150,
        stage: 'NEW',
        status: 'ACTIVE',
      });

      const existingRes = await ucWithPrisma.execute('listing-uuid-1', {
        clientName: 'Cold Prospect',
        clientPhone: '08022223333',
        referralToken: 'agt_agent-profile-uuid',
      });

      expect(existingRes.referralUuid).toBe('first-agent-ref-55');
      expect(mockReferralRepo.update).toHaveBeenCalledWith(
        55,
        expect.objectContaining({ stage: 'INTERESTED' }),
      );
    });
  });
});
