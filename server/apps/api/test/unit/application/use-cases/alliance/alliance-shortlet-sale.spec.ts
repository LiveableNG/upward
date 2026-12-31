import { BadRequestException } from '@nestjs/common';
import {
  assertNoShortletOverlap,
  parseShortletDates,
  sanitizeShortletConfig,
} from '@application/alliance/utils/alliance-shortlet.util';
import { autoGenerateStage1OfferIfConfigured } from '@application/alliance/utils/alliance-stage1-offer.util';
import { PayAllianceOfferUseCase } from '@application/alliance/use-cases/pay-alliance-offer.use-case';

describe('Alliance Shortlet & For Sale Flows', () => {
  describe('Shortlet utilities & overlap protection', () => {
    it('parses valid check-in/check-out dates and rejects invalid order', () => {
      const parsed = parseShortletDates('2026-08-10', '2026-08-13');
      expect(parsed.nightsCount).toBe(3);
      expect(parsed.checkInDate.toISOString()).toBe('2026-08-10T00:00:00.000Z');
      expect(parsed.checkOutDate.toISOString()).toBe('2026-08-13T00:00:00.000Z');

      expect(() => parseShortletDates('2026-08-13', '2026-08-13')).toThrow(BadRequestException);
      expect(() => parseShortletDates('2026-08-14', '2026-08-13')).toThrow(BadRequestException);
    });

    it('sanitizes shortlet config defaults cleanly (Instant Book ON by default)', () => {
      const cfg = sanitizeShortletConfig({
        minNights: 0,
        maxGuests: 6,
        houseRules: '  No smoking  ',
        amenities: ['power_24_7', 'wifi', 'wifi'],
        blockedDates: [
          { startDate: '2026-08-20', endDate: '2026-08-22', note: 'WhatsApp guest' },
          { startDate: '2026-08-25', endDate: '2026-08-23' }, // invalid, stripped
        ],
      });
      expect(cfg.minNights).toBe(1);
      expect(cfg.maxGuests).toBe(6);
      expect(cfg.checkInTime).toBe('2:00 PM');
      expect(cfg.checkOutTime).toBe('12:00 PM');
      expect(cfg.houseRules).toBe('No smoking');
      expect(cfg.requireHostApproval).toBe(false);
      expect(cfg.cancellationPolicy).toBe('FLEXIBLE');
      expect(cfg.amenities).toEqual(['power_24_7', 'wifi']);
      expect(cfg.blockedDates).toHaveLength(1);
      expect(cfg.blockedDates[0]?.startDate).toBe('2026-08-20');
    });

    it('rejects dates overlapping host-blocked offline ranges', async () => {
      const mockPrisma: any = {
        upward_alliance_offer: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const cfg = {
        blockedDates: [{ id: 'blk-1', startDate: '2026-10-10', endDate: '2026-10-13' }],
      };

      await expect(
        assertNoShortletOverlap(
          mockPrisma,
          10,
          new Date('2026-10-12T00:00:00.000Z'),
          new Date('2026-10-15T00:00:00.000Z'),
          undefined,
          cfg,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assertNoShortletOverlap(
          mockPrisma,
          10,
          new Date('2026-10-13T00:00:00.000Z'),
          new Date('2026-10-15T00:00:00.000Z'),
          undefined,
          cfg,
        ),
      ).resolves.toBeUndefined();
    });

    it('auto-generates Instant Book shortlet offer with SENT status unless requireHostApproval is true', async () => {
      const buildOfferPrisma = (requireHostApproval: boolean) => {
        const createOffer = jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ uuid: 'off-ib-1', totalPackageAmount: data.totalPackageAmount, status: data.status }),
        );
        const updateRef = jest.fn().mockResolvedValue({});
        return {
          createOffer,
          prisma: {
            upward_alliance_referral: {
              findUnique: jest.fn().mockResolvedValue({
                id: 40,
                referringPmId: 101,
                status: 'ACTIVE',
                stage: 'INTERESTED',
                clientName: 'Tolu',
                clientEmail: 'tolu@example.com',
                clientPhone: '08011112222',
                offers: [],
                listing: {
                  id: 10,
                  pmId: 101,
                  intent: 'SHORTLET',
                  shortletConfig: { requireHostApproval },
                  title: 'VI Studio',
                  price: 80000,
                  currency: 'NGN',
                  packageFees: [{ label: 'Cleaning', category: 'OTHER', amount: 15000 }],
                  documentTemplateId: null,
                },
              }),
            },
            upward_alliance_pm_profile: {
              findUnique: jest.fn().mockResolvedValue({ parentProfileId: null }),
            },
            upward_alliance_offer: {},
            $transaction: jest.fn().mockImplementation(async (cb) =>
              cb({
                upward_alliance_offer: { create: createOffer },
                upward_alliance_referral: { update: updateRef },
              }),
            ),
          },
        };
      };

      const instant = buildOfferPrisma(false);
      const resInstant = await autoGenerateStage1OfferIfConfigured(instant.prisma, 40, undefined, {
        checkInDate: new Date('2026-11-01T00:00:00.000Z'),
        checkOutDate: new Date('2026-11-03T00:00:00.000Z'),
        nightsCount: 2,
        guestsCount: 2,
      });
      expect(resInstant?.status).toBe('SENT');
      expect(resInstant?.instantBook).toBe(true);
      expect(resInstant?.totalPackageAmount).toBe(175000);

      const approval = buildOfferPrisma(true);
      const resApproval = await autoGenerateStage1OfferIfConfigured(approval.prisma, 40, undefined, {
        checkInDate: new Date('2026-11-01T00:00:00.000Z'),
        checkOutDate: new Date('2026-11-03T00:00:00.000Z'),
        nightsCount: 2,
        guestsCount: 2,
      });
      expect(resApproval?.status).toBe('PENDING_APPROVAL');
      expect(resApproval?.instantBook).toBe(false);
    });

    it('rejects overlapping PAID bookings and allows back-to-back stays', async () => {
      const mockPrisma: any = {
        upward_alliance_offer: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce({
              id: 55,
              checkInDate: new Date('2026-08-10T00:00:00.000Z'),
              checkOutDate: new Date('2026-08-13T00:00:00.000Z'),
            })
            .mockResolvedValueOnce(null),
        },
      };

      await expect(
        assertNoShortletOverlap(
          mockPrisma,
          10,
          new Date('2026-08-12T00:00:00.000Z'),
          new Date('2026-08-15T00:00:00.000Z'),
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assertNoShortletOverlap(
          mockPrisma,
          10,
          new Date('2026-08-13T00:00:00.000Z'),
          new Date('2026-08-15T00:00:00.000Z'),
        ),
      ).resolves.toBeUndefined();
    });
  });

  describe('PayAllianceOfferUseCase intent isolation', () => {
    const buildHarness = (intent: 'SHORTLET' | 'SALE', offerOverrides: any = {}) => {
      const baseTx: any = {
        upward_pm_tenant: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        upward_pm_unit: { update: jest.fn() },
        upward_pm_rent_payment: { create: jest.fn() },
        upward_pm_property: { findUnique: jest.fn().mockResolvedValue(null) },
        upward_pm_split_profile_item: { findMany: jest.fn().mockResolvedValue([]) },
        upward_settlement_split_rule: { findMany: jest.fn().mockResolvedValue([]) },
        upward_settlement_account: { findFirst: jest.fn().mockResolvedValue(null) },
        upward_manual_account: { findFirst: jest.fn().mockResolvedValue(null) },
        upward_property_manager: { findUnique: jest.fn().mockResolvedValue(null) },
        upward_alliance_pm_profile: { findUnique: jest.fn().mockResolvedValue(null) },
        upward_transaction: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 901 }),
        },
        upward_transaction_settlement_split: { createMany: jest.fn() },
        upward_pm_sent_document: { create: jest.fn().mockResolvedValue({ id: 77 }) },
        upward_alliance_offer: {
          update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 12, ...data })),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        upward_alliance_referral: { update: jest.fn().mockResolvedValue({}) },
        upward_alliance_commission: {
          create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 88, ...data })),
        },
        upward_alliance_listing: { update: jest.fn().mockResolvedValue({}) },
      };

      const prisma: any = {
        upward_user: {
          findFirst: jest.fn().mockResolvedValue({
            id: 50,
            uuid: 'usr-50',
            firstName: 'Ada',
            lastName: 'Okafor',
            email: 'ada@example.com',
            phone: '08012345678',
          }),
        },
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 30,
            uuid: 'ref-30',
            shareToken: 'tok-30',
            matchedUserId: 50,
            referringPmId: 202,
            clientName: 'Ada Okafor',
            clientEmail: 'ada@example.com',
            clientNormalizedEmail: 'ada@example.com',
            listing: {
              id: 10,
              uuid: 'lst-10',
              pmId: 101,
              title: intent === 'SHORTLET' ? 'Lekki Shortlet' : 'Ikoyi Terrace',
              intent,
              status: 'PUBLISHED',
              currency: 'NGN',
              targetUnitId: 99,
              targetPropertyId: 44,
              settlementAccountId: null,
              splitProfileId: null,
              address: '10 Admiralty Way',
              city: 'Lekki',
              state: 'Lagos',
            },
            offers: [
              {
                id: 12,
                uuid: 'off-12',
                principalPmId: 101,
                status: 'SENT',
                baseRent: 240000,
                commissionAmount: 20000,
                totalPackageAmount: 240000,
                currency: 'NGN',
                contractContent: null,
                checkInDate: new Date('2026-09-01T00:00:00.000Z'),
                checkOutDate: new Date('2026-09-03T00:00:00.000Z'),
                nightsCount: 2,
                guestsCount: 2,
                isDepositOnly: false,
                items: [{ id: 1, label: 'Stay', category: 'RENT', amount: 240000 }],
                ...offerOverrides,
              },
            ],
          }),
        },
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({ source: 'UPWARD_PM' }),
        },
        upward_alliance_offer: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        upward_rent_cycle: { create: jest.fn() },
        upward_user_property: { findFirst: jest.fn() },
        upward_user_contract: { create: jest.fn() },
        $transaction: jest.fn().mockImplementation(async (cb) => cb(baseTx)),
      };

      const encryption: any = {
        decrypt: jest.fn((v) => v),
        encrypt: jest.fn((v) => v),
      };
      const paymentGateway: any = {
        verifyTransaction: jest.fn().mockResolvedValue({ status: true, amount: 240000 }),
      };
      const syncUnitToUpwardUseCase: any = { execute: jest.fn() };

      const uc = new PayAllianceOfferUseCase(
        prisma,
        encryption,
        paymentGateway,
        syncUnitToUpwardUseCase,
      );

      return { uc, prisma, baseTx, syncUnitToUpwardUseCase };
    };

    it('SHORTLET keeps listing published, skips PM tenant/unit/rent cycle, and expires only overlapping offers', async () => {
      const { uc, prisma, baseTx, syncUnitToUpwardUseCase } = buildHarness('SHORTLET');

      const result = await uc.execute('ref-30', { paymentReference: 'PAY-SL-1' }, 50);

      expect(result.handoverStatus).toBe('BOOKING_CONFIRMED');
      expect(baseTx.upward_alliance_listing.update).not.toHaveBeenCalled();
      expect(baseTx.upward_pm_tenant.create).not.toHaveBeenCalled();
      expect(baseTx.upward_pm_unit.update).not.toHaveBeenCalled();
      expect(baseTx.upward_pm_rent_payment.create).not.toHaveBeenCalled();
      expect(syncUnitToUpwardUseCase.execute).not.toHaveBeenCalled();
      expect(prisma.upward_rent_cycle.create).not.toHaveBeenCalled();
      expect(baseTx.upward_alliance_offer.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            listingId: 10,
            id: { not: 12 },
            checkInDate: { lt: new Date('2026-09-03T00:00:00.000Z') },
            checkOutDate: { gt: new Date('2026-09-01T00:00:00.000Z') },
          }),
        }),
      );
      expect(baseTx.upward_alliance_commission.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referringPmId: 202, commissionAmount: 20000 }),
        }),
      );
    });

    it('SHORTLET blocks payment when overlapping confirmed booking exists', async () => {
      const { uc, prisma } = buildHarness('SHORTLET');
      prisma.upward_alliance_offer.findFirst.mockResolvedValue({
        id: 77,
        checkInDate: new Date('2026-09-02T00:00:00.000Z'),
        checkOutDate: new Date('2026-09-05T00:00:00.000Z'),
      });

      await expect(uc.execute('ref-30', { paymentReference: 'PAY-SL-2' }, 50)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('SALE deposit archives listing, skips PM tenant/unit/rent cycle, and credits commission', async () => {
      const { uc, prisma, baseTx, syncUnitToUpwardUseCase } = buildHarness('SALE', {
        isDepositOnly: true,
        checkInDate: null,
        checkOutDate: null,
        nightsCount: null,
        guestsCount: null,
      });

      const result = await uc.execute('ref-30', { paymentReference: 'PAY-SALE-1' }, 50);

      expect(result.handoverStatus).toBe('DEPOSIT_PAID');
      expect(baseTx.upward_alliance_listing.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { status: 'ARCHIVED' },
      });
      expect(baseTx.upward_pm_tenant.create).not.toHaveBeenCalled();
      expect(baseTx.upward_pm_unit.update).not.toHaveBeenCalled();
      expect(baseTx.upward_pm_rent_payment.create).not.toHaveBeenCalled();
      expect(syncUnitToUpwardUseCase.execute).not.toHaveBeenCalled();
      expect(prisma.upward_rent_cycle.create).not.toHaveBeenCalled();
      expect(baseTx.upward_alliance_commission.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referringPmId: 202, commissionAmount: 20000 }),
        }),
      );
    });
  });
});
