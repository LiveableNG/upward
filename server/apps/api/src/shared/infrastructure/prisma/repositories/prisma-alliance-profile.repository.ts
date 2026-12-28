import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IAllianceProfileRepository } from '../../../../domains/alliance/alliance.repository.interface';
import {
  AllianceIdentitySource,
  AlliancePmProfileEntity,
} from '../../../../domains/alliance/alliance.entity';

@Injectable()
export class PrismaAllianceProfileRepository implements IAllianceProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapProfile(raw: any): AlliancePmProfileEntity {
    return {
      id: raw.id,
      uuid: raw.uuid,
      pmId: raw.pmId,
      source: (raw.source as AllianceIdentitySource) || 'UPWARD_PM',
      externalPmId: raw.externalPmId ?? null,
      displayName: raw.displayName ?? null,
      email: raw.email ?? null,
      phone: raw.phone ?? null,
      companyName: raw.companyName ?? null,
      avatarUrl: raw.avatarUrl ?? null,
      verificationStatus: raw.verificationStatus ?? 'UNVERIFIED',
      verificationMethod: raw.verificationMethod ?? null,
      verifiedAt: raw.verifiedAt ?? null,
      niesvNumber: raw.niesvNumber ?? null,
      verificationDocUrl: raw.verificationDocUrl ?? null,
      companyId: raw.companyId ?? null,
      companyMembershipStatus: raw.companyMembershipStatus ?? null,
      parentProfileId: raw.parentProfileId ?? null,
      subAgentStatus: raw.subAgentStatus ?? null,
      principalSlug: raw.principalSlug ?? null,
      isEnabled: raw.isEnabled,
      enabledAt: raw.enabledAt,
      disabledAt: raw.disabledAt,
      pmTitle: raw.pmTitle,
      bio: raw.bio,
      selectedWorkspaceMode: raw.selectedWorkspaceMode ?? null,
      workspaceModeSelectedAt: raw.workspaceModeSelectedAt ?? null,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  async findByPmId(pmId: number): Promise<AlliancePmProfileEntity | null> {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId },
    });
    return profile ? this.mapProfile(profile) : null;
  }

  async findByPmUuid(pmUuid: string): Promise<AlliancePmProfileEntity | null> {
    const pm = await this.prisma.upward_property_manager.findUnique({
      where: { uuid: pmUuid },
      select: { id: true },
    });
    if (!pm) return null;
    return this.findByPmId(pm.id);
  }

  async findByExternalIdentity(
    source: AllianceIdentitySource,
    externalPmId: string,
  ): Promise<AlliancePmProfileEntity | null> {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findFirst({
      where: { source, externalPmId },
    });
    return profile ? this.mapProfile(profile) : null;
  }

  async ensureProfile(pmId: number): Promise<AlliancePmProfileEntity> {
    let profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId },
    });
    if (!profile) {
      profile = await (this.prisma as any).upward_alliance_pm_profile.create({
        data: {
          pmId,
          source: 'UPWARD_PM',
          isEnabled: false,
        },
      });
    }
    return this.mapProfile(profile);
  }

  async update(
    pmId: number,
    data: Partial<Omit<AlliancePmProfileEntity, 'id' | 'uuid' | 'pmId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<AlliancePmProfileEntity> {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.upsert({
      where: { pmId },
      create: {
        pmId,
        source: data.source ?? 'UPWARD_PM',
        externalPmId: data.externalPmId ?? null,
        displayName: data.displayName ?? null,
        email: data.email ?? null,
        phone: data.phone ?? null,
        companyName: data.companyName ?? null,
        avatarUrl: data.avatarUrl ?? null,
        isEnabled: data.isEnabled ?? false,
        enabledAt: data.enabledAt,
        disabledAt: data.disabledAt,
        pmTitle: data.pmTitle,
        bio: data.bio,
      },
      update: {
        ...(data.source !== undefined ? { source: data.source } : {}),
        ...(data.externalPmId !== undefined ? { externalPmId: data.externalPmId } : {}),
        ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.companyName !== undefined ? { companyName: data.companyName } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(data.isEnabled !== undefined ? { isEnabled: data.isEnabled } : {}),
        ...(data.enabledAt !== undefined ? { enabledAt: data.enabledAt } : {}),
        ...(data.disabledAt !== undefined ? { disabledAt: data.disabledAt } : {}),
        ...(data.pmTitle !== undefined ? { pmTitle: data.pmTitle } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
      },
    });
    return this.mapProfile(profile);
  }
}
