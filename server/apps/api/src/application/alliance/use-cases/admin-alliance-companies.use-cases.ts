/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class ListAdminAllianceCompaniesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(status?: string) {
    const where: any = {};
    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      where.status = status;
    }

    return (this.prisma as any).upward_alliance_company.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 150,
      include: {
        _count: {
          select: { members: true },
        },
      },
    });
  }
}

@Injectable()
export class CreateAdminAllianceCompanyUseCase {
  constructor(private readonly prisma: PrismaService) {}

  private toSlug(name: string): string {
    return (
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') +
      '-' +
      Math.random().toString(36).slice(2, 6)
    );
  }

  async execute(dto: { name: string; rcNumber?: string; isPreVetted?: boolean }) {
    const name = dto.name?.trim();
    if (!name) {
      throw new BadRequestException('Company name is required');
    }

    return (this.prisma as any).upward_alliance_company.create({
      data: {
        name,
        slug: this.toSlug(name),
        rcNumber: dto.rcNumber?.trim() || null,
        isPreVetted: dto.isPreVetted ?? true,
        status: 'APPROVED',
      },
      include: {
        _count: { select: { members: true } },
      },
    });
  }
}

@Injectable()
export class UpdateAdminAllianceCompanyUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    uuid: string,
    dto: { name?: string; rcNumber?: string; status?: string; isPreVetted?: boolean },
  ) {
    const existing = await (this.prisma as any).upward_alliance_company.findUnique({
      where: { uuid },
    });
    if (!existing) {
      throw new NotFoundException('Alliance company not found');
    }

    const data: any = {};
    if (dto.name !== undefined && dto.name.trim()) data.name = dto.name.trim();
    if (dto.rcNumber !== undefined) data.rcNumber = dto.rcNumber.trim() || null;
    if (dto.isPreVetted !== undefined) data.isPreVetted = Boolean(dto.isPreVetted);
    if (dto.status && ['PENDING', 'APPROVED', 'REJECTED'].includes(dto.status)) {
      data.status = dto.status;
    }

    return (this.prisma as any).upward_alliance_company.update({
      where: { id: existing.id },
      data,
      include: {
        _count: { select: { members: true } },
      },
    });
  }
}
