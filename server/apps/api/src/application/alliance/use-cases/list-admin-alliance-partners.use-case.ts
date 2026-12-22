/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';

@Injectable()
export class ListAdminAlliancePartnersUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (!trimmed || !trimmed.includes(':')) return trimmed || null;
    try {
      return this.encryption.decrypt(trimmed).trim() || null;
    } catch {
      return trimmed;
    }
  }

  async execute(params?: { search?: string; source?: string; enabled?: string }) {
    const where: any = {};
    if (params?.source && ['UPWARD_PM', 'GOOD_TENANTS', 'ALLIANCE_DIRECT'].includes(params.source)) {
      where.source = params.source;
    }
    if (params?.enabled === 'true') where.isEnabled = true;
    if (params?.enabled === 'false') where.isEnabled = false;

    const rows = await (this.prisma as any).upward_alliance_pm_profile.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 150,
      include: {
        pm: {
          select: {
            uuid: true,
            firstName: true,
            lastName: true,
            businessName: true,
            email: true,
            phone: true,
          },
        },
        company: {
          select: { uuid: true, name: true, status: true, isPreVetted: true },
        },
        parentProfile: {
          select: { uuid: true, displayName: true, companyName: true },
        },
      },
    });

    const formatted = rows.map((row: any) => {
      const pmFirst = this.safeDecrypt(row.pm?.firstName) || '';
      const pmLast = this.safeDecrypt(row.pm?.lastName) || '';
      const pmFull = `${pmFirst} ${pmLast}`.trim() || null;
      const pmBiz = this.safeDecrypt(row.pm?.businessName);
      const pmEmail = this.safeDecrypt(row.pm?.email);
      const pmPhone = this.safeDecrypt(row.pm?.phone);

      return {
        uuid: row.uuid,
        pmId: row.pmId,
        pmUuid: row.pm?.uuid || null,
        source: row.source || 'UPWARD_PM',
        displayName: row.displayName || pmFull || pmBiz || 'Unnamed Partner',
        companyName: row.companyName || row.company?.name || pmBiz || null,
        email: row.email || pmEmail || null,
        phone: row.phone || pmPhone || null,
        isEnabled: Boolean(row.isEnabled),
        verificationStatus: row.verificationStatus || 'UNVERIFIED',
        verificationMethod: row.verificationMethod || null,
        subAgentStatus: row.subAgentStatus || null,
        parentProfileId: row.parentProfileId || null,
        parentName: row.parentProfile?.companyName || row.parentProfile?.displayName || null,
        company: row.company || null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });

    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      return formatted.filter(
        (item: any) =>
          (item.displayName || '').toLowerCase().includes(q) ||
          (item.companyName || '').toLowerCase().includes(q) ||
          (item.email || '').toLowerCase().includes(q),
      );
    }

    return formatted;
  }
}
