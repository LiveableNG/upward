import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { buildAllianceTotalPackageSplits } from '@application/alliance/utils/alliance-settlement-splits.util';
import { CreateAllianceTotalPackageOfferUseCase } from '@application/alliance/use-cases/create-alliance-total-package-offer.use-case';
import { QuickCloseAllianceListingUseCase } from '@application/alliance/use-cases/quick-close-alliance-listing.use-case';
import { PmActorContext } from '@domains/pm/types/pm-actor-context';

describe('Alliance Phase 1 Revamp', () => {
  const mockEncryption: any = {
    encrypt: jest.fn((v: string) => `enc:${v}`),
    decrypt: jest.fn((v: string) => v.replace(/^enc:/, '')),
  };

  describe('buildAllianceTotalPackageSplits (embedded commission)', () => {
    const buildTx = () => ({
      upward_pm_property: { findUnique: jest.fn().mockResolvedValue(null) },
      upward_settlement_account: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockImplementation(async ({ where }: any) => {
          if (where.pmId === 10) {
            return {
              title: 'Principal Bank',
              manualAccount: {
                id: 1,
                accountNumber: '0123456789',
                accountName: 'Principal Ltd',
                bankName: 'GTBank',
                bankCode: '058',
              },
            };
          }
          if (where.pmId === 20) {
            return {
              title: 'Agent Bank',
              manualAccount: {
                id: 2,
                accountNumber: '9876543210',
                accountName: 'Agent Co',
                bankName: 'Access Bank',
                bankCode: '044',
              },
            };
          }
          return null;
        }),
      },
      upward_manual_account: { findFirst: jest.fn().mockResolvedValue(null) },
      upward_property_manager: { findUnique: jest.fn().mockResolvedValue(null) },
      upward_pm_split_profile_item: { findMany: jest.fn().mockResolvedValue([]) },
      upward_settlement_split_rule: { findMany: jest.fn().mockResolvedValue([]) },
      upward_alliance_pm_profile: {
        findUnique: jest.fn().mockResolvedValue({ displayName: 'Agent Co' }),
      },
    });

    it('carves embedded commission out of baseRent when no COMMISSION line item exists', async () => {
      const tx = buildTx();
      const result = await buildAllianceTotalPackageSplits(tx, mockEncryption, {
        principalPmId: 10,
        referringPmId: 20,
        totalPackageAmount: 1_200_000,
        baseRent: 1_000_000,
        commissionAmount: 100_000,
        offerItems: [
          { label: 'Base Annual Rent', amount: 1_000_000, category: 'RENT' },
          { label: 'Service Charge', amount: 200_000, category: 'SERVICE_CHARGE' },
        ],
      });

      const rentSplit = result.splits.find((s) => s.lineItemName === 'Alliance Base Rent (Principal)');
      const feesSplit = result.splits.find((s) => s.lineItemName.includes('Service Charge'));
      const commSplit = result.splits.find((s) => s.lineItemName.includes('Alliance Commission'));

      expect(rentSplit?.amount).toBe(900_000);
      expect(feesSplit?.amount).toBe(200_000);
      expect(commSplit?.amount).toBe(100_000);
      expect(result.splits.reduce((s, r) => s + r.amount, 0)).toBe(1_200_000);
    });

    it('remains backwards-compatible for legacy offers with a COMMISSION line item', async () => {
      const tx = buildTx();
      const result = await buildAllianceTotalPackageSplits(tx, mockEncryption, {
        principalPmId: 10,
        referringPmId: 20,
        totalPackageAmount: 1_300_000,
        baseRent: 1_000_000,
        commissionAmount: 100_000,
        offerItems: [
          { label: 'Base Annual Rent', amount: 1_000_000, category: 'RENT' },
          { label: 'Service Charge', amount: 200_000, category: 'SERVICE_CHARGE' },
          { label: 'One-Time Agency Commission', amount: 100_000, category: 'COMMISSION' },
        ],
      });

      const rentSplit = result.splits.find((s) => s.lineItemName === 'Alliance Base Rent (Principal)');
      const feesSplit = result.splits.find((s) => s.lineItemName.includes('Service Charge'));
      const commSplit = result.splits.find((s) => s.lineItemName.includes('Alliance Commission'));

      expect(rentSplit?.amount).toBe(1_000_000);
      expect(feesSplit?.amount).toBe(200_000);
      expect(commSplit?.amount).toBe(100_000);
      expect(result.splits.reduce((s, r) => s + r.amount, 0)).toBe(1_300_000);
    });
  });

  describe('CreateAllianceTotalPackageOfferUseCase (embedded commission)', () => {
    it('excludes commission from totalPackageAmount and omits COMMISSION line item', async () => {
      let capturedCreateData: any = null;
      const mockPrisma: any = {
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 5,
            uuid: 'ref-5',
            status: 'ACTIVE',
            stage: 'INTERESTED',
            referringPmId: 20,
            matchedUserId: 99,
            clientEmail: 'tenant@example.com',
            clientName: 'Tenant One',
            listing: {
              id: 7,
              uuid: 'lst-7',
              pmId: 10,
              title: '2 Bed Lekki',
              price: 2_000_000,
              currency: 'NGN',
              targetPropertyId: null,
              targetUnitId: null,
              coBrokerCommissionType: 'FIXED',
              coBrokerCommissionRate: 150_000,
              subAgentCommissionRate: 100_000,
            },
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            isEnabled: true,
            source: 'UPWARD_PM',
            parentProfileId: null,
            subAgentStatus: null,
            verificationStatus: 'VERIFIED',
            parentProfile: null,
          }),
        },
        $transaction: jest.fn(async (cb: any) =>
          cb({
            upward_alliance_offer: {
              findMany: jest.fn().mockResolvedValue([]),
              updateMany: jest.fn().mockResolvedValue({}),
              create: jest.fn().mockImplementation(async ({ data }: any) => {
                capturedCreateData = data;
                return { id: 1, uuid: 'offer-1', ...data };
              }),
            },
            upward_payment_request: { updateMany: jest.fn().mockResolvedValue({}) },
            upward_alliance_referral: { update: jest.fn().mockResolvedValue({}) },
          }),
        ),
      };

      const uc = new CreateAllianceTotalPackageOfferUseCase(mockPrisma);
      const actor: PmActorContext = { ownerPmId: 10, isEmployee: false };
      await uc.execute(
        'ref-5',
        {
          items: [{ label: 'Service Charge', category: 'SERVICE_CHARGE', amount: 300_000 }],
          moveInDate: '2027-01-01',
          tenancyDurationMonths: 12,
        },
        actor,
      );

      expect(capturedCreateData.baseRent).toBe(2_000_000);
      expect(capturedCreateData.commissionAmount).toBe(150_000);
      expect(capturedCreateData.otherFeesTotal).toBe(300_000);
      expect(capturedCreateData.totalPackageAmount).toBe(2_300_000);
      const categories = capturedCreateData.items.create.map((i: any) => i.category);
      expect(categories).not.toContain('COMMISSION');
    });
  });

  describe('QuickCloseAllianceListingUseCase', () => {
    const ownerActor: PmActorContext = { ownerPmId: 10, isEmployee: false };
    const strangerActor: PmActorContext = { ownerPmId: 99, isEmployee: false };

    const makeDeps = (overrides?: { listingStatus?: string; activeReferral?: any }) => {
      const listing = {
        id: 10,
        uuid: 'lst-10',
        pmId: 10,
        title: 'Studio Flat',
        status: overrides?.listingStatus || 'PUBLISHED',
        price: 1_500_000,
      };
      const listingRepo: any = { findByUuid: jest.fn().mockResolvedValue(listing) };
      const profileRepo: any = {
        findByPmId: jest.fn().mockResolvedValue({ pmId: 10, isEnabled: true }),
      };
      const referralRepo: any = {
        findByUuid: jest.fn().mockResolvedValue(overrides?.activeReferral || null),
        findActiveReferral: jest.fn().mockResolvedValue(overrides?.activeReferral || null),
        create: jest.fn().mockImplementation(async (data: any) => ({
          id: 77,
          uuid: 'ref-created',
          ...data,
        })),
      };
      const userRepo: any = {
        findByEmail: jest.fn().mockResolvedValue(null),
        findByPhone: jest.fn().mockResolvedValue(null),
      };
      const convertUc: any = {
        execute: jest.fn().mockResolvedValue({ isNew: true, referral: { uuid: 'converted' } }),
      };
      return { listingRepo, profileRepo, referralRepo, userRepo, convertUc };
    };

    it('creates a direct referral for a walk-in tenant and converts it', async () => {
      const d = makeDeps();
      const uc = new QuickCloseAllianceListingUseCase(
        d.listingRepo,
        d.profileRepo,
        d.referralRepo,
        d.userRepo,
        d.convertUc,
      );

      await uc.execute(
        'lst-10',
        {
          tenantName: 'Adaeze Obi',
          tenantPhone: '08012345678',
          amountPaid: 1_500_000,
          moveInDate: '2027-01-01',
          tenancyDurationMonths: 12,
        },
        ownerActor,
      );

      expect(d.referralRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          listingId: 10,
          referringPmId: 10,
          clientName: 'Adaeze Obi',
          clientNormalizedPhone: '+2348012345678',
        }),
      );
      expect(d.convertUc.execute).toHaveBeenCalledWith(
        'ref-created',
        expect.objectContaining({
          sourceAmount: 1_500_000,
          moveInDate: '2027-01-01',
          tenancyDurationMonths: 12,
        }),
        ownerActor,
      );
    });

    it('reuses an existing active referred lead on identity match to protect agent attribution', async () => {
      const existingRef = { id: 44, uuid: 'ref-agent-44', listingId: 10, referringPmId: 20, status: 'ACTIVE' };
      const d = makeDeps({ activeReferral: existingRef });
      const uc = new QuickCloseAllianceListingUseCase(
        d.listingRepo,
        d.profileRepo,
        d.referralRepo,
        d.userRepo,
        d.convertUc,
      );

      await uc.execute(
        'lst-10',
        {
          tenantName: 'Adaeze Obi',
          tenantPhone: '08012345678',
          amountPaid: 1_500_000,
        },
        ownerActor,
      );

      expect(d.referralRepo.create).not.toHaveBeenCalled();
      expect(d.convertUc.execute).toHaveBeenCalledWith(
        'ref-agent-44',
        expect.objectContaining({ sourceAmount: 1_500_000 }),
        ownerActor,
      );
    });

    it('rejects already-archived listings and unauthorized PMs', async () => {
      const dArchived = makeDeps({ listingStatus: 'ARCHIVED' });
      const ucArchived = new QuickCloseAllianceListingUseCase(
        dArchived.listingRepo,
        dArchived.profileRepo,
        dArchived.referralRepo,
        dArchived.userRepo,
        dArchived.convertUc,
      );
      await expect(
        ucArchived.execute('lst-10', { tenantName: 'A', tenantPhone: '08011112222', amountPaid: 100 }, ownerActor),
      ).rejects.toThrow(BadRequestException);

      const dStranger = makeDeps();
      const ucStranger = new QuickCloseAllianceListingUseCase(
        dStranger.listingRepo,
        dStranger.profileRepo,
        dStranger.referralRepo,
        dStranger.userRepo,
        dStranger.convertUc,
      );
      await expect(
        ucStranger.execute('lst-10', { tenantName: 'A', tenantPhone: '08011112222', amountPaid: 100 }, strangerActor),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
