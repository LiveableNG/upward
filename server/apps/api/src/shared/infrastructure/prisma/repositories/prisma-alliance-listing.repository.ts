import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service';
import {
  IAllianceListingRepository,
  CreateAllianceListingData,
  UpdateAllianceListingData,
} from '../../../../domains/alliance/alliance.repository.interface';
import {
  AllianceListingEntity,
  AllianceListingStatus,
  AllianceListingVisibility,
  AllianceSourceType,
  AllianceTargetType,
  AllianceListingIntent,
} from '../../../../domains/alliance/alliance.entity';

@Injectable()
export class PrismaAllianceListingRepository implements IAllianceListingRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private mapToEntity(item: any): AllianceListingEntity {
    return {
      id: item.id,
      uuid: item.uuid,
      pmId: item.pmId,
      sourceType: item.sourceType as AllianceSourceType,
      targetType: item.targetType as AllianceTargetType,
      intent: item.intent,
      status: item.status as AllianceListingStatus,
      visibility: (item.visibility || 'ALLIANCE') as AllianceListingVisibility,
      targetPropertyId: item.targetPropertyId,
      targetUnitId: item.targetUnitId,
      externalPropertyId: item.externalPropertyId ?? null,
      externalUnitId: item.externalUnitId ?? null,
      externalPropertyLabel: item.externalPropertyLabel ?? null,
      externalUnitName: item.externalUnitName ?? null,
      isSourceDeleted: item.isSourceDeleted,
      sourceDeletedAt: item.sourceDeletedAt,
      title: item.title,
      description: item.description,
      currency: item.currency,
      price: item.price,
      address: item.address,
      city: item.city,
      state: item.state,
      country: item.country,
      propertyType: item.propertyType,
      bedrooms: item.bedrooms,
      bathrooms: item.bathrooms,
      allowFlexibleRent: Boolean(item.allowFlexibleRent),
      allowedPaymentPlans: Array.isArray(item.allowedPaymentPlans)
        ? item.allowedPaymentPlans
        : ['ANNUAL'],
      coBrokerCommissionType: item.coBrokerCommissionType ?? null,
      coBrokerCommissionRate: item.coBrokerCommissionRate ?? null,
      subAgentCommissionRate: item.subAgentCommissionRate ?? null,
      includeCommissionInTotal: Boolean(item.includeCommissionInTotal),
      shareWithParent: item.shareWithParent !== false,
      packageFees: Array.isArray(item.packageFees) ? item.packageFees : [],
      documentTemplateId: item.documentTemplateId ?? null,
      shortletConfig: item.shortletConfig ?? null,
      titleDocumentType: item.titleDocumentType ?? null,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      publishedAt: item.publishedAt,
      unpublishedAt: item.unpublishedAt,
      archivedAt: item.archivedAt,
      targetProperty: item.targetProperty
        ? {
            id: item.targetProperty.id,
            uuid: item.targetProperty.uuid,
            name: item.targetProperty.name,
            address: item.targetProperty.address,
          }
        : null,
      targetUnit: item.targetUnit
        ? {
            id: item.targetUnit.id,
            uuid: item.targetUnit.uuid,
            unitName: item.targetUnit.unitName,
            rentAmount: item.targetUnit.rentAmount,
            propertyId: item.targetUnit.propertyId,
            status: item.targetUnit.status,
            property: item.targetUnit.property
              ? {
                  id: item.targetUnit.property.id,
                  uuid: item.targetUnit.property.uuid,
                  name: item.targetUnit.property.name,
                }
              : undefined,
          }
        : null,
      media: item.media
        ? item.media.map((m: any) => ({
            id: m.id,
            uuid: m.uuid,
            listingId: m.listingId,
            storageKey: m.storageKey,
            publicUrl: m.publicUrl,
            mimeType: m.mimeType,
            fileSize: m.fileSize,
            sortOrder: m.sortOrder,
            createdAt: m.createdAt,
            updatedAt: m.updatedAt,
          }))
        : [],
      pm: item.pm
        ? (() => {
            const parentProfile =
              item.pm.allianceProfile?.subAgentStatus === 'APPROVED' &&
              item.pm.allianceProfile?.verificationStatus !== 'VERIFIED'
                ? item.pm.allianceProfile?.parentProfile
                : null;
            const agencyName = parentProfile
              ? parentProfile.companyName || parentProfile.displayName || null
              : null;

            const ownQuals = item.pm.allianceQualifications || item.pm.qualifications || [];
            const parentQuals = parentProfile?.pm?.allianceQualifications || [];
            const mergedQualsMap = new Map<number, any>();
            for (const q of [...ownQuals, ...parentQuals]) {
              if (q?.qualification?.isActive && !mergedQualsMap.has(q.qualification.id)) {
                mergedQualsMap.set(q.qualification.id, {
                  qualification: {
                    id: q.qualification.id,
                    uuid: q.qualification.uuid,
                    name: q.qualification.name,
                    slug: q.qualification.slug,
                    isActive: q.qualification.isActive,
                  },
                });
              }
            }

            const baseTitle = item.pm.allianceProfile?.pmTitle || null;
            const resolvedTitle = agencyName
              ? baseTitle
                ? `${baseTitle} • ${agencyName}`
                : `Agent via ${agencyName}`
              : baseTitle;

            return {
              id: item.pm.id,
              uuid: item.pm.uuid,
              name:
                (item.pm.businessName ? this.encryption.decrypt(item.pm.businessName) : '') ||
                `${item.pm.firstName ? this.encryption.decrypt(item.pm.firstName) : ''} ${item.pm.lastName ? this.encryption.decrypt(item.pm.lastName) : ''}`.trim() ||
                'Property Manager',
              companyName: item.pm.businessName ? this.encryption.decrypt(item.pm.businessName) : null,
              allianceProfile: item.pm.allianceProfile
                ? {
                    pmTitle: resolvedTitle,
                    bio: item.pm.allianceProfile.bio,
                    isEnabled: item.pm.allianceProfile.isEnabled,
                  }
                : null,
              qualifications: Array.from(mergedQualsMap.values()),
            };
          })()
        : undefined,
      trackerCount: item._count?.trackers !== undefined ? item._count.trackers : undefined,
      isTrackedByCurrentPm: item.trackers !== undefined ? item.trackers.length > 0 : undefined,
    };
  }

  async create(data: CreateAllianceListingData): Promise<AllianceListingEntity> {
    const created = await (this.prisma as any).upward_alliance_listing.create({
      data: {
        pmId: data.pmId,
        sourceType: data.sourceType,
        targetType: data.targetType,
        intent: data.intent || 'RENT',
        status: 'DRAFT',
        visibility: data.visibility || 'ALLIANCE',
        targetPropertyId: data.targetPropertyId ?? null,
        targetUnitId: data.targetUnitId ?? null,
        externalPropertyId: data.externalPropertyId ?? null,
        externalUnitId: data.externalUnitId ?? null,
        externalPropertyLabel: data.externalPropertyLabel ?? null,
        externalUnitName: data.externalUnitName ?? null,
        title: data.title,
        description: data.description ?? null,
        currency: data.currency || 'NGN',
        price: data.price ?? 0,
        address: data.address ?? null,
        city: data.city ?? null,
        state: data.state ?? null,
        country: data.country || 'Nigeria',
        propertyType: data.propertyType ?? null,
        bedrooms: data.bedrooms ?? null,
        bathrooms: data.bathrooms ?? null,
        allowFlexibleRent: data.allowFlexibleRent ?? false,
        allowedPaymentPlans: data.allowedPaymentPlans?.length
          ? data.allowedPaymentPlans
          : ['ANNUAL'],
        coBrokerCommissionType: data.coBrokerCommissionType ?? null,
        coBrokerCommissionRate: data.coBrokerCommissionRate ?? null,
        subAgentCommissionRate: data.subAgentCommissionRate ?? null,
        includeCommissionInTotal: data.includeCommissionInTotal ?? false,
        shareWithParent: data.shareWithParent ?? true,
        settlementAccountId: data.settlementAccountId ?? null,
        packageFees: data.packageFees?.length ? data.packageFees : undefined,
        documentTemplateId: data.documentTemplateId ?? null,
        shortletConfig: data.shortletConfig ?? undefined,
        titleDocumentType: data.titleDocumentType ?? null,
      },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            status: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return this.mapToEntity(created);
  }

  async findById(id: number): Promise<AllianceListingEntity | null> {
    const item = await (this.prisma as any).upward_alliance_listing.findUnique({
      where: { id },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { trackers: true } },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async findByUuid(uuid: string): Promise<AllianceListingEntity | null> {
    const item = await (this.prisma as any).upward_alliance_listing.findUnique({
      where: { uuid },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { trackers: true } },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async findPublishedByTargetProperty(targetPropertyId: number): Promise<AllianceListingEntity | null> {
    const item = await (this.prisma as any).upward_alliance_listing.findFirst({
      where: {
        targetPropertyId,
        targetType: 'PROPERTY',
        status: 'PUBLISHED',
      },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async findPublishedByTargetUnit(targetUnitId: number): Promise<AllianceListingEntity | null> {
    const item = await (this.prisma as any).upward_alliance_listing.findFirst({
      where: {
        targetUnitId,
        status: 'PUBLISHED',
      },
      include: {
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async update(id: number, data: UpdateAllianceListingData): Promise<AllianceListingEntity> {
    const updated = await (this.prisma as any).upward_alliance_listing.update({
      where: { id },
      data: {
        ...data,
      },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { trackers: true } },
      },
    });

    return this.mapToEntity(updated);
  }

  async findPmListings(
    pmId: number,
    options?: {
      status?: AllianceListingStatus;
      excludeArchived?: boolean;
      draftsOnly?: boolean;
      search?: string;
      targetType?: AllianceTargetType;
      sourceType?: AllianceSourceType;
      skip?: number;
      take?: number;
    },
  ): Promise<{ items: AllianceListingEntity[]; total: number }> {
    const where: any = { pmId };

    if (options?.status) {
      where.status = options.status;
    } else if (options?.draftsOnly) {
      where.status = { in: ['DRAFT', 'UNPUBLISHED'] };
    } else if (options?.excludeArchived) {
      where.status = { not: 'ARCHIVED' };
    }
    if (options?.targetType) {
      where.targetType = options.targetType;
    }
    if (options?.sourceType) {
      where.sourceType = options.sourceType;
    }
    const searchQuery = options?.search?.trim();
    if (searchQuery) {
      where.OR = [
        { title: { contains: searchQuery, mode: 'insensitive' } },
        { address: { contains: searchQuery, mode: 'insensitive' } },
        { city: { contains: searchQuery, mode: 'insensitive' } },
        { state: { contains: searchQuery, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      (this.prisma as any).upward_alliance_listing.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: options?.skip,
        take: options?.take,
        include: {
          targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
          targetUnit: {
            select: {
              id: true,
              uuid: true,
              unitName: true,
              rentAmount: true,
              propertyId: true,
              property: { select: { id: true, uuid: true, name: true } },
            },
          },
          media: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { trackers: true } },
        },
      }),
      (this.prisma as any).upward_alliance_listing.count({ where }),
    ]);

    return {
      items: items.map((i: any) => this.mapToEntity(i)),
      total,
    };
  }

  async findDiscoverableListings(
    excludePmId: number,
    options?: {
      intent?: AllianceListingIntent;
      targetType?: AllianceTargetType;
      propertyType?: string;
      city?: string;
      state?: string;
      search?: string;
      sortBy?: 'newest' | 'price_asc' | 'price_desc';
      allowPrivateForPmIds?: number[];
      excludePmIds?: number[];
      trackedOnly?: boolean;
      skip?: number;
      take?: number;
    },
  ): Promise<{ items: AllianceListingEntity[]; total: number }> {
    const excludedIds = Array.from(
      new Set([excludePmId, ...(options?.excludePmIds || [])]),
    );
    const where: any = {
      status: 'PUBLISHED',
      isSourceDeleted: false,
      pmId: excludedIds.length > 1 ? { notIn: excludedIds } : { not: excludePmId },
      pm: {
        allianceProfile: {
          isEnabled: true,
        },
      },
      ...(options?.trackedOnly
        ? { trackers: { some: { trackerPmId: excludePmId } } }
        : {}),
    };

    const andConditions: any[] = [];
    if (options?.allowPrivateForPmIds && options.allowPrivateForPmIds.length > 0) {
      andConditions.push({
        OR: [
          { visibility: 'ALLIANCE' },
          { visibility: 'PRIVATE', pmId: { in: options.allowPrivateForPmIds } },
        ],
      });
    } else {
      where.visibility = 'ALLIANCE';
    }

    if (options?.intent) {
      where.intent = options.intent;
    }
    if (options?.targetType) {
      where.targetType = options.targetType;
    }
    if (options?.propertyType) {
      where.propertyType = { contains: options.propertyType, mode: 'insensitive' };
    }
    if (options?.city) {
      where.city = { contains: options.city, mode: 'insensitive' };
    }
    if (options?.state) {
      where.state = { contains: options.state, mode: 'insensitive' };
    }
    if (options?.search && options.search.trim().length > 0) {
      const s = options.search.trim();
      andConditions.push({
        OR: [
          { title: { contains: s, mode: 'insensitive' } },
          { description: { contains: s, mode: 'insensitive' } },
          { city: { contains: s, mode: 'insensitive' } },
          { state: { contains: s, mode: 'insensitive' } },
          { address: { contains: s, mode: 'insensitive' } },
          { propertyType: { contains: s, mode: 'insensitive' } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    let orderBy: any = [{ publishedAt: 'desc' }, { createdAt: 'desc' }];
    if (options?.sortBy === 'price_asc') {
      orderBy = { price: 'asc' };
    } else if (options?.sortBy === 'price_desc') {
      orderBy = { price: 'desc' };
    }

    const [items, total] = await Promise.all([
      (this.prisma as any).upward_alliance_listing.findMany({
        where,
        orderBy,
        skip: options?.skip,
        take: options?.take,
        include: {
          targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
          targetUnit: {
            select: {
              id: true,
              uuid: true,
              unitName: true,
              rentAmount: true,
              status: true,
              propertyId: true,
              property: { select: { id: true, uuid: true, name: true } },
            },
          },
          media: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { trackers: true } },
          trackers: {
            where: { trackerPmId: excludePmId },
            select: { id: true },
          },
          pm: {
            select: {
              id: true,
              uuid: true,
              firstName: true,
              lastName: true,
              businessName: true,
              allianceProfile: {
                select: {
                  pmTitle: true,
                  bio: true,
                  isEnabled: true,
                  subAgentStatus: true,
                  parentProfile: {
                    select: {
                      companyName: true,
                      displayName: true,
                      pm: {
                        select: {
                          allianceQualifications: {
                            include: { qualification: true },
                          },
                        },
                      },
                    },
                  },
                },
              },
              allianceQualifications: {
                include: {
                  qualification: true,
                },
              },
            },
          },
        },
      }),
      (this.prisma as any).upward_alliance_listing.count({ where }),
    ]);

    return {
      items: items.map((i: any) => this.mapToEntity(i)),
      total,
    };
  }

  async findDiscoverableByUuid(
    uuid: string,
    excludePmId?: number,
    allowPrivateForPmIds?: number[],
  ): Promise<AllianceListingEntity | null> {
    const where: any = {
      uuid,
      status: 'PUBLISHED',
      isSourceDeleted: false,
      pm: {
        allianceProfile: {
          isEnabled: true,
        },
      },
    };

    if (allowPrivateForPmIds && allowPrivateForPmIds.length > 0) {
      where.OR = [
        { visibility: 'ALLIANCE' },
        { visibility: 'PRIVATE', pmId: { in: allowPrivateForPmIds } },
      ];
    } else {
      where.visibility = 'ALLIANCE';
    }

    if (excludePmId) {
      where.pmId = { not: excludePmId };
    }

    const item = await (this.prisma as any).upward_alliance_listing.findFirst({
      where,
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            status: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { trackers: true } },
        trackers: excludePmId
          ? {
              where: { trackerPmId: excludePmId },
              select: { id: true },
            }
          : undefined,
        pm: {
          select: {
            id: true,
            uuid: true,
            firstName: true,
            lastName: true,
            businessName: true,
            allianceProfile: {
              select: {
                pmTitle: true,
                bio: true,
                isEnabled: true,
                subAgentStatus: true,
                verificationStatus: true,
                parentProfile: {
                  select: {
                    companyName: true,
                    displayName: true,
                    pm: {
                      select: {
                        allianceQualifications: {
                          include: { qualification: true },
                        },
                      },
                    },
                  },
                },
              },
            },
            allianceQualifications: {
              include: {
                qualification: true,
              },
            },
          },
        },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async findPublicMarketplaceListings(options?: {
    intent?: AllianceListingIntent;
    targetType?: AllianceTargetType;
    propertyType?: string;
    city?: string;
    state?: string;
    minPrice?: number;
    maxPrice?: number;
    bedrooms?: number;
    bathrooms?: number;
    search?: string;
    sortBy?: 'newest' | 'price_asc' | 'price_desc';
    excludeListingIds?: number[];
    skip?: number;
    take?: number;
  }): Promise<{ items: AllianceListingEntity[]; total: number }> {
    const where: any = {
      status: 'PUBLISHED',
      isSourceDeleted: false,
      pm: {
        allianceProfile: {
          isEnabled: true,
        },
      },
    };
    if (options?.excludeListingIds?.length) {
      where.id = { notIn: options.excludeListingIds };
    }

    if (options?.intent) {
      where.intent = options.intent;
    }
    if (options?.targetType) {
      where.targetType = options.targetType;
    }
    if (options?.propertyType) {
      where.propertyType = { contains: options.propertyType, mode: 'insensitive' };
    }
    if (options?.city) {
      where.city = { contains: options.city, mode: 'insensitive' };
    }
    if (options?.state) {
      where.state = { contains: options.state, mode: 'insensitive' };
    }
    if (options?.minPrice !== undefined || options?.maxPrice !== undefined) {
      where.price = {};
      if (options.minPrice !== undefined) where.price.gte = options.minPrice;
      if (options.maxPrice !== undefined) where.price.lte = options.maxPrice;
    }
    if (options?.bedrooms !== undefined) {
      where.bedrooms = { gte: options.bedrooms };
    }
    if (options?.bathrooms !== undefined) {
      where.bathrooms = { gte: options.bathrooms };
    }
    if (options?.search && options.search.trim().length > 0) {
      const s = options.search.trim();
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
        { city: { contains: s, mode: 'insensitive' } },
        { state: { contains: s, mode: 'insensitive' } },
        { address: { contains: s, mode: 'insensitive' } },
        { propertyType: { contains: s, mode: 'insensitive' } },
      ];
    }

    let orderBy: any = [{ publishedAt: 'desc' }, { createdAt: 'desc' }];
    if (options?.sortBy === 'price_asc') {
      orderBy = { price: 'asc' };
    } else if (options?.sortBy === 'price_desc') {
      orderBy = { price: 'desc' };
    }

    const [items, total] = await Promise.all([
      (this.prisma as any).upward_alliance_listing.findMany({
        where,
        orderBy,
        skip: options?.skip,
        take: options?.take,
        include: {
          targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
          targetUnit: {
            select: {
              id: true,
              uuid: true,
              unitName: true,
              rentAmount: true,
              status: true,
              propertyId: true,
              property: { select: { id: true, uuid: true, name: true } },
            },
          },
          media: { orderBy: { sortOrder: 'asc' } },
          pm: {
            select: {
              id: true,
              uuid: true,
              firstName: true,
              lastName: true,
              businessName: true,
              allianceProfile: {
                select: {
                  pmTitle: true,
                  bio: true,
                  isEnabled: true,
                  subAgentStatus: true,
                  parentProfile: {
                    select: {
                      companyName: true,
                      displayName: true,
                      pm: {
                        select: {
                          allianceQualifications: {
                            include: { qualification: true },
                          },
                        },
                      },
                    },
                  },
                },
              },
              allianceQualifications: {
                include: {
                  qualification: true,
                },
              },
            },
          },
        },
      }),
      (this.prisma as any).upward_alliance_listing.count({ where }),
    ]);

    return {
      items: items.map((i: any) => this.mapToEntity(i)),
      total,
    };
  }

  async findPublicByUuid(
    uuid: string,
    _allowPrivate = true,
    includeArchived = false,
  ): Promise<AllianceListingEntity | null> {
    const item = await (this.prisma as any).upward_alliance_listing.findFirst({
      where: {
        uuid,
        status: includeArchived ? { in: ['PUBLISHED', 'ARCHIVED'] } : 'PUBLISHED',
        isSourceDeleted: false,
        pm: {
          allianceProfile: {
            isEnabled: true,
          },
        },
      },
      include: {
        targetProperty: { select: { id: true, uuid: true, name: true, address: true } },
        targetUnit: {
          select: {
            id: true,
            uuid: true,
            unitName: true,
            rentAmount: true,
            status: true,
            propertyId: true,
            property: { select: { id: true, uuid: true, name: true } },
          },
        },
        media: { orderBy: { sortOrder: 'asc' } },
        pm: {
          select: {
            id: true,
            uuid: true,
            firstName: true,
            lastName: true,
            businessName: true,
            allianceProfile: {
              select: {
                pmTitle: true,
                bio: true,
                isEnabled: true,
                subAgentStatus: true,
                verificationStatus: true,
                parentProfile: {
                  select: {
                    companyName: true,
                    displayName: true,
                    pm: {
                      select: {
                        allianceQualifications: {
                          include: { qualification: true },
                        },
                      },
                    },
                  },
                },
              },
            },
            allianceQualifications: {
              include: {
                qualification: true,
              },
            },
          },
        },
      },
    });

    return item ? this.mapToEntity(item) : null;
  }

  async deleteDraft(id: number): Promise<boolean> {
    await (this.prisma as any).upward_alliance_listing.delete({
      where: { id },
    });
    return true;
  }
}
