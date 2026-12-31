/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  DEFAULT_NIGERIAN_TENANCY_TEMPLATE,
  isBinaryS3DocumentKey,
  isS3DocumentTemplateKey,
  isS3HtmlTemplateKey,
  mergeAllianceContractPlaceholders,
  stripHtmlToExcerpt,
} from '../../../../../src/application/alliance/utils/alliance-contract-template.util';
import { ListAllianceDocumentTemplatesUseCase } from '../../../../../src/application/alliance/use-cases/list-alliance-document-templates.use-case';
import { UpdateAllianceDocumentTemplateUseCase } from '../../../../../src/application/alliance/use-cases/update-alliance-document-template.use-case';
import { DeleteAllianceDocumentTemplateUseCase } from '../../../../../src/application/alliance/use-cases/delete-alliance-document-template.use-case';
import { DeleteAllianceListingMediaUseCase } from '../../../../../src/application/alliance/use-cases/delete-alliance-listing-media.use-case';
import { UploadTempAllianceMediaUseCase } from '../../../../../src/application/alliance/use-cases/upload-temp-alliance-media.use-case';
import { ListAllianceMediaLibraryUseCase } from '../../../../../src/application/alliance/use-cases/list-alliance-media-library.use-case';
import { DeleteAllianceMediaAssetUseCase } from '../../../../../src/application/alliance/use-cases/delete-alliance-media-asset.use-case';
import { SelectAllianceWorkspaceModeUseCase } from '../../../../../src/application/alliance/use-cases/select-alliance-workspace-mode.use-case';
import { GetPmAllianceProfileUseCase } from '../../../../../src/application/alliance/use-cases/get-pm-alliance-profile.use-case';
import { ApproveAllianceOfferUseCase } from '../../../../../src/application/alliance/use-cases/approve-alliance-offer.use-case';
import { SignAllianceOfferUseCase } from '../../../../../src/application/alliance/use-cases/sign-alliance-offer.use-case';
import { ClaimGuestAllianceAccountUseCase } from '../../../../../src/application/alliance/use-cases/claim-guest-alliance-account.use-case';
import { getGuestClaimSecret } from '../../../../../src/application/alliance/use-cases/pay-guest-alliance-deal.use-case';
import { autoGenerateStage1OfferIfConfigured } from '../../../../../src/application/alliance/utils/alliance-stage1-offer.util';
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
      expect(result.content).toContain('Three Million Five Hundred Thousand Naira Only');
      expect(result.content).toContain('Four Million Four Hundred Seventy Five Thousand Naira Only');
      expect(result.content).toContain('Federal Republic of Nigeria');
      expect(result.content).toContain('<table');
      expect(result.content).not.toContain('{{');
    });

    it('strips HTML tags cleanly for short contract excerpts', () => {
      const html = '<h1>Tenancy Agreement</h1><p>Rent is <strong>₦3,500,000</strong>.</p>';
      expect(stripHtmlToExcerpt(html, 80)).toBe('Tenancy Agreement Rent is ₦3,500,000 .');
    });

    it('replaces legacy [AmountInWords] and {{total_package_in_words}} tokens', () => {
      const res = mergeAllianceContractPlaceholders(
        'Rent: [AmountInWords] | Total: {{total_package_in_words}}',
        { rentAmount: 2000000, totalPackage: 2500000, currency: 'NGN' },
      );
      expect(res.content).toContain('Two Million Naira Only');
      expect(res.content).toContain('Two Million Five Hundred Thousand Naira Only');
      expect(res.missingFields).toEqual([]);
    });

    it('detects S3 HTML and binary document keys and leaves them untouched', () => {
      expect(isS3HtmlTemplateKey('pm-docs/templates/pm_2/aac6184e-5e9c-4483-a4bf-2c3c392ba84a.html')).toBe(true);
      expect(isBinaryS3DocumentKey('pm-docs/templates/pm_2/aac6184e-5e9c-4483-a4bf-2c3c392ba84a.html')).toBe(false);
      expect(isS3HtmlTemplateKey('pm-documents/101/lease.pdf')).toBe(false);
      expect(isBinaryS3DocumentKey('pm-documents/101/lease.pdf')).toBe(true);
      expect(isS3DocumentTemplateKey('pm-docs/templates/pm_2/aac6184e-5e9c-4483-a4bf-2c3c392ba84a.html')).toBe(true);
      expect(isS3DocumentTemplateKey('pm-documents/101/lease.pdf')).toBe(true);
      expect(isS3DocumentTemplateKey('Tenancy Agreement for {{tenant_name}}')).toBe(false);
      expect(isS3HtmlTemplateKey('<p>Hello {{tenant_name}}</p>')).toBe(false);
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

    it('lists templates, fetches S3 HTML templates via getFileContent, and signs binary S3 previewUrl', async () => {
      const htmlKey = 'pm-docs/templates/pm_101/request-rent.html';
      const prisma = makePrisma({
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
            {
              id: 12,
              uuid: 'tpl-12',
              name: 'Request Rent',
              type: 'RENT_REVIEW',
              content: htmlKey,
            },
          ]),
          findFirst: jest.fn().mockResolvedValue({ id: 10 }),
          update: jest.fn(),
          delete: jest.fn(),
        },
      });
      const s3 = {
        getDownloadUrl: jest.fn().mockResolvedValue('https://signed.example.com/lease.pdf'),
        getFileContent: jest.fn().mockResolvedValue('<h1>Rent Review Notice</h1><p>Dear {{tenant_name}}</p>'),
      };
      const uc = new ListAllianceDocumentTemplatesUseCase(prisma as any, s3 as any);

      const res = await uc.execute(principalActor);
      expect(res.canManage).toBe(true);
      expect(res.templates).toHaveLength(3);
      expect(res.templates[0].isFile).toBe(false);
      expect(res.templates[1].isFile).toBe(true);
      expect(res.templates[1].previewUrl).toBe('https://signed.example.com/lease.pdf');
      expect(res.templates[2].isFile).toBe(false);
      expect(res.templates[2].content).toBe('<h1>Rent Review Notice</h1><p>Dear {{tenant_name}}</p>');
      expect(res.templates[2].storageKey).toBe(htmlKey);
      expect(s3.getFileContent).toHaveBeenCalledWith(htmlKey);
      expect(res.defaultTemplate.name).toBe(DEFAULT_NIGERIAN_TENANCY_TEMPLATE.name);
      expect(res.placeholders.length).toBeGreaterThan(10);
    });

    it('uploads updated HTML back to S3 when updating an S3-hosted HTML template and preserves the DB key', async () => {
      const htmlKey = 'pm-docs/templates/pm_101/request-rent.html';
      const updatedHtml = '<h1>Updated Rent Review</h1><p>Body</p>';
      const prisma = makePrisma({
        upward_pm_document_template: {
          findFirst: jest.fn().mockResolvedValue({ id: 12, content: htmlKey }),
          update: jest.fn().mockResolvedValue({
            id: 12,
            uuid: 'tpl-12',
            name: 'Request Rent v2',
            type: 'RENT_REVIEW',
            content: htmlKey,
          }),
        },
      });
      const s3 = {
        uploadBuffer: jest.fn().mockResolvedValue(undefined),
      };
      const uc = new UpdateAllianceDocumentTemplateUseCase(prisma as any, s3 as any);

      const res = await uc.execute(
        'tpl-12',
        { name: 'Request Rent v2', type: 'RENT_REVIEW', content: updatedHtml },
        principalActor,
      );

      expect(s3.uploadBuffer).toHaveBeenCalledWith(
        Buffer.from(updatedHtml, 'utf-8'),
        htmlKey,
        'text/html',
      );
      expect(prisma.upward_pm_document_template.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 12 },
          data: { name: 'Request Rent v2', type: 'RENT_REVIEW' },
        }),
      );
      expect(res.content).toBe(updatedHtml);
      expect(res.storageKey).toBe(htmlKey);
      expect(res.isFile).toBe(false);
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

    it('allows approved sub-agents to manage only their own templates (rejects Principal templates)', async () => {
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
        upward_settlement_account: {
          findFirst: jest.fn().mockResolvedValue({ id: 55 }),
        },
        upward_pm_document_template: {
          findFirst: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
          delete: jest.fn(),
        },
      });
      const subActor: PmActorContext = { ...principalActor, ownerPmId: 202 };

      const updateUc = new UpdateAllianceDocumentTemplateUseCase(subAgentPrisma as any);
      const deleteUc = new DeleteAllianceDocumentTemplateUseCase(subAgentPrisma as any);

      await expect(updateUc.execute('tpl-10', { name: 'X' }, subActor)).rejects.toThrow(
        NotFoundException,
      );
      await expect(deleteUc.execute('tpl-10', subActor)).rejects.toThrow(
        NotFoundException,
      );
      expect(subAgentPrisma.upward_pm_document_template.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { uuid: 'tpl-10', pmId: 202 } }),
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

  describe('Workspace Mode Selection & Profile Flags', () => {
    it('persists LITE / FULL workspace mode via SelectAllianceWorkspaceModeUseCase', async () => {
      const profileRepo = { ensureProfile: jest.fn().mockResolvedValue({ id: 1, pmId: 101 }) };
      const prisma = {
        upward_alliance_pm_profile: {
          update: jest.fn().mockResolvedValue({}),
        },
      };

      const uc = new SelectAllianceWorkspaceModeUseCase(profileRepo as any, prisma as any);
      const res = await uc.execute(principalActor, { mode: 'LITE' });

      expect(profileRepo.ensureProfile).toHaveBeenCalledWith(101);
      expect(prisma.upward_alliance_pm_profile.update).toHaveBeenCalledWith({
        where: { pmId: 101 },
        data: expect.objectContaining({
          selectedWorkspaceMode: 'LITE',
          workspaceModeSelectedAt: expect.any(Date),
        }),
      });
      expect(res.selectedWorkspaceMode).toBe('LITE');
      expect(res.hasSelectedWorkspaceMode).toBe(true);
    });

    it('returns hasSelectedWorkspaceMode=false initially and true once selected in GetPmAllianceProfileUseCase', async () => {
      const baseProfile = {
        id: 1,
        uuid: 'prof-1',
        pmId: 101,
        source: 'UPWARD_PM',
        isEnabled: true,
        verificationStatus: 'VERIFIED',
        selectedWorkspaceMode: null as string | null,
        workspaceModeSelectedAt: null as Date | null,
        parentProfileId: null,
        subAgentStatus: null,
      };
      const profileRepo = {
        ensureProfile: jest.fn().mockResolvedValue(baseProfile),
      };
      const pmQualRepo = { findByPmId: jest.fn().mockResolvedValue([]) };
      const pmRepo = { findById: jest.fn().mockResolvedValue({ firstName: 'Ade', lastName: 'Bola', email: 'ade@test.com' }) };
      const settlementRepo = { findByPmId: jest.fn().mockResolvedValue([]) };
      const prisma = {
        upward_property_manager: { findUnique: jest.fn().mockResolvedValue({ uuid: 'pm-uuid-1' }) },
        upward_subscription: { findUnique: jest.fn().mockResolvedValue({ tier: 'TIER_2' }) },
      };

      const uc = new GetPmAllianceProfileUseCase(
        profileRepo as any,
        pmQualRepo as any,
        pmRepo as any,
        settlementRepo as any,
        prisma as any,
      );

      const initial = await uc.execute(101);
      expect(initial.hasSelectedWorkspaceMode).toBe(false);
      expect(initial.workspaceMode).toBe('FULL');

      profileRepo.ensureProfile.mockResolvedValueOnce({
        ...baseProfile,
        selectedWorkspaceMode: 'LITE',
        workspaceModeSelectedAt: new Date('2026-12-28T17:00:00Z'),
      });
      const afterSelect = await uc.execute(101);
      expect(afterSelect.hasSelectedWorkspaceMode).toBe(true);
      expect(afterSelect.selectedWorkspaceMode).toBe('LITE');
      expect(afterSelect.workspaceMode).toBe('LITE');
    });
  });

  describe('Persistent Media Asset Library (Option 2)', () => {
    it('persists uploaded media into upward_alliance_media_asset with property and employee attribution', async () => {
      const profileRepo = { findByPmId: jest.fn().mockResolvedValue({ id: 1, pmId: 101, isEnabled: true }) };
      const s3 = {
        uploadBuffer: jest.fn().mockResolvedValue('https://cdn.example.com/photo.jpg'),
        getDownloadUrl: jest.fn().mockResolvedValue('https://signed.example.com/photo.jpg'),
      };
      const prisma = {
        upward_pm_property: { findFirst: jest.fn().mockResolvedValue({ id: 77 }) },
        upward_alliance_media_asset: { create: jest.fn().mockResolvedValue({}) },
      };

      const uc = new UploadTempAllianceMediaUseCase(profileRepo as any, s3 as any, prisma as any);
      const res = await uc.execute(
        {
          base64Data: Buffer.from('fake-image').toString('base64'),
          contentType: 'image/jpeg',
          filename: 'exterior.jpg',
          propertyUuid: 'prop-77',
          saveToLibrary: true,
        },
        { ownerPmId: 101, isEmployee: true, employeeId: 9, accessLevel: 'ALL' },
      );

      expect(res.assetUuid).toBe(res.mediaUuid);
      expect(res.previewUrl).toBe('https://signed.example.com/photo.jpg');
      expect(prisma.upward_alliance_media_asset.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          pmId: 101,
          propertyId: 77,
          propertyUuid: 'prop-77',
          uploadedByEmployeeId: 9,
          label: 'exterior.jpg',
        }),
      });
    });

    it('merges library assets and past listing media deduplicated by storageKey with signed URLs', async () => {
      const prisma = {
        upward_alliance_media_asset: {
          findMany: jest.fn().mockResolvedValue([
            {
              uuid: 'asset-1',
              storageKey: 'alliance/shared.jpg',
              publicUrl: 'https://cdn.example.com/shared.jpg',
              mimeType: 'image/jpeg',
              fileSize: 1200,
              propertyUuid: 'prop-1',
              label: 'Living Room',
              createdAt: new Date('2026-12-28T10:00:00Z'),
            },
          ]),
        },
        upward_alliance_listing_media: {
          findMany: jest.fn().mockResolvedValue([
            {
              storageKey: 'alliance/shared.jpg',
              publicUrl: 'https://cdn.example.com/shared.jpg',
              mimeType: 'image/jpeg',
              fileSize: 1200,
              createdAt: new Date('2026-12-27T10:00:00Z'),
              listing: { title: 'Flat 1A', targetProperty: { uuid: 'prop-1' } },
            },
            {
              storageKey: 'alliance/old-kitchen.jpg',
              publicUrl: 'https://cdn.example.com/old-kitchen.jpg',
              mimeType: 'image/jpeg',
              fileSize: 1500,
              createdAt: new Date('2026-12-26T10:00:00Z'),
              listing: { title: 'Flat 2B', targetProperty: { uuid: 'prop-2' } },
            },
          ]),
        },
      };
      const s3 = {
        getDownloadUrl: jest.fn(async (key: string) => `https://signed.example.com/${key}`),
      };

      const uc = new ListAllianceMediaLibraryUseCase(prisma as any, s3 as any);
      const res = await uc.execute(principalActor);

      expect(res.items).toHaveLength(2);
      expect(res.items[0]!.assetUuid).toBe('asset-1');
      expect(res.items[0]!.source).toBe('LIBRARY');
      expect(res.items[0]!.previewUrl).toBe('https://signed.example.com/alliance/shared.jpg');
      expect(res.items[1]!.assetUuid).toBeNull();
      expect(res.items[1]!.source).toBe('LISTING');
      expect(res.items[1]!.propertyUuid).toBe('prop-2');
    });

    it('skips S3 delete on DeleteAllianceMediaAssetUseCase when a listing still references storageKey, deletes when unreferenced', async () => {
      const s3 = { deleteObject: jest.fn().mockResolvedValue(undefined) };
      const prisma = {
        upward_alliance_media_asset: {
          findFirst: jest.fn().mockResolvedValue({
            id: 5,
            uuid: 'asset-5',
            pmId: 101,
            propertyId: null,
            storageKey: 'alliance/shared.jpg',
          }),
          delete: jest.fn().mockResolvedValue({}),
          count: jest.fn().mockResolvedValue(0),
        },
        upward_alliance_listing_media: {
          count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
        },
      };

      const uc = new DeleteAllianceMediaAssetUseCase(prisma as any, s3 as any);

      const first = await uc.execute('asset-5', principalActor);
      expect(first).toEqual({ success: true, deletedFromStorage: false });
      expect(s3.deleteObject).not.toHaveBeenCalled();

      const second = await uc.execute('asset-5', principalActor);
      expect(second).toEqual({ success: true, deletedFromStorage: true });
      expect(s3.deleteObject).toHaveBeenCalledWith('alliance/shared.jpg');
    });

    it('skips S3 delete on DeleteAllianceListingMediaUseCase when the photo still exists in the Media Library', async () => {
      const profileRepo = { findByPmId: jest.fn().mockResolvedValue({ id: 1, pmId: 101, isEnabled: true }) };
      const listingRepo = {
        findByUuid: jest.fn().mockResolvedValue({ id: 50, uuid: 'listing-50', pmId: 101, title: 'Flat 1A', status: 'PUBLISHED' }),
      };
      const mediaRepo = {
        findByUuid: jest.fn().mockResolvedValue({ id: 90, uuid: 'media-90', listingId: 50, storageKey: 'alliance/in-library.jpg' }),
        delete: jest.fn().mockResolvedValue(undefined),
        reindexSortOrders: jest.fn().mockResolvedValue(undefined),
      };
      const s3Service = { deleteObject: jest.fn().mockResolvedValue(undefined) };
      const activityLog = { log: jest.fn().mockResolvedValue(undefined) };
      const prisma = {
        upward_alliance_listing_media: { count: jest.fn().mockResolvedValue(0) },
        upward_alliance_media_asset: { count: jest.fn().mockResolvedValue(1) },
      };

      const uc = new DeleteAllianceListingMediaUseCase(
        profileRepo as any,
        listingRepo as any,
        mediaRepo as any,
        s3Service as any,
        activityLog as any,
        prisma as any,
      );

      const res = await uc.execute('listing-50', 'media-90', principalActor);
      expect(res).toEqual({ success: true });
      expect(s3Service.deleteObject).not.toHaveBeenCalled();
    });
  });

  describe('PENDING_APPROVAL Gate, 1-Click Approval, and Guest Account Claim', () => {
    it('creates auto-prepared Stage-1 offer as PENDING_APPROVAL and merges S3 HTML template', async () => {
      const htmlKey = 'pm-docs/templates/pm_101/lease.html';
      const createdPayloads: any[] = [];
      const referralUpdate = jest.fn();
      const tx = {
        upward_alliance_offer: {
          create: jest.fn().mockImplementation(async ({ data }: any) => {
            createdPayloads.push(data);
            return { uuid: 'offer-1', totalPackageAmount: data.totalPackageAmount, status: data.status };
          }),
        },
        upward_alliance_referral: { update: referralUpdate },
      };
      const prisma = {
        upward_alliance_offer: {},
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 7,
            status: 'ACTIVE',
            stage: 'INTERESTED',
            clientName: 'Ada Obi',
            clientEmail: 'ada@example.com',
            clientPhone: '+2348011112222',
            referringPmId: 101,
            offers: [],
            listing: {
              id: 50,
              pmId: 101,
              title: 'Flat 2B',
              price: 3000000,
              currency: 'NGN',
              address: '10 Admiralty Way',
              city: 'Lekki',
              state: 'Lagos',
              packageFees: [{ label: 'Caution Fee', category: 'CAUTION', amount: 300000 }],
              documentTemplateId: 9,
              coBrokerCommissionType: 'FIXED',
              coBrokerCommissionRate: 0,
              subAgentCommissionRate: 0,
            },
          }),
        },
        upward_alliance_pm_profile: {
          findUnique: jest.fn().mockResolvedValue({
            pmId: 101,
            companyName: 'Prime Estates',
            email: 'leasing@prime.ng',
            phone: '+2348099990000',
            parentProfileId: null,
            subAgentStatus: null,
            verificationStatus: 'VERIFIED',
            parentProfile: null,
          }),
        },
        upward_pm_document_template: {
          findFirst: jest.fn().mockResolvedValue({ name: 'Residential Lease', content: htmlKey }),
        },
        $transaction: jest.fn().mockImplementation(async (fn: any) => fn(tx)),
      };
      const s3 = {
        getFileContent: jest.fn().mockResolvedValue('<p>Tenant: {{tenant_name}} | Start: {{lease_start_date}}</p>'),
      };

      const res = await autoGenerateStage1OfferIfConfigured(prisma as any, 7, s3 as any);
      expect(s3.getFileContent).toHaveBeenCalledWith(htmlKey);
      expect(res?.uuid).toBe('offer-1');
      expect(createdPayloads[0].status).toBe('PENDING_APPROVAL');
      expect(createdPayloads[0].contractContent).toContain('Tenant: Ada Obi');
      expect(createdPayloads[0].contractContent).not.toContain('{{lease_start_date}}');
      expect(referralUpdate).not.toHaveBeenCalled();
    });

    it('approves PENDING_APPROVAL offer to SENT and rejects archived listings', async () => {
      const txOfferUpdate = jest.fn().mockResolvedValue({
        id: 55,
        status: 'SENT',
        totalPackageAmount: 3300000,
        items: [],
      });
      const txRefUpdate = jest.fn().mockResolvedValue({});
      const prisma = {
        upward_alliance_offer: {},
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 7,
            uuid: 'ref-7',
            status: 'ACTIVE',
            stage: 'INTERESTED',
            clientName: 'Ada Obi',
            clientEmail: 'ada@example.com',
            shareToken: 'tok-7',
            referringPmId: 101,
            listing: { id: 50, uuid: 'l-50', pmId: 101, title: 'Flat 2B', status: 'PUBLISHED' },
            offers: [{ id: 55, status: 'PENDING_APPROVAL' }],
          }),
        },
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
        $transaction: jest.fn().mockImplementation(async (fn: any) =>
          fn({
            upward_alliance_offer: { update: txOfferUpdate },
            upward_alliance_referral: { update: txRefUpdate },
          }),
        ),
      };

      const uc = new ApproveAllianceOfferUseCase(prisma as any);
      const approved = await uc.execute('ref-7', principalActor);
      expect(approved.status).toBe('SENT');
      expect(txRefUpdate).toHaveBeenCalledWith({ where: { id: 7 }, data: { stage: 'APPLICATION' } });

      prisma.upward_alliance_referral.findUnique.mockResolvedValueOnce({
        id: 7,
        status: 'ACTIVE',
        listing: { id: 50, pmId: 101, status: 'ARCHIVED' },
        offers: [{ id: 55, status: 'PENDING_APPROVAL' }],
      });
      await expect(uc.execute('ref-7', principalActor)).rejects.toThrow(BadRequestException);
    });

    it('blocks SignAllianceOfferUseCase when offer is PENDING_APPROVAL', async () => {
      const prisma = {
        upward_user: {
          findFirst: jest.fn().mockResolvedValue({ id: 9, email: 'ada@example.com', phone: null }),
        },
        upward_alliance_referral: {
          findUnique: jest.fn().mockResolvedValue({
            id: 7,
            uuid: 'ref-7',
            matchedUserId: 9,
            listing: { title: 'Flat 2B', pmId: 101, status: 'PUBLISHED' },
            offers: [{ id: 55, status: 'PENDING_APPROVAL' }],
          }),
        },
      };
      const enc = { decrypt: (v: string) => v };
      const uc = new SignAllianceOfferUseCase(prisma as any, enc as any);
      await expect(
        uc.execute('ref-7', { signedByName: 'Ada Obi' }, 9),
      ).rejects.toThrow(BadRequestException);
    });

    it('activates unclaimed guest account and refuses to overwrite already-claimed account', async () => {
      const jwt = new JwtService();
      const validClaimToken = jwt.sign(
        { sub: 9, token: 'tok-7', purpose: 'ALLIANCE_CLAIM_ACCOUNT' },
        { secret: getGuestClaimSecret(), expiresIn: '7d' },
      );
      const userUpdate = jest.fn().mockResolvedValue({});
      const prisma = {
        upward_user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 9,
            email: 'ada@example.com',
            isFromInvite: true,
            joinedAt: null,
          }),
          update: userUpdate,
        },
      };
      const enc = { decrypt: (v: string) => v };
      const uc = new ClaimGuestAllianceAccountUseCase(prisma as any, enc as any);

      const claimed = await uc.execute('tok-7', {
        claimToken: validClaimToken,
        password: 'StrongPassword123',
      });
      expect(claimed).toEqual({ success: true, email: 'ada@example.com' });
      expect(userUpdate).toHaveBeenCalledTimes(1);

      prisma.upward_user.findUnique.mockResolvedValueOnce({
        id: 9,
        email: 'ada@example.com',
        isFromInvite: false,
        joinedAt: new Date(),
      });
      await expect(
        uc.execute('tok-7', { claimToken: validClaimToken, password: 'StrongPassword123' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
