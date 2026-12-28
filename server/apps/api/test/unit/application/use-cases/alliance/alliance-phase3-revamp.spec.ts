/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_NIGERIAN_TENANCY_TEMPLATE,
  isS3DocumentTemplateKey,
  mergeAllianceContractPlaceholders,
} from '../../../../../src/application/alliance/utils/alliance-contract-template.util';
import { ListAllianceDocumentTemplatesUseCase } from '../../../../../src/application/alliance/use-cases/list-alliance-document-templates.use-case';
import { UpdateAllianceDocumentTemplateUseCase } from '../../../../../src/application/alliance/use-cases/update-alliance-document-template.use-case';
import { DeleteAllianceDocumentTemplateUseCase } from '../../../../../src/application/alliance/use-cases/delete-alliance-document-template.use-case';
import { DeleteAllianceListingMediaUseCase } from '../../../../../src/application/alliance/use-cases/delete-alliance-listing-media.use-case';
import { PmActorContext } from '../../../../../src/domains/pm/types/pm-actor-context';

describe('Alliance Phase 3 Revamp', () => {
  const principalActor: PmActorContext = {
    ownerPmId: 101,
    isEmployee: false,
    accessLevel: 'ALL',
  };

  describe('mergeAllianceContractPlaceholders', () => {
    it('replaces both {{snake_case}} and legacy [Bracket] placeholders case-insensitively and tracks missing fields', () => {
      const template =
        'Tenant: {{tenant_name}} ([Tenant Email]), Property: [PropertyName] - {{unit_name}}, ' +
        'Rent: {{rent_amount}}, Total: [Total Amount], Start: {{lease_start_date}}, Phone: {{tenant_phone}}';

      const result = mergeAllianceContractPlaceholders(template, {
        tenantName: 'Adaeze Nwosu',
        tenantEmail: 'adaeze@example.com',
        propertyName: 'Admiralty Court',
        unitName: 'Flat 3A',
        rentAmount: 3000000,
        totalPackage: 3650000,
        currency: 'NGN',
        leaseStartDate: new Date('2027-02-01T00:00:00Z'),
        tenancyDurationMonths: 12,
      });

      expect(result.content).toContain('Tenant: Adaeze Nwosu (adaeze@example.com)');
      expect(result.content).toContain('Property: Admiralty Court - Flat 3A');
      expect(result.content).toContain('Rent: ₦3,000,000');
      expect(result.content).toContain('Total: ₦3,650,000');
      expect(result.content).toContain('[Pending: Tenant Phone]');
      expect(result.missingFields).toEqual(['tenant_phone']);
    });

    it('merges DEFAULT_NIGERIAN_TENANCY_TEMPLATE cleanly with complete sample data and no em dashes', () => {
      expect(DEFAULT_NIGERIAN_TENANCY_TEMPLATE.content).not.toContain('—');

      const result = mergeAllianceContractPlaceholders(
        DEFAULT_NIGERIAN_TENANCY_TEMPLATE.content,
        {
          tenantName: 'Chinedu Okafor',
          tenantEmail: 'chinedu@example.com',
          tenantPhone: '+2348030001111',
          propertyName: 'Lekki Garden Court',
          unitName: 'Flat 2B',
          propertyAddress: '14 Admiralty Way, Lekki Phase 1, Lagos',
          rentAmount: 3500000,
          serviceCharge: 450000,
          cautionFee: 350000,
          legalFee: 175000,
          otherFees: 0,
          totalPackage: 4475000,
          currency: 'NGN',
          leaseStartDate: new Date('2027-02-01T00:00:00Z'),
          tenancyDurationMonths: 12,
          landlordName: 'Prime Estates Limited',
          pmCompanyName: 'Prime Estates Limited',
          pmEmail: 'leasing@primeestates.ng',
          pmPhone: '+2348090002222',
        },
      );

      expect(result.missingFields).toEqual([]);
      expect(result.content).toContain('Chinedu Okafor');
      expect(result.content).toContain('₦4,475,000');
      expect(result.content).toContain('Federal Republic of Nigeria');
      expect(result.content).not.toContain('{{');
    });

    it('detects S3 document keys and leaves them untouched', () => {
      expect(isS3DocumentTemplateKey('pm-documents/101/lease.pdf')).toBe(true);
      expect(isS3DocumentTemplateKey('Tenancy Agreement for {{tenant_name}}')).toBe(false);
    });
  });

  describe('Document Template CRUD Use Cases', () => {
    const makePrisma = (overrides: Record<string, any> = {}) => ({
      upward_alliance_pm_profile: {
        findUnique: jest.fn().mockResolvedValue({
          pmId: 101,
          isEnabled: true,
          source: 'ALLIANCE_DIRECT',
          verificationStatus: 'VERIFIED',
          parentProfileId: null,
          subAgentStatus: null,
          parentProfile: null,
        }),
      },
      upward_pm_document_template: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 10,
            uuid: 'tpl-10',
            name: 'Standard Lease',
            type: 'LEASE_AGREEMENT',
            content: 'Agreement for {{tenant_name}}',
          },
          {
            id: 11,
            uuid: 'tpl-11',
            name: 'Uploaded PDF Lease',
            type: 'LEASE_AGREEMENT',
            content: 'pm-documents/101/lease.pdf',
          },
        ]),
        findFirst: jest.fn().mockResolvedValue({ id: 10 }),
        update: jest.fn().mockResolvedValue({
          id: 10,
          uuid: 'tpl-10',
          name: 'Updated Lease',
          type: 'LEASE_AGREEMENT',
          content: 'Updated {{tenant_name}}',
        }),
        delete: jest.fn().mockResolvedValue({ id: 10 }),
      },
      upward_alliance_listing: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      upward_settlement_account: {
        findFirst: jest.fn().mockResolvedValue({ id: 1 }),
      },
      ...overrides,
    });

    it('lists templates with signed S3 previewUrl, default template, and placeholder catalog', async () => {
      const prisma = makePrisma();
      const s3 = { getDownloadUrl: jest.fn().mockResolvedValue('https://signed.example.com/lease.pdf') };
      const uc = new ListAllianceDocumentTemplatesUseCase(prisma as any, s3 as any);

      const res = await uc.execute(principalActor);
      expect(res.canManage).toBe(true);
      expect(res.templates).toHaveLength(2);
      expect(res.templates[0].isFile).toBe(false);
      expect(res.templates[1].isFile).toBe(true);
      expect(res.templates[1].previewUrl).toBe('https://signed.example.com/lease.pdf');
      expect(res.defaultTemplate.name).toBe(DEFAULT_NIGERIAN_TENANCY_TEMPLATE.name);
      expect(res.placeholders.length).toBeGreaterThan(10);
    });

    it('updates a Principal-owned template and rejects missing template', async () => {
      const prisma = makePrisma();
      const uc = new UpdateAllianceDocumentTemplateUseCase(prisma as any);

      const updated = await uc.execute(
        'tpl-10',
        { name: 'Updated Lease', content: 'Updated {{tenant_name}}' },
        principalActor,
      );
      expect(updated.name).toBe('Updated Lease');

      prisma.upward_pm_document_template.findFirst.mockResolvedValueOnce(null);
      await expect(
        uc.execute('tpl-missing', { name: 'Nope' }, principalActor),
      ).rejects.toThrow(NotFoundException);
    });

    it('nullifies listing documentTemplateId before deleting template', async () => {
      const prisma = makePrisma();
      const uc = new DeleteAllianceDocumentTemplateUseCase(prisma as any);

      const res = await uc.execute('tpl-10', principalActor);
      expect(res).toEqual({ success: true });
      expect(prisma.upward_alliance_listing.updateMany).toHaveBeenCalledWith({
        where: { documentTemplateId: 10 },
        data: { documentTemplateId: null },
      });
      expect(prisma.upward_pm_document_template.delete).toHaveBeenCalledWith({
        where: { id: 10 },
      });
    });

    it('forbids supervised sub-agents from updating or deleting Principal templates', async () => {
      const subAgentPrisma = makePrisma({
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            pmId: 202,
            isEnabled: true,
            source: 'ALLIANCE_DIRECT',
            verificationStatus: 'UNVERIFIED',
            parentProfileId: 1,
            subAgentStatus: 'APPROVED',
            parentProfile: { pmId: 101 },
          }),
        },
      });
      const subActor: PmActorContext = { ...principalActor, ownerPmId: 202 };

      const updateUc = new UpdateAllianceDocumentTemplateUseCase(subAgentPrisma as any);
      const deleteUc = new DeleteAllianceDocumentTemplateUseCase(subAgentPrisma as any);

      await expect(updateUc.execute('tpl-10', { name: 'X' }, subActor)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(deleteUc.execute('tpl-10', subActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('DeleteAllianceListingMediaUseCase shared S3 safety', () => {
    const setupMediaUc = (remainingRefs: number) => {
      const profileRepo = { findByPmId: jest.fn().mockResolvedValue({ id: 1, pmId: 101, isEnabled: true }) };
      const listingRepo = {
        findByUuid: jest.fn().mockResolvedValue({
          id: 50,
          uuid: 'listing-50',
          pmId: 101,
          title: 'Flat 1A',
          status: 'PUBLISHED',
        }),
      };
      const mediaRepo = {
        findByUuid: jest.fn().mockResolvedValue({
          id: 90,
          uuid: 'media-90',
          listingId: 50,
          storageKey: 'alliance/shared-exterior.jpg',
        }),
        delete: jest.fn().mockResolvedValue(undefined),
        reindexSortOrders: jest.fn().mockResolvedValue(undefined),
      };
      const s3Service = { deleteObject: jest.fn().mockResolvedValue(undefined) };
      const activityLog = { log: jest.fn().mockResolvedValue(undefined) };
      const prisma = {
        upward_alliance_listing_media: {
          count: jest.fn().mockResolvedValue(remainingRefs),
        },
      };

      const uc = new DeleteAllianceListingMediaUseCase(
        profileRepo as any,
        listingRepo as any,
        mediaRepo as any,
        s3Service as any,
        activityLog as any,
        prisma as any,
      );

      return { uc, s3Service, mediaRepo, prisma };
    };

    it('skips S3 deletion when another unit still references the same storageKey', async () => {
      const { uc, s3Service, mediaRepo, prisma } = setupMediaUc(2);

      const res = await uc.execute('listing-50', 'media-90', principalActor);
      expect(res).toEqual({ success: true });
      expect(mediaRepo.delete).toHaveBeenCalledWith(90);
      expect(prisma.upward_alliance_listing_media.count).toHaveBeenCalledWith({
        where: { storageKey: 'alliance/shared-exterior.jpg' },
      });
      expect(s3Service.deleteObject).not.toHaveBeenCalled();
    });

    it('deletes from S3 when the last reference to the storageKey is removed', async () => {
      const { uc, s3Service, mediaRepo } = setupMediaUc(0);

      const res = await uc.execute('listing-50', 'media-90', principalActor);
      expect(res).toEqual({ success: true });
      expect(mediaRepo.delete).toHaveBeenCalledWith(90);
      expect(s3Service.deleteObject).toHaveBeenCalledWith('alliance/shared-exterior.jpg');
    });
  });
});
