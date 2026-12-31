import {
  isPrincipalOfListingOwner,
  resolveAlliancePublishPolicy,
} from '@application/alliance/utils/alliance-actor-policy';
import { GetPmAllianceProfileUseCase } from '@application/alliance/use-cases/get-pm-alliance-profile.use-case';
import { autoGenerateStage1OfferIfConfigured } from '@application/alliance/utils/alliance-stage1-offer.util';
import { GetPublicAllianceListingDetailUseCase } from '@application/alliance/use-cases/get-public-alliance-listing-detail.use-case';

describe('Alliance Phase 2 Revamp', () => {
  describe('Verified sub-agent independent publishing', () => {
    it('allows VERIFIED sub-agents to publish under their own entity without Principal lock', async () => {
      const mockPrisma: any = {
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 22,
            pmId: 202,
            isEnabled: true,
            source: 'ALLIANCE_DIRECT',
            verificationStatus: 'VERIFIED',
            parentProfileId: 10,
            subAgentStatus: 'APPROVED',
            parentProfile: {
              id: 10,
              pmId: 101,
              source: 'UPWARD_PM',
              displayName: 'Principal PM',
              companyName: 'Prime Estates',
            },
          }),
        },
        upward_settlement_account: {
          findFirst: jest.fn().mockResolvedValue({ id: 999 }),
        },
      };

      const policy = await resolveAlliancePublishPolicy(mockPrisma, 202);
      expect(policy.isVerifiedPrincipal).toBe(true);
      expect(policy.isSupervisedSubAgent).toBe(false);
      expect(policy.isApprovedSubAgent).toBe(true);
      expect(policy.canPublishIndependently).toBe(true);
      expect(policy.lockedSettlementAccountId).toBe(999);
      expect(policy.linkedPrincipalPmId).toBe(101);

      const isOverride = await isPrincipalOfListingOwner(mockPrisma, 101, 202);
      expect(isOverride).toBe(false);
    });

    it('treats any Principal-approved sub-agent as verified with optional Principal publishing', async () => {
      const mockPrisma: any = {
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            id: 23,
            pmId: 203,
            isEnabled: true,
            source: 'ALLIANCE_DIRECT',
            verificationStatus: 'UNVERIFIED',
            parentProfileId: 10,
            subAgentStatus: 'APPROVED',
            parentProfile: {
              id: 10,
              pmId: 101,
              source: 'UPWARD_PM',
              displayName: 'Principal PM',
              companyName: 'Prime Estates',
            },
          }),
        },
        upward_settlement_account: {
          findFirst: jest.fn().mockResolvedValue({ id: 777 }),
        },
      };

      const policy = await resolveAlliancePublishPolicy(mockPrisma, 203);
      expect(policy.isVerifiedPrincipal).toBe(true);
      expect(policy.isSupervisedSubAgent).toBe(false);
      expect(policy.isApprovedSubAgent).toBe(true);
      expect(policy.canPublishIndependently).toBe(true);
      expect(policy.lockedSettlementAccountId).toBe(777);
      expect(policy.principalPmId).toBe(101);

      const isOverride = await isPrincipalOfListingOwner(mockPrisma, 101, 203);
      expect(isOverride).toBe(false);
    });
  });

  describe('GetPmAllianceProfileUseCase (Lite vs. Full workspaceMode)', () => {
    const buildProfileUc = (profileOverrides: any) => {
      const profileRepo: any = {
        ensureProfile: jest.fn().mockResolvedValue({
          id: 1,
          uuid: 'prof-1',
          pmId: 10,
          source: 'ALLIANCE_DIRECT',
          isEnabled: false,
          verificationStatus: 'UNVERIFIED',
          parentProfileId: null,
          subAgentStatus: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...profileOverrides,
        }),
      };
      const pmQualRepo: any = { findByPmId: jest.fn().mockResolvedValue([]) };
      const pmRepo: any = {
        findById: jest.fn().mockResolvedValue({
          id: 10,
          firstName: 'Ada',
          lastName: 'Agent',
          email: 'ada@example.com',
        }),
      };
      const settlementRepo: any = { findByPmId: jest.fn().mockResolvedValue([]) };
      const prisma: any = {
        upward_property_manager: {
          findUnique: jest.fn().mockResolvedValue({ uuid: 'pm-uuid-10' }),
        },
        upward_subscription: { findUnique: jest.fn().mockResolvedValue(null) },
        upward_alliance_pm_profile: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      return new GetPmAllianceProfileUseCase(
        profileRepo,
        pmQualRepo,
        pmRepo,
        settlementRepo,
        prisma,
      );
    };

    it('returns LITE workspaceMode for unverified independent agents', async () => {
      const uc = buildProfileUc({
        source: 'ALLIANCE_DIRECT',
        isEnabled: false,
        verificationStatus: 'UNVERIFIED',
      });
      const res = await uc.execute(10);
      expect(res.workspaceMode).toBe('LITE');
      expect(res.canPublishListings).toBe(false);
    });

    it('returns FULL workspaceMode for verified agents and enabled Upward PMs', async () => {
      const ucVerified = buildProfileUc({
        source: 'ALLIANCE_DIRECT',
        isEnabled: true,
        verificationStatus: 'VERIFIED',
      });
      const resVerified = await ucVerified.execute(10);
      expect(resVerified.workspaceMode).toBe('FULL');
      expect(resVerified.canPublishListings).toBe(true);

      const ucPm = buildProfileUc({
        source: 'UPWARD_PM',
        isEnabled: true,
      });
      const resPm = await ucPm.execute(10);
      expect(resPm.workspaceMode).toBe('FULL');
      expect(resPm.canPublishListings).toBe(true);
    });
  });

  describe('autoGenerateStage1OfferIfConfigured', () => {
    it('auto-creates a SENT Stage-1 offer with embedded commission and advances stage to APPLICATION', async () => {
      let createdOfferData: any = null;
      const referralUpdate = jest.fn().mockResolvedValue({});
      const mockPrisma: any = {
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 55,
            status: 'ACTIVE',
            stage: 'INTERESTED',
            referringPmId: 20,
            offers: [],
            listing: {
              id: 7,
              pmId: 10,
              title: '3 Bed Victoria Island',
              price: 4_000_000,
              currency: 'NGN',
              packageFees: [
                { label: 'Service Charge', category: 'SERVICE_CHARGE', amount: 500_000 },
                { label: 'Caution Fee', category: 'CAUTION', amount: 300_000 },
              ],
              documentTemplateId: 12,
              coBrokerCommissionType: 'FIXED',
              coBrokerCommissionRate: 250_000,
              subAgentCommissionRate: 150_000,
            },
          }),
          update: referralUpdate,
        },
        upward_alliance_offer: {
          create: jest.fn().mockImplementation(async ({ data }: any) => {
            createdOfferData = data;
            return { uuid: 'offer-stage1', totalPackageAmount: data.totalPackageAmount };
          }),
        },
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            parentProfileId: null,
            subAgentStatus: null,
            verificationStatus: 'VERIFIED',
            parentProfile: null,
          }),
        },
        upward_pm_document_template: {
          findFirst: jest.fn().mockResolvedValue({
            name: 'Standard Tenancy Agreement',
            content: 'Tenancy agreement body text',
          }),
        },
        $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
      };

      const result = await autoGenerateStage1OfferIfConfigured(mockPrisma, 55);
      expect(result).toMatchObject({ uuid: 'offer-stage1', totalPackageAmount: 4_800_000 });
      expect(createdOfferData.commissionAmount).toBe(250_000);
      expect(createdOfferData.totalPackageAmount).toBe(4_800_000);
      expect(createdOfferData.contractTitle).toBe('Standard Tenancy Agreement');
      const categories = createdOfferData.items.create.map((i: any) => i.category);
      expect(categories).not.toContain('COMMISSION');
      expect(createdOfferData.status).toBe('PENDING_APPROVAL');
      expect(referralUpdate).not.toHaveBeenCalled();
    });

    it('is a safe no-op when listing has no upfront fees/template or already has an active offer', async () => {
      const mockPrisma: any = {
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 56,
            status: 'ACTIVE',
            stage: 'INTERESTED',
            offers: [],
            listing: {
              id: 8,
              pmId: 10,
              price: 1_000_000,
              packageFees: [],
              documentTemplateId: null,
            },
          }),
        },
        upward_alliance_offer: { create: jest.fn() },
      };

      expect(await autoGenerateStage1OfferIfConfigured(mockPrisma, 56)).toBeNull();
      expect(mockPrisma.upward_alliance_offer.create).not.toHaveBeenCalled();

      mockPrisma.upward_alliance_referral.findUnique.mockResolvedValueOnce({
        id: 57,
        status: 'ACTIVE',
        stage: 'APPLICATION',
        offers: [{ id: 1 }],
        listing: {
          id: 8,
          pmId: 10,
          price: 1_000_000,
          packageFees: [{ label: 'Service Charge', category: 'SERVICE_CHARGE', amount: 100_000 }],
          documentTemplateId: 12,
        },
      });
      expect(await autoGenerateStage1OfferIfConfigured(mockPrisma, 57)).toBeNull();
    });
  });

  describe('GetPublicAllianceListingDetailUseCase (upfront package & contract preview)', () => {
    it('returns packageFees, totalPackageAmount, and contractPreview excerpt', async () => {
      const listingRepo: any = {
        findPublicByUuid: jest.fn().mockResolvedValue({
          id: 1,
          uuid: 'lst-1',
          pmId: 10,
          title: '2 Bed Yaba',
          intent: 'RENT',
          targetType: 'UNIT',
          price: 2_000_000,
          currency: 'NGN',
          packageFees: [{ label: 'Service Charge', category: 'SERVICE_CHARGE', amount: 250_000 }],
          documentTemplateId: 5,
          media: [],
          pm: { uuid: 'pm-1', name: 'Prime PM', qualifications: [] },
        }),
      };
      const ratingRepo: any = {
        getRatingSummaryForSubject: jest.fn().mockResolvedValue({ averageScore: 4.8, totalRatings: 3 }),
      };
      const s3Service: any = { getDownloadUrl: jest.fn() };
      const referralRepo: any = {};
      const prisma: any = {
        upward_pm_document_template: {
          findUnique: jest.fn().mockResolvedValue({
            name: 'Residential Tenancy Agreement',
            content: '<p>This tenancy agreement governs the lease terms.</p>',
          }),
        },
      };

      const uc = new GetPublicAllianceListingDetailUseCase(
        listingRepo,
        ratingRepo,
        s3Service,
        referralRepo,
        prisma,
      );
      const detail = await uc.execute('lst-1');
      expect(detail.packageFees).toEqual([
        { label: 'Service Charge', category: 'SERVICE_CHARGE', amount: 250_000 },
      ]);
      expect(detail.totalPackageAmount).toBe(2_250_000);
      expect(detail.contractPreview).toEqual({
        title: 'Residential Tenancy Agreement',
        previewUrl: null,
        excerpt: 'This tenancy agreement governs the lease terms.',
      });
    });
  });
});
