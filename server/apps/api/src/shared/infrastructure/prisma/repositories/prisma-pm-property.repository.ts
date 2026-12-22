import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IPropertyRepository, PropertyEntity } from '../../../../domains/pm/IPropertyRepository';
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service';

const PROPERTY_DEFAULT_INCLUDE = {
  landlord: true,
  manualAccount: true,
  settlementAccount: true,
  settlementSplitRules: {
    include: {
      manualAccount: true,
    },
  },
  splitProfile: {
    include: {
      items: {
        include: {
          manualAccount: true,
        },
      },
    },
  },
};

@Injectable()
export class PrismaPmPropertyRepository implements IPropertyRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private mapProperty(p: any): PropertyEntity {
    return {
      id: p.id,
      uuid: p.uuid,
      pmId: p.pmId,
      name: p.name,
      address: p.address,
      totalUnits: p.totalUnits,
      propertyType: p.propertyType,
      imageUrl: p.imageUrl,
      country: p.country,
      state: p.state,
      area: p.area,
      landlordId: p.landlordId || null,
      landlordName: p.landlord?.firstName ? this.encryption.decrypt(p.landlord.firstName) + (p.landlord.lastName ? ' ' + this.encryption.decrypt(p.landlord.lastName) : '') : null,
      landlordEmail: p.landlord?.email ? this.encryption.decrypt(p.landlord.email) : null,
      landlordPhone: p.landlord?.phone ? this.encryption.decrypt(p.landlord.phone) : null,
      manualAccountId: p.manualAccountId || null,
      manualAccount: p.manualAccount ? {
        id: p.manualAccount.id,
        uuid: p.manualAccount.uuid,
        accountNumber: p.manualAccount.accountNumber,
        accountName: p.manualAccount.accountName,
        bankName: p.manualAccount.bankName,
        bankCode: p.manualAccount.bankCode,
        isPrimary: p.manualAccount.isPrimary,
        title: p.manualAccount.title,
      } : null,
      settlementSplitRules: p.settlementSplitRules ? p.settlementSplitRules.map((r: any) => ({
        id: r.id,
        uuid: r.uuid,
        lineItemName: r.lineItemName,
        percentage: Number(r.percentage),
        manualAccountId: r.manualAccountId,
        manualAccount: r.manualAccount ? {
          id: r.manualAccount.id,
          uuid: r.manualAccount.uuid,
          accountNumber: r.manualAccount.accountNumber,
          accountName: r.manualAccount.accountName,
          bankName: r.manualAccount.bankName,
          bankCode: r.manualAccount.bankCode,
          isPrimary: r.manualAccount.isPrimary,
          title: r.manualAccount.title,
        } : null,
      })) : [],
      splitProfileId: p.splitProfileId || null,
      splitProfile: p.splitProfile ? {
        id: p.splitProfile.id,
        uuid: p.splitProfile.uuid,
        name: p.splitProfile.name,
        description: p.splitProfile.description,
        mode: p.splitProfile.mode,
        items: p.splitProfile.items ? p.splitProfile.items.map((it: any) => ({
          id: it.id,
          percentage: Number(it.percentage),
          manualAccountId: it.manualAccountId,
          manualAccount: it.manualAccount ? {
            id: it.manualAccount.id,
            uuid: it.manualAccount.uuid,
            accountNumber: it.manualAccount.accountNumber,
            accountName: it.manualAccount.accountName,
            bankName: it.manualAccount.bankName,
            bankCode: it.manualAccount.bankCode,
            title: it.manualAccount.title,
          } : null,
        })) : [],
      } : null,
      settlementAccountId: p.settlementAccountId || null,
      settlementAccount: p.settlementAccount ? {
        id: p.settlementAccount.id,
        uuid: p.settlementAccount.uuid,
        isPrimary: Boolean(p.settlementAccount.isPrimary),
        title: p.settlementAccount.title || null,
      } : null,
    };
  }

  async create(data: Omit<PropertyEntity, 'id' | 'uuid'>): Promise<PropertyEntity> {
    let manualAccountId = data.manualAccountId;
    let settlementAccountId = data.settlementAccountId;
    if (!manualAccountId && !settlementAccountId) {
      const primarySettlementAccount = await (this.prisma as any).upward_settlement_account.findFirst({
        where: { pmId: data.pmId, isPrimary: true },
        select: { id: true, manualAccountId: true },
      });
      if (primarySettlementAccount) {
        settlementAccountId = primarySettlementAccount.id;
        manualAccountId = primarySettlementAccount.manualAccountId;
      } else {
        const primaryAccount = await (this.prisma as any).upward_manual_account.findFirst({
          where: { pmId: data.pmId, isPrimary: true },
          select: { id: true },
        });
        if (primaryAccount) {
          manualAccountId = primaryAccount.id;
        }
      }
    }

    const property = await this.prisma.upward_pm_property.create({
      data: {
        pmId: data.pmId,
        name: data.name,
        address: data.address,
        totalUnits: data.totalUnits,
        propertyType: data.propertyType,
        imageUrl: data.imageUrl,
        country: data.country,
        state: data.state,
        area: data.area,
        landlordId: data.landlordId || undefined,
        manualAccountId: manualAccountId || undefined,
        settlementAccountId: settlementAccountId || undefined,
        splitProfileId: data.splitProfileId || undefined,
      },
      include: PROPERTY_DEFAULT_INCLUDE,
    });

    return this.mapProperty(property);
  }

  async findByPmId(pmId: number): Promise<PropertyEntity[]> {
    const properties = await this.prisma.upward_pm_property.findMany({
      where: { pmId },
      orderBy: { createdAt: 'desc' },
      include: PROPERTY_DEFAULT_INCLUDE,
    });
    return properties.map(p => this.mapProperty(p));
  }

  async findAccessibleByPmId(pmId: number): Promise<PropertyEntity[]> {
    // 1. Get owned properties
    const ownedProperties = await this.prisma.upward_pm_property.findMany({
      where: { pmId },
      orderBy: { createdAt: 'desc' },
      include: PROPERTY_DEFAULT_INCLUDE,
    });

    // 2. Get collaborations (legacy PM-to-PM collaboration)
    const collaborations = await (this.prisma as any).upward_pm_team_collaboration.findMany({
      where: { 
        collaboratorPmId: pmId,
        status: 'ACCEPTED'
      },
    });

    const collabProperties: any[] = [];

    for (const collab of collaborations) {
      if (collab.accessLevel === 'ALL') {
        const ownerProps = await this.prisma.upward_pm_property.findMany({
          where: { pmId: collab.ownerPmId },
          include: PROPERTY_DEFAULT_INCLUDE,
        });
        collabProperties.push(...ownerProps);
      } else {
        const customProps = await (this.prisma as any).upward_pm_property_collaboration.findMany({
          where: { 
            collaboratorPmId: pmId,
            ownerPmId: collab.ownerPmId 
          },
          include: { property: { include: PROPERTY_DEFAULT_INCLUDE } }
        });
        collabProperties.push(...customProps.map((cp: any) => cp.property));
      }
    }

    // 3. Combine and deduplicate
    const allProperties = [...ownedProperties, ...collabProperties];
    const uniqueProperties = Array.from(new Map(allProperties.map(p => [p.id, p])).values());

    // Sort by createdAt desc
    uniqueProperties.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return uniqueProperties.map(p => this.mapProperty(p));
  }

  async findAccessibleForActor(actor: any): Promise<PropertyEntity[]> {
    if (!actor.isEmployee || actor.accessLevel === 'ALL') {
      return this.findByPmId(actor.ownerPmId);
    }

    if (!actor.employeeId) {
      return [];
    }

    const assignedLinks = await (this.prisma as any).upward_pm_employee_property.findMany({
      where: {
        employeeId: actor.employeeId,
        ownerPmId: actor.ownerPmId,
      },
      select: { propertyId: true },
    });

    const propertyIds = assignedLinks.map((al: any) => al.propertyId);
    if (propertyIds.length === 0) return [];

    const properties = await this.prisma.upward_pm_property.findMany({
      where: {
        id: { in: propertyIds },
        pmId: actor.ownerPmId,
      },
      orderBy: { createdAt: 'desc' },
      include: PROPERTY_DEFAULT_INCLUDE,
    });

    return properties.map(p => this.mapProperty(p));
  }

  async findById(id: number): Promise<PropertyEntity | null> {
    const property = await this.prisma.upward_pm_property.findUnique({
      where: { id },
      include: PROPERTY_DEFAULT_INCLUDE,
    });
    return property ? this.mapProperty(property) : null;
  }

  async findByUuid(uuid: string): Promise<PropertyEntity | null> {
    const property = await this.prisma.upward_pm_property.findUnique({
      where: { uuid },
      include: PROPERTY_DEFAULT_INCLUDE,
    });
    return property ? this.mapProperty(property) : null;
  }

  async update(uuid: string, data: Partial<Omit<PropertyEntity, 'id' | 'uuid' | 'pmId'>>): Promise<PropertyEntity> {
    const updateData: any = {};
    for (const [key, value] of Object.entries(data)) {
      if (
        value !== undefined &&
        !['landlordName', 'landlordEmail', 'landlordPhone', 'manualAccount', 'settlementAccount', 'splitProfile', 'settlementSplitRules'].includes(key)
      ) {
        updateData[key] = value;
      }
    }

    const property = await this.prisma.upward_pm_property.update({
      where: { uuid },
      data: updateData,
      include: PROPERTY_DEFAULT_INCLUDE,
    });

    return this.mapProperty(property);
  }

  async hasAccessToProperty(pmId: number, propertyId: number, actor?: any): Promise<boolean> {
    const property = await this.prisma.upward_pm_property.findUnique({
      where: { id: propertyId }
    });

    if (!property) return false;

    if (actor) {
      if (property.pmId !== actor.ownerPmId) return false;
      if (!actor.isEmployee || actor.accessLevel === 'ALL') return true;

      if (!actor.employeeId) return false;
      const employeeProp = await (this.prisma as any).upward_pm_employee_property.findFirst({
        where: {
          propertyId,
          employeeId: actor.employeeId,
          ownerPmId: actor.ownerPmId,
        },
      });
      return !!employeeProp;
    }

    if (property.pmId === pmId) return true;

    // Check team collaboration (ALL access)
    const teamCollab = await (this.prisma as any).upward_pm_team_collaboration.findUnique({
      where: {
        ownerPmId_collaboratorPmId: {
          ownerPmId: property.pmId,
          collaboratorPmId: pmId
        }
      }
    });

    if (teamCollab && teamCollab.status === 'ACCEPTED' && teamCollab.accessLevel === 'ALL') {
      return true;
    }

    // Check specific property collaboration
    const propertyCollab = await (this.prisma as any).upward_pm_property_collaboration.findUnique({
      where: {
        propertyId_collaboratorPmId: {
          propertyId,
          collaboratorPmId: pmId
        }
      }
    });

    if (propertyCollab) return true;

    // Check employee property assignment
    const employeeProp = await (this.prisma as any).upward_pm_employee_property.findFirst({
      where: {
        propertyId,
        employeeId: pmId,
        ownerPmId: property.pmId,
      },
    });

    return !!employeeProp;
  }

  async delete(uuid: string): Promise<boolean> {
    await this.prisma.$transaction(async (tx: any) => {
      const property = await tx.upward_pm_property.findUnique({
        where: { uuid },
        select: { id: true },
      });

      if (property) {
        const now = new Date();
        const linkedWhere = {
          OR: [
            { targetPropertyId: property.id },
            { targetUnit: { propertyId: property.id } },
          ],
        };

        await tx.upward_alliance_listing.updateMany({
          where: {
            ...linkedWhere,
            status: { not: 'ARCHIVED' },
          },
          data: {
            isSourceDeleted: true,
            sourceDeletedAt: now,
            status: 'UNPUBLISHED',
            unpublishedAt: now,
          },
        });

        await tx.upward_alliance_listing.updateMany({
          where: {
            ...linkedWhere,
            status: 'ARCHIVED',
          },
          data: {
            isSourceDeleted: true,
            sourceDeletedAt: now,
          },
        });
      }

      await tx.upward_pm_property.delete({
        where: { uuid },
      });
    });
    return true;
  }
}

