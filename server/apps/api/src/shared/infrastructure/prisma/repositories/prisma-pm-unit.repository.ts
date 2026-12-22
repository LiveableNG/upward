import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IUnitRepository, UnitEntity, RentPaymentEntity } from '../../../../domains/pm/IPropertyRepository';
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service';

const PROPERTY_UNIT_INCLUDE = {
  include: {
    manualAccount: true,
    splitProfile: {
      include: {
        items: {
          include: {
            manualAccount: true,
          },
        },
      },
    },
  },
};

@Injectable()
export class PrismaPmUnitRepository implements IUnitRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async create(data: Omit<UnitEntity, 'id' | 'uuid'>): Promise<UnitEntity> {
    const unit = await this.prisma.upward_pm_unit.create({
      data: {
        propertyId: data.propertyId,
        unitName: data.unitName,
        rentAmount: data.rentAmount,
        rentStartDate: data.rentStartDate,
        rentDueDate: data.rentDueDate,
        rentType: data.rentType,
        managementFee: data.managementFee,
        notes: data.notes,
        currency: data.currency,
        status: data.status,
        tenantId: data.tenantId,
        unitType: data.unitType,
        rentReminderEnabled: data.rentReminderEnabled,
        rentReminderDaysBefore: data.rentReminderDaysBefore,
      },
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      },
    });
    return this.mapUnit(unit);
  }

  async createMany(data: Omit<UnitEntity, 'id' | 'uuid'>[]): Promise<{ count: number }> {
    return this.prisma.upward_pm_unit.createMany({
      data: data.map(unit => ({
        propertyId: unit.propertyId,
        unitName: unit.unitName,
        rentAmount: unit.rentAmount,
        rentStartDate: unit.rentStartDate,
        rentDueDate: unit.rentDueDate,
        rentType: unit.rentType,
        managementFee: unit.managementFee,
        notes: unit.notes,
        currency: unit.currency,
        status: unit.status,
        tenantId: unit.tenantId,
        unitType: unit.unitType,
        rentReminderEnabled: unit.rentReminderEnabled,
        rentReminderDaysBefore: unit.rentReminderDaysBefore,
      })),
    });
  }

  private mapUnit(u: any): UnitEntity {
    const rentStartDate = u.rentStartDate;
    const rentDueDate = u.rentDueDate;

    return {
      ...u,
      rentStartDate,
      rentDueDate,
      propertyUuid: u.property?.uuid,
      tenant: u.tenant ? {
        id: u.tenant.id,
        uuid: u.tenant.uuid,
        pmId: u.tenant.pmId,
        commercialName: u.tenant.commercialNameEncrypted ? this.encryption.decrypt(u.tenant.commercialNameEncrypted) : null,
        firstName: u.tenant.firstNameEncrypted ? this.encryption.decrypt(u.tenant.firstNameEncrypted) : null,
        lastName: u.tenant.lastNameEncrypted ? this.encryption.decrypt(u.tenant.lastNameEncrypted) : null,
        email: u.tenant.emailEncrypted ? this.encryption.decrypt(u.tenant.emailEncrypted) : null,
        phone: u.tenant.phoneEncrypted ? this.encryption.decrypt(u.tenant.phoneEncrypted) : null,
        inviteStatus: u.tenant.inviteStatus,
        inviteSentAt: u.tenant.inviteSentAt,
        hasReceivedWelcomeTemplate: u.tenant.hasReceivedWelcomeTemplate
      } : null,
      isSynced: u.isSynced,
      userPropertyUuid: u.userPropertyUuid
    } as any;
  }

  async findByUuid(uuid: string): Promise<UnitEntity | null> {
    const unit = await this.prisma.upward_pm_unit.findUnique({
      where: { uuid },
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      },
    });
    return unit ? this.mapUnit(unit) : null;
  }

  async findByPropertyId(propertyId: number): Promise<UnitEntity[]> {
    const units = await this.prisma.upward_pm_unit.findMany({
      where: { propertyId },
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      },
      orderBy: { unitName: 'asc' },
    });
    return units.map(u => this.mapUnit(u));
  }

  async findByPmId(pmId: number): Promise<UnitEntity[]> {
    const units = await this.prisma.upward_pm_unit.findMany({
      where: {
        property: { pmId },
      },
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      },
      orderBy: { unitName: 'asc' },
    });
    return units.map(u => this.mapUnit(u));
  }

  async findAccessibleByPmId(pmId: number): Promise<UnitEntity[]> {
    const teamCollabs = await (this.prisma as any).upward_pm_team_collaboration.findMany({
      where: { collaboratorPmId: pmId, status: 'ACCEPTED', accessLevel: 'ALL' }
    });
    
    const ownerPmIds = teamCollabs.map((tc: any) => tc.ownerPmId);
    
    const propCollabs = await (this.prisma as any).upward_pm_property_collaboration.findMany({
      where: { collaboratorPmId: pmId }
    });
    
    const collabPropertyIds = propCollabs.map((pc: any) => pc.propertyId);

    const units = await this.prisma.upward_pm_unit.findMany({
      where: {
        OR: [
          { property: { pmId } },
          { property: { pmId: { in: ownerPmIds } } },
          { propertyId: { in: collabPropertyIds } }
        ]
      },
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      },
      orderBy: { unitName: 'asc' },
    });

    return units.map(u => this.mapUnit(u));
  }

  async findAccessibleForActor(actor: any): Promise<UnitEntity[]> {
    let whereClause: any = {};

    if (!actor.isEmployee || actor.accessLevel === 'ALL') {
      whereClause = { property: { pmId: actor.ownerPmId } };
    } else {
      if (!actor.employeeId) return [];

      const assignedLinks = await (this.prisma as any).upward_pm_employee_property.findMany({
        where: {
          employeeId: actor.employeeId,
          ownerPmId: actor.ownerPmId,
        },
        select: { propertyId: true },
      });

      const propertyIds = assignedLinks.map((al: any) => al.propertyId);
      if (propertyIds.length === 0) return [];

      whereClause = {
        propertyId: { in: propertyIds },
        property: { pmId: actor.ownerPmId },
      };
    }

    const units = await this.prisma.upward_pm_unit.findMany({
      where: whereClause,
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1,
        },
      },
      orderBy: { unitName: 'asc' },
    });

    return units.map(u => this.mapUnit(u));
  }


  async update(uuid: string, data: any): Promise<UnitEntity> {
    const allowedFields = [
      'unitName', 'rentAmount', 'rentStartDate', 'rentDueDate', 
      'rentType', 'managementFee', 'notes', 'currency', 'status', 'tenantId',
      'isSynced', 'userPropertyUuid', 'unitType', 'rentReminderEnabled', 'rentReminderDaysBefore',
      'pendingInitialPrAmount'
    ];
    
    const updateData: any = {};
    
    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        updateData[key] = data[key];
      }
    }

    if (updateData.rentStartDate) {
      updateData.rentStartDate = new Date(updateData.rentStartDate);
    }
    if (updateData.rentDueDate) {
      updateData.rentDueDate = new Date(updateData.rentDueDate);
    }

    const propertyFields = ['address', 'state', 'country', 'area'];
    const propertyUpdate: any = {};
    let hasPropertyUpdate = false;

    for (const key of propertyFields) {
      if (data[key] !== undefined) {
        propertyUpdate[key] = data[key];
        hasPropertyUpdate = true;
      }
    }

    if (hasPropertyUpdate) {
      updateData.property = {
        update: propertyUpdate
      };
    }

    const unit = await this.prisma.upward_pm_unit.update({
      where: { uuid },
      data: updateData,
      include: {
        property: PROPERTY_UNIT_INCLUDE,
        tenant: true,
        rentPayments: {
          where: { status: 'SUCCESS' },
          orderBy: { periodEnd: 'desc' },
          take: 1
        }
      }
    });

    return this.mapUnit(unit);
  }

  async delete(uuid: string): Promise<boolean> {
    await this.prisma.$transaction(async (tx: any) => {
      const unit = await tx.upward_pm_unit.findUnique({
        where: { uuid },
        select: { id: true },
      });

      if (unit) {
        const now = new Date();

        await tx.upward_alliance_listing.updateMany({
          where: {
            targetUnitId: unit.id,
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
            targetUnitId: unit.id,
            status: 'ARCHIVED',
          },
          data: {
            isSourceDeleted: true,
            sourceDeletedAt: now,
          },
        });
      }

      await tx.upward_pm_unit.delete({
        where: { uuid },
      });
    });
    return true;
  }

  async getRentPayments(unitUuid: string): Promise<RentPaymentEntity[]> {
    const payments = await this.prisma.upward_pm_rent_payment.findMany({
      where: { unit: { uuid: unitUuid } },
      include: { tenant: true },
      orderBy: { paymentDate: 'desc' }
    });
    return payments.map(p => ({
      ...p,
      tenant: p.tenant ? {
        commercialName: p.tenant.commercialNameEncrypted ? this.encryption.decrypt(p.tenant.commercialNameEncrypted) : '',
        firstName: p.tenant.firstNameEncrypted ? this.encryption.decrypt(p.tenant.firstNameEncrypted) : '',
        lastName: p.tenant.lastNameEncrypted ? this.encryption.decrypt(p.tenant.lastNameEncrypted) : '',
      } : undefined
    }));
  }

  async addRentPayment(unitUuid: string, data: any): Promise<RentPaymentEntity> {
    const unit = await this.prisma.upward_pm_unit.findUnique({
      where: { uuid: unitUuid }
    });
    if (!unit) throw new Error('Unit not found');

    return this.prisma.upward_pm_rent_payment.create({
      data: {
        ...data,
        unitId: unit.id,
        rentAmountAtPayment: data.rentAmountAtPayment !== undefined ? data.rentAmountAtPayment : unit.rentAmount
      }
    });
  }
  
  async updateRentPayment(paymentUuid: string, data: any): Promise<RentPaymentEntity> {
    const payment = await this.prisma.upward_pm_rent_payment.update({
      where: { uuid: paymentUuid },
      data: {
        ...data,
        paymentDate: data.paymentDate ? new Date(data.paymentDate) : undefined,
        periodStart: data.periodStart !== undefined ? (data.periodStart ? new Date(data.periodStart) : null) : undefined,
        periodEnd: data.periodEnd !== undefined ? (data.periodEnd ? new Date(data.periodEnd) : null) : undefined,
      },
      include: { tenant: true }
    });

    return {
      ...payment,
      tenant: payment.tenant ? {
        commercialName: payment.tenant.commercialNameEncrypted ? this.encryption.decrypt(payment.tenant.commercialNameEncrypted) : '',
        firstName: payment.tenant.firstNameEncrypted ? this.encryption.decrypt(payment.tenant.firstNameEncrypted) : '',
        lastName: payment.tenant.lastNameEncrypted ? this.encryption.decrypt(payment.tenant.lastNameEncrypted) : '',
      } : undefined
    };
  }

  async deleteRentPayment(paymentUuid: string): Promise<boolean> {
    await this.prisma.upward_pm_rent_payment.delete({
      where: { uuid: paymentUuid }
    });
    return true;
  }
}
