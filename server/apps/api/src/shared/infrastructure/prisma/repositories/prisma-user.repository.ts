import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import { User, UserRepository } from '../../../../domains/users/user.repository'
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service'

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private readonly defaultPropertyInclude = {
    location: true,
    company: true,
    manager: true,
    pm: {
      include: {
        manualAccounts: true,
        settlementAccounts: { include: { manualAccount: true } },
      },
    },
    subaccount: true,
    dedicatedAccounts: true,
    manualAccount: true,
    pmUnit: {
      include: {
        property: {
          include: {
            manualAccount: true,
            settlementAccount: { include: { manualAccount: true } },
            pm: {
              include: {
                manualAccounts: true,
                settlementAccounts: { include: { manualAccount: true } },
              },
            },
          },
        },
        rentPayments: {
          where: { status: 'SUCCESS' as const },
          orderBy: { periodEnd: 'desc' as const },
          take: 1,
        },
      },
    },
  };

  private get defaultUserInclude() {
    return {
      properties: {
        include: this.defaultPropertyInclude,
      },
      companyUsers: {
        include: {
          company: true,
        },
      },
      coResidentMemberships: {
        where: { status: 'ACTIVE' as const },
        orderBy: { approvedAt: 'desc' as const },
        include: {
          userProperty: {
            include: {
              ...this.defaultPropertyInclude,
              user: {
                select: {
                  id: true,
                  uuid: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
        },
      },
    };
  }

  private mapPropertyToDomain(p: any, membership?: any) {
    const isPmConnected = Boolean(
      p.isVerified && (p.pmId || p.companyId || p.platformId),
    );
    const isGtLinked = Boolean(p.isVerified && p.externalUnitId);
    const isCoResident = Boolean(membership);
    const permissions = isCoResident
      ? {
          canPayRent: Boolean(membership.canPayRent),
          canSaveRent: Boolean(membership.canSaveRent),
          canAccessComplaintsAndVisitors: Boolean(
            membership.canAccessComplaintsAndVisitors,
          ),
          canAccessBillsAndDocuments: Boolean(
            membership.canAccessBillsAndDocuments,
          ),
        }
      : {
          canPayRent: true,
          canSaveRent: true,
          canAccessComplaintsAndVisitors: true,
          canAccessBillsAndDocuments: true,
        };
    const mainResidentUser = p.user;
    const mainResidentName = isCoResident && mainResidentUser
      ? [
          mainResidentUser.firstName
            ? this.encryption.decrypt(mainResidentUser.firstName)
            : '',
          mainResidentUser.lastName
            ? this.encryption.decrypt(mainResidentUser.lastName)
            : '',
        ]
          .filter(Boolean)
          .join(' ')
          .trim() || undefined
      : undefined;

    return {
      id: p.id,
      uuid: p.uuid,
      rentStartDate: p.pmUnit?.rentPayments?.[0]?.periodStart
        ? p.pmUnit.rentPayments[0].periodStart
        : p.rentStartDate,
      rentEndDate: p.pmUnit?.rentPayments?.[0]?.periodEnd
        ? p.pmUnit.rentPayments[0].periodEnd
        : p.rentEndDate,
      rentAmount: p.rentAmount,
      amountPaid: p.amountPaid,
      amountRemaining: p.amountRemaining,
      initialAmountPaid: p.initialAmountPaid ?? 0,
      isFirstRent: !!p.isFirstRent,
      currency: p.currency,
      location: p.location,
      blockName: p.blockName || undefined,
      unitName: p.pmUnit?.unitName || p.unitName || undefined,
      residentType: p.residentType === 'LANDLORD' ? 'LANDLORD' : 'TENANT',
      connectionEntryMethod: p.connectionEntryMethod || undefined,
      membershipRole: isCoResident ? 'CO_RESIDENT' : 'MAIN_RESIDENT',
      coResidentUuid: isCoResident ? membership.uuid : undefined,
      mainResidentName,
      coResidentAccessPreset: isCoResident ? membership.accessPreset : undefined,
      coResidentPermissions: isCoResident ? permissions : undefined,
      canAccessMyHome:
        isGtLinked &&
        (permissions.canAccessComplaintsAndVisitors ||
          permissions.canAccessBillsAndDocuments),
      canAccessLoans: isPmConnected,
      isManaged:
        !!(p.pmId && p.isVerified) ||
        !!((p.company?.platformId || p.platformId) && p.isVerified),
      isVerified: !!p.isVerified,
      isPmVerified: p.pm ? !!p.pm.isVerified : false,
      isPlatformLinked: !!(p.company?.platformId || p.platformId),
      externalUnitId: p.externalUnitId ?? undefined,
      isPastTenancy: p.isPastTenancy,
      verificationStatus: p.verificationStatus,
      rejectionReason: p.rejectionReason,
      updatedAt: p.updatedAt,
      manager: p.manager
        ? {
            ...p.manager,
            firstName: p.manager.firstName
              ? this.encryption.decrypt(p.manager.firstName)
              : undefined,
            lastName: p.manager.lastName
              ? this.encryption.decrypt(p.manager.lastName)
              : undefined,
            email: p.manager.email
              ? this.encryption.decrypt(p.manager.email)
              : undefined,
            phone: p.manager.phone
              ? this.encryption.decrypt(p.manager.phone)
              : undefined,
          }
        : p.pm
          ? {
              id: p.pm.id,
              uuid: p.pm.uuid,
              firstName: this.encryption.decrypt(p.pm.firstName),
              lastName: this.encryption.decrypt(p.pm.lastName),
              email: this.encryption.decrypt(p.pm.email),
              phone: p.pm.phone ? this.encryption.decrypt(p.pm.phone) : undefined,
              passwordHash: p.pm.passwordHash,
            }
          : undefined,
      company: p.company
        ? {
            ...p.company,
            name: p.company.name
              ? this.encryption.decrypt(p.company.name)
              : undefined,
            email: p.company.email
              ? this.encryption.decrypt(p.company.email)
              : undefined,
            phone: p.company.phone
              ? this.encryption.decrypt(p.company.phone)
              : undefined,
          }
        : p.pm && p.pm.businessName
          ? {
              name: this.encryption.decrypt(p.pm.businessName),
            }
          : undefined,
      subaccount: p.subaccount
        ? {
            subaccountCode: p.subaccount.subaccountCode,
            accountNumber: p.subaccount.accountNumber,
            bankCode: p.subaccount.bankCode,
            businessName: p.subaccount.businessName,
          }
        : undefined,
      dedicatedAccount: (() => {
        const d = Array.isArray(p.dedicatedAccounts)
          ? p.dedicatedAccounts.find((acc: any) => acc.isDefault) ||
            p.dedicatedAccounts[0]
          : p.dedicatedAccount;
        return d
          ? {
              accountNumber: d.accountNumber,
              accountName: d.accountName,
              bankName: d.bankName,
              bankCode: d.bankCode,
              bankSlug: d.bankSlug,
              isDefault: d.isDefault,
            }
          : undefined;
      })(),
      dedicatedAccounts: Array.isArray(p.dedicatedAccounts)
        ? p.dedicatedAccounts.map((d: any) => ({
            accountNumber: d.accountNumber,
            accountName: d.accountName,
            bankName: d.bankName,
            bankCode: d.bankCode,
            bankSlug: d.bankSlug,
            isDefault: d.isDefault,
          }))
        : [],
      manualAccount: p.manualAccount
        ? {
            accountNumber: p.manualAccount.accountNumber,
            accountName: p.manualAccount.accountName,
            bankName: p.manualAccount.bankName,
            bankCode: p.manualAccount.bankCode,
          }
        : undefined,
      pmManualAccount: (() => {
        const directManual =
          p.pmUnit?.property?.settlementAccount?.manualAccount ||
          p.pmUnit?.property?.manualAccount;
        if (directManual && directManual.accountNumber) {
          return {
            accountNumber: directManual.accountNumber,
            accountName: directManual.accountName,
            bankName: directManual.bankName,
            bankCode: directManual.bankCode,
          };
        }
        const pmSettlementAccounts =
          p.pmUnit?.property?.pm?.settlementAccounts ||
          p.pm?.settlementAccounts ||
          [];
        const primarySettlement =
          pmSettlementAccounts.find((a: any) => a.isPrimary) ||
          pmSettlementAccounts[0];
        if (
          primarySettlement?.manualAccount &&
          primarySettlement.manualAccount.accountNumber
        ) {
          return {
            accountNumber: primarySettlement.manualAccount.accountNumber,
            accountName: primarySettlement.manualAccount.accountName,
            bankName: primarySettlement.manualAccount.bankName,
            bankCode: primarySettlement.manualAccount.bankCode,
          };
        }
        const pmAccounts =
          p.pmUnit?.property?.pm?.manualAccounts || p.pm?.manualAccounts || [];
        const primaryAccount =
          pmAccounts.find((a: any) => a.isPrimary) || pmAccounts[0];
        if (primaryAccount && primaryAccount.accountNumber) {
          return {
            accountNumber: primaryAccount.accountNumber,
            accountName: primaryAccount.accountName,
            bankName: primaryAccount.bankName,
            bankCode: primaryAccount.bankCode,
          };
        }
        if (p.manualAccount && p.manualAccount.accountNumber) {
          return {
            accountNumber: p.manualAccount.accountNumber,
            accountName: p.manualAccount.accountName,
            bankName: p.manualAccount.bankName,
            bankCode: p.manualAccount.bankCode,
          };
        }
        return undefined;
      })(),
    };
  }

  private buildOrderedProperties(model: any): any[] {
    const owned = (model.properties || []).map((p: any) =>
      this.mapPropertyToDomain(p),
    );
    const ownedIds = new Set(owned.map((p: any) => p.id));
    const coResidentProps = (model.coResidentMemberships || [])
      .filter(
        (m: any) =>
          m.userProperty &&
          !m.userProperty.isPastTenancy &&
          !ownedIds.has(m.userProperty.id),
      )
      .map((m: any) => this.mapPropertyToDomain(m.userProperty, m));

    const rank = (prop: any) => {
      if (prop.isPastTenancy) return 5;
      if (prop.isManaged && prop.membershipRole === 'MAIN_RESIDENT') return 0;
      if (prop.isManaged && prop.membershipRole === 'CO_RESIDENT') return 1;
      if (prop.membershipRole === 'CO_RESIDENT') return 2;
      return 3;
    };

    return [...owned, ...coResidentProps].sort((a, b) => rank(a) - rank(b));
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toDomain(model: any): User {
    return {
      id: model.id,
      uuid: model.uuid,
      email: this.encryption.decrypt(model.email),
      emailHash: model.emailHash,
      firstName: this.encryption.decrypt(model.firstName),
      firstNameHash: model.firstNameHash,
      lastName: this.encryption.decrypt(model.lastName),
      lastNameHash: model.lastNameHash,
      phone: model.phone ? this.encryption.decrypt(model.phone) : undefined,
      phoneHash: model.phoneHash,
      passwordHash: model.passwordHash,
      authProvider: model.authProvider,
      providerId: model.providerId,
      gender: model.gender,
      dateOfBirth: model.dateOfBirth,
      isIdentityVerified: model.isIdentityVerified,
      savingsWalletEnabled: model.savingsWalletEnabled,
      isFromWaitlist: model.isFromWaitlist,
      isFromInvite: model.isFromInvite,
      invitedAt: model.invitedAt,
      joinedAt: model.joinedAt,
      profilePic: model.profilePic,
      profileSlug: model.profileSlug,
      bio: model.bio,
      termsAcceptedAt: model.termsAcceptedAt,
      termsVersion: model.termsVersion,
      hearAboutUs: model.hearAboutUs,
      properties: this.buildOrderedProperties(model),
      companyUsers: model.companyUsers ? model.companyUsers.map((cu: any) => ({
        id: cu.id,
        company: cu.company ? {
          ...cu.company,
          name: cu.company.name ? this.encryption.decrypt(cu.company.name) : undefined
        } : undefined,
        invitedAt: cu.invitedAt,
      })) : [],
      resetPasswordOTP: model.resetPasswordOTP,
      resetPasswordExpires: model.resetPasswordExpires,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    }
  }

  async findByEmail(email: string, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    const emailHash = this.encryption.hash(email)
    const record = await prisma.upward_user.findUnique({
      where: { emailHash },
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true
          }
        }
      }
    })
    return record ? this.toDomain(record) : null
  }

  async findByPhone(phone: string, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    const phoneHash = this.encryption.hash(phone)
    const record = await prisma.upward_user.findFirst({
      where: { phoneHash },
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true
          }
        }
      }
    })
    return record ? this.toDomain(record) : null
  }

  async findByProviderId(providerId: string, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    const record = await prisma.upward_user.findUnique({
      where: { providerId },
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true,
          },
        },
      },
    })
    return record ? this.toDomain(record) : null
  }

  async findById(id: number, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    const record = await prisma.upward_user.findUnique({
      where: { id },
      include: this.defaultUserInclude,
    })
    return record ? this.toDomain(record) : null
  }

  async findByUuid(uuid: string, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    const record = await prisma.upward_user.findUnique({
      where: { uuid },
      include: this.defaultUserInclude,
    })
    return record ? this.toDomain(record) : null
  }

  async findBySlug(profileSlug: string, tx?: any): Promise<User | null> {
    const prisma = tx || this.prisma
    let record = await prisma.upward_user.findUnique({
      where: { profileSlug },
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true
          }
        }
      }
    })

    if (!record) {
      // Fallback: check if slug ends with an 8-char hex UUID prefix (e.g. "sarah-doe-7870b539")
      const parts = profileSlug.split('-')
      const possibleUuidPrefix = parts[parts.length - 1]
      if (possibleUuidPrefix && possibleUuidPrefix.length >= 6 && /^[0-9a-fA-F]+$/.test(possibleUuidPrefix)) {
        record = await prisma.upward_user.findFirst({
          where: {
            uuid: {
              startsWith: possibleUuidPrefix,
            },
          },
          include: {
            properties: {
              include: this.defaultPropertyInclude,
            },
            companyUsers: {
              include: {
                company: true,
              },
            },
          },
        })

        // If found and user has no profileSlug yet, backfill it so future lookups hit the unique index directly
        if (record && !record.profileSlug) {
          try {
            await prisma.upward_user.update({
              where: { id: record.id },
              data: { profileSlug },
            })
            record.profileSlug = profileSlug
          } catch {
            // Ignore unique constraint collision
          }
        }
      }
    }

    return record ? this.toDomain(record) : null
  }

  async findAll(tx?: any): Promise<User[]> {
    const prisma = tx || this.prisma
    const records = await prisma.upward_user.findMany({
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true
          }
        }
      }
    })
    return records.map((record: any) => this.toDomain(record))
  }

  async save(user: User, tx?: any): Promise<User> {
    const prisma = tx || this.prisma
    const record = await prisma.upward_user.create({
      data: {
        uuid: user.uuid,
        email: this.encryption.encrypt(user.email),
        emailHash: this.encryption.hash(user.email),
        firstName: this.encryption.encrypt(user.firstName),
        firstNameHash: this.encryption.hash(user.firstName),
        lastName: this.encryption.encrypt(user.lastName),
        lastNameHash: this.encryption.hash(user.lastName),
        phone: user.phone ? this.encryption.encrypt(user.phone) : null,
        phoneHash: user.phone ? this.encryption.hash(user.phone) : null,
        passwordHash: user.passwordHash,
        authProvider: user.authProvider ?? 'email',
        providerId: user.providerId ?? null,
        gender: user.gender,
        dateOfBirth: user.dateOfBirth,
        isIdentityVerified: user.isIdentityVerified,
        isFromWaitlist: user.isFromWaitlist,
        isFromInvite: user.isFromInvite,
        invitedAt: user.invitedAt ?? (user.isFromInvite ? new Date() : null),
        joinedAt: user.joinedAt ?? (user.isFromInvite ? null : new Date()),
        profilePic: user.profilePic,
        profileSlug: user.profileSlug,
        bio: user.bio,
        termsAcceptedAt: user.termsAcceptedAt ?? new Date(),
        termsVersion: user.termsVersion ?? '2026-08-24',
        hearAboutUs: user.hearAboutUs ?? null,
        resetPasswordOTP: user.resetPasswordOTP,
        resetPasswordExpires: user.resetPasswordExpires,
      },
    })
    return this.toDomain(record)
  }
  
  async update(id: number, data: Partial<User>, tx?: any): Promise<User> {
    const prisma = tx || this.prisma
    const updateData: any = {}
    
    // Pick direct scalar fields
    const scalarFields = [
      'passwordHash', 'authProvider', 'providerId', 'gender', 'dateOfBirth', 'isIdentityVerified',
      'savingsWalletEnabled',
      'isFromWaitlist', 'isFromInvite', 'invitedAt', 'joinedAt', 'profilePic', 'profileSlug', 
      'bio', 'termsAcceptedAt', 'termsVersion', 'hearAboutUs', 'resetPasswordOTP', 'resetPasswordExpires'
    ]

    for (const field of scalarFields) {
      if ((data as any)[field] !== undefined) {
        updateData[field] = (data as any)[field]
      }
    }

    if (data.email) {
      updateData.email = this.encryption.encrypt(data.email)
      updateData.emailHash = this.encryption.hash(data.email)
    }
    if (data.firstName) {
      updateData.firstName = this.encryption.encrypt(data.firstName)
      updateData.firstNameHash = this.encryption.hash(data.firstName)
    }
    if (data.lastName) {
      updateData.lastName = this.encryption.encrypt(data.lastName)
      updateData.lastNameHash = this.encryption.hash(data.lastName)
    }
    if (data.phone) {
      updateData.phone = this.encryption.encrypt(data.phone)
      updateData.phoneHash = this.encryption.hash(data.phone)
    }

    const record = await prisma.upward_user.update({
      where: { id },
      data: updateData,
      include: {
        properties: {
          include: this.defaultPropertyInclude,
        },
        companyUsers: {
          include: {
            company: true
          }
        }
      }
    })
    return this.toDomain(record)
  }

  async updatePmTenantEmail(oldEmailHash: string, newEmailEncrypted: string, newEmailHash: string, tx?: any): Promise<void> {
    const prisma = tx || this.prisma
    await prisma.upward_pm_tenant.updateMany({
      where: { emailHash: oldEmailHash },
      data: {
        emailEncrypted: newEmailEncrypted,
        emailHash: newEmailHash,
      }
    })
  }
}
