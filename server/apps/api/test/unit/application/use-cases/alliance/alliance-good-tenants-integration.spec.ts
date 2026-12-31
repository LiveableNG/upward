import { resolveGtCompanyId } from '../../../../../src/shared/infrastructure/goodtenant/goodtenant-alliance.client';
import { GetAllianceComposerContextUseCase } from '../../../../../src/application/alliance/use-cases/get-alliance-composer-context.use-case';
import { OnboardAllianceTenantToGtUseCase } from '../../../../../src/application/alliance/use-cases/onboard-alliance-tenant-to-gt.use-case';

describe('Good Tenants Alliance Integration', () => {
  describe('resolveGtCompanyId', () => {
    it('prefers explicit numeric externalCompanyId over externalPmId', () => {
      expect(resolveGtCompanyId('42', '99')).toBe('42');
    });

    it('falls back to numeric externalPmId when externalCompanyId is absent', () => {
      expect(resolveGtCompanyId(null, '108')).toBe('108');
    });

    it('returns null when neither ID is numeric', () => {
      expect(resolveGtCompanyId(null, 'pm_42')).toBeNull();
      expect(resolveGtCompanyId('', '')).toBeNull();
    });
  });

  describe('GetAllianceComposerContextUseCase (GOOD_TENANTS)', () => {
    const buildPrisma = (alreadyListedUnitIds: string[] = []) => ({
      upward_alliance_pm_profile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 1,
          pmId: 50,
          isEnabled: true,
          source: 'GOOD_TENANTS',
          externalPmId: 'pm_50',
          externalCompanyId: '42',
          verificationStatus: 'VERIFIED',
          parentProfileId: null,
          subAgentStatus: null,
          parentProfile: null,
        }),
      },
      upward_settlement_account: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      upward_pm_document_template: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      upward_alliance_listing: {
        findMany: jest.fn().mockResolvedValue(
          alreadyListedUnitIds.map((id) => ({ externalUnitId: id })),
        ),
      },
    });

    it('maps GT properties and vacant units while excluding already-listed units', async () => {
      const prisma = buildPrisma(['512']);
      const gtClient = {
        listCompanyProperties: jest.fn().mockResolvedValue({
          company: { id: 42, name: 'Prime Homes Ltd' },
          properties: [
            {
              id: 108,
              label: 'Azure Crest',
              address: '14 Admiralty Way',
              purpose: 'Apartment',
              location: { country: 'Nigeria', state: 'Lagos', area: 'Lekki Phase 1' },
              vacant_units: [
                { id: 512, name: 'Flat 3B', rent_amount: 3500000, bedrooms: 3, bathrooms: 3 },
                { id: 513, name: 'Flat 3C', rent_amount: 4000000, bedrooms: 4, bathrooms: 4 },
              ],
            },
          ],
          bank_accounts: [
            {
              id: 7,
              bank_name: 'GTBank',
              bank_code: '058',
              account_name: 'Prime Homes Ltd',
              account_number: '0123456789',
            },
          ],
        }),
      };

      const useCase = new GetAllianceComposerContextUseCase(prisma as any, gtClient as any);
      const res = await useCase.execute({ ownerPmId: 50, isEmployee: false } as any);

      expect(gtClient.listCompanyProperties).toHaveBeenCalledWith('42', {
        include: ['vacant_units', 'bank_accounts'],
        perPage: 100,
      });
      expect(res.policy.canLinkInventory).toBe(true);
      expect(res.policy.canQuickCreateProperty).toBe(false);
      expect(res.properties).toHaveLength(1);
      expect(res.properties[0].uuid).toBe('gt-prop-108');
      expect(res.properties[0].externalPropertyId).toBe('108');
      expect(res.properties[0].vacantUnits).toHaveLength(1);
      expect(res.properties[0].vacantUnits[0].externalUnitId).toBe('513');
      expect(res.gtBankAccounts).toHaveLength(1);
      expect(res.gtSyncWarning).toBeNull();
    });

    it('gracefully degrades with gtSyncWarning when GT API is unreachable', async () => {
      const prisma = buildPrisma();
      const gtClient = {
        listCompanyProperties: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      };

      const useCase = new GetAllianceComposerContextUseCase(prisma as any, gtClient as any);
      const res = await useCase.execute({ ownerPmId: 50, isEmployee: false } as any);

      expect(res.properties).toEqual([]);
      expect(res.gtSyncWarning).toContain('Could not load Good Tenants properties');
    });
  });

  describe('OnboardAllianceTenantToGtUseCase', () => {
    const baseInput = {
      offerUuid: 'offer-uuid-1',
      listing: {
        title: 'Flat 3B - Azure Crest',
        address: '14 Admiralty Way',
        city: 'Lekki Phase 1',
        state: 'Lagos',
        country: 'Nigeria',
        externalPropertyId: '108',
        externalUnitId: '512',
        externalPropertyLabel: 'Azure Crest',
        externalUnitName: 'Flat 3B',
      },
      principalProfile: {
        externalPmId: 'pm_50',
        externalCompanyId: '42',
        companyName: 'Prime Homes Ltd',
      },
      user: { id: 9, uuid: 'user-uuid-9' },
      tenant: {
        firstName: 'Chukwuma',
        lastName: 'Obi',
        email: 'chukwuma@example.com',
        phone: '+2348123484459',
      },
      tenancy: {
        baseRent: 3500000,
        currency: 'NGN',
        durationMonths: 12,
        rentStartDate: new Date('2027-01-15T00:00:00.000Z'),
        rentEndDate: new Date('2028-01-14T00:00:00.000Z'),
      },
      payment: {
        totalAmountPaid: 4150000,
        paymentReference: 'UPW_REF_123',
        paymentDate: new Date('2027-01-15T00:00:00.000Z'),
        breakdown: [{ label: 'Annual Rent', amount: 3500000 }],
      },
      contract: null,
    };

    it('skips cleanly when listing has no externalPropertyId', async () => {
      const prisma = {} as any;
      const gtClient = { getOnboardTenantUrl: jest.fn() } as any;
      const useCase = new OnboardAllianceTenantToGtUseCase(prisma, gtClient);

      const res = await useCase.execute({
        ...baseInput,
        listing: { ...baseInput.listing, externalPropertyId: null },
      });

      expect(res.status).toBe('skipped_missing_mapping');
      expect(res.userPropertyId).toBeNull();
    });

    it('creates user property, writes outbox log, and syncs via GtOutboundProcessorService', async () => {
      const prisma = {
        upward_company: {
          findFirst: jest.fn().mockResolvedValue({ id: 5, platformId: 2 }),
        },
        upward_user_property: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 77, uuid: 'up-prop-uuid-77' }),
        },
        upward_location: {
          create: jest.fn().mockResolvedValue({ id: 33 }),
        },
        upward_webhook_log: {
          create: jest.fn().mockResolvedValue({
            id: 'log-uuid-1',
            idempotencyKey: 'alliance-onboard:offer-uuid-1',
          }),
        },
      };
      const gtClient = {
        getOnboardTenantUrl: jest
          .fn()
          .mockReturnValue('https://gt.test/api-upward/v1/integration/alliance/onboard-tenant'),
      };
      const outboundProcessor = {
        processOutboundLog: jest.fn().mockResolvedValue({ status: 'sent' }),
      };

      const useCase = new OnboardAllianceTenantToGtUseCase(
        prisma as any,
        gtClient as any,
        outboundProcessor as any,
      );

      const res = await useCase.execute(baseInput);

      expect(res.status).toBe('synced');
      expect(res.userPropertyId).toBe(77);
      expect(prisma.upward_webhook_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            event: 'alliance.tenant_onboarded',
            idempotencyKey: 'alliance-onboard:offer-uuid-1',
            payload: expect.objectContaining({
              company_id: 42,
              property_id: 108,
              unit_id: 512,
              alliance_deal_uuid: 'offer-uuid-1',
              upward_user_id: 'user-uuid-9',
              upward_property_uuid: 'up-prop-uuid-77',
            }),
          }),
        }),
      );
      expect(outboundProcessor.processOutboundLog).toHaveBeenCalledWith('log-uuid-1');
    });

    it('queues outbox retry when immediate GT delivery fails transiently', async () => {
      const prisma = {
        upward_company: { findFirst: jest.fn().mockResolvedValue(null) },
        upward_user_property: {
          findFirst: jest.fn().mockResolvedValue({ id: 77, uuid: 'up-prop-uuid-77' }),
        },
        upward_webhook_log: {
          create: jest.fn().mockResolvedValue({
            id: 'log-uuid-2',
            idempotencyKey: 'alliance-onboard:offer-uuid-1',
          }),
        },
      };
      const gtClient = {
        getOnboardTenantUrl: jest
          .fn()
          .mockReturnValue('https://gt.test/api-upward/v1/integration/alliance/onboard-tenant'),
      };
      const outboundProcessor = {
        processOutboundLog: jest.fn().mockRejectedValue(new Error('HTTP 503')),
      };
      const queueService = {
        enqueueOutbound: jest.fn().mockResolvedValue(undefined),
      };

      const useCase = new OnboardAllianceTenantToGtUseCase(
        prisma as any,
        gtClient as any,
        outboundProcessor as any,
        queueService as any,
      );

      const res = await useCase.execute(baseInput);

      expect(res.status).toBe('queued');
      expect(queueService.enqueueOutbound).toHaveBeenCalledWith(
        'log-uuid-2',
        'alliance-onboard:offer-uuid-1',
      );
    });
  });
});
