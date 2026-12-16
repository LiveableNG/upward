/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { SubmitAllianceVerificationDto } from '../dtos/alliance-onboarding.dto';

@Injectable()
export class SubmitAllianceVerificationUseCase {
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

  async execute(dto: SubmitAllianceVerificationDto, actor: PmActorContext) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
    });
    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    if (dto.method === 'NIESV') {
      if (!dto.niesvNumber?.trim()) {
        throw new BadRequestException('NIESV membership/certification number is required');
      }

      return (this.prisma as any).upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          verificationMethod: 'NIESV',
          verificationStatus: 'PENDING_VERIFICATION',
          niesvNumber: dto.niesvNumber.trim(),
          verificationDocUrl: dto.verificationDocUrl?.trim() || null,
        },
      });
    }

    // COMPANY_DIRECTORY flow
    let companyId: number;
    let companyName: string;

    if (dto.companyUuid) {
      const company = await (this.prisma as any).upward_alliance_company.findUnique({
        where: { uuid: dto.companyUuid },
      });
      if (!company) {
        throw new NotFoundException('Selected company not found in directory');
      }
      companyId = company.id;
      companyName = company.name;

      // If this is the first member joining a pre-vetted company without an admin, note it for Upward review
    } else if (dto.newCompanyName?.trim()) {
      const createdCompany = await (this.prisma as any).upward_alliance_company.create({
        data: {
          name: dto.newCompanyName.trim(),
          slug: this.toSlug(dto.newCompanyName),
          rcNumber: dto.newCompanyRcNumber?.trim() || null,
          isPreVetted: false,
          status: 'PENDING',
          adminProfileId: profile.id,
        },
      });
      companyId = createdCompany.id;
      companyName = createdCompany.name;
    } else {
      throw new BadRequestException(
        'Please select an existing company or provide a new company name',
      );
    }

    return (this.prisma as any).upward_alliance_pm_profile.update({
      where: { id: profile.id },
      data: {
        verificationMethod: 'COMPANY_DIRECTORY',
        verificationStatus: 'PENDING_VERIFICATION',
        companyId,
        companyName,
        companyMembershipStatus: 'PENDING',
      },
      include: { company: true },
    });
  }
}
