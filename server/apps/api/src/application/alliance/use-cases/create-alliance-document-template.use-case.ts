/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { CreateAllianceDocumentTemplateDto } from '../dtos/alliance-offer.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';

@Injectable()
export class CreateAllianceDocumentTemplateUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: CreateAllianceDocumentTemplateDto, actor: PmActorContext) {
    const policy = await resolveAlliancePublishPolicy(this.prisma, actor.ownerPmId);
    if (policy.isSupervisedSubAgent || !policy.isVerifiedPrincipal) {
      throw new ForbiddenException(
        'Only Principal property managers can create or manage contract templates.',
      );
    }

    return (this.prisma as any).upward_pm_document_template.create({
      data: {
        pmId: actor.ownerPmId,
        name: dto.name.trim(),
        content: dto.content,
        type: dto.type?.trim() || 'LEASE_AGREEMENT',
      },
      select: {
        id: true,
        uuid: true,
        name: true,
        type: true,
        updatedAt: true,
      },
    });
  }
}
