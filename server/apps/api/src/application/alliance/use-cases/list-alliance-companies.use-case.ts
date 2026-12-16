/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class ListAllianceCompaniesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(search?: string) {
    const where: any = {
      OR: [{ isPreVetted: true }, { status: 'APPROVED' }],
    };

    if (search && search.trim().length > 0) {
      where.AND = [
        {
          name: {
            contains: search.trim(),
            mode: 'insensitive',
          },
        },
      ];
    }

    return (this.prisma as any).upward_alliance_company.findMany({
      where,
      orderBy: [{ isPreVetted: 'desc' }, { name: 'asc' }],
      take: 50,
    });
  }
}
