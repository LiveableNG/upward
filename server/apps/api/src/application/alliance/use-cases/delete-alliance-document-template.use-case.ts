/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';

@Injectable()
export class DeleteAllianceDocumentTemplateUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(uuid: string, actor: PmActorContext) {
    const policy = await resolveAlliancePublishPolicy(this.prisma, actor.ownerPmId);
    if (policy.isSupervisedSubAgent || !policy.isVerifiedPrincipal) {
      throw new ForbiddenException(
        'Only Principal property managers can delete contract templates.',
      );
    }

    const existing = await (this.prisma as any).upward_pm_document_template.findFirst({
      where: { uuid, pmId: actor.ownerPmId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Contract template not found');
    }

    if ((this.prisma as any).upward_alliance_listing?.updateMany) {
      await (this.prisma as any).upward_alliance_listing.updateMany({
        where: { documentTemplateId: existing.id },
        data: { documentTemplateId: null },
      });
    }

    await (this.prisma as any).upward_pm_document_template.delete({
      where: { id: existing.id },
    });

    return { success: true };
  }
}
