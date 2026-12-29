/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { UpdateAllianceDocumentTemplateDto } from '../dtos/alliance-offer.dto';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';
import { isS3HtmlTemplateKey } from '../utils/alliance-contract-template.util';

@Injectable()
export class UpdateAllianceDocumentTemplateUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(
    uuid: string,
    dto: UpdateAllianceDocumentTemplateDto,
    actor: PmActorContext,
  ) {
    const policy = await resolveAlliancePublishPolicy(this.prisma, actor.ownerPmId);
    if (policy.isSupervisedSubAgent || !policy.isVerifiedPrincipal) {
      throw new ForbiddenException(
        'Only Principal property managers can update contract templates.',
      );
    }

    const existing = await (this.prisma as any).upward_pm_document_template.findFirst({
      where: { uuid, pmId: actor.ownerPmId },
      select: { id: true, content: true },
    });

    if (!existing) {
      throw new NotFoundException('Contract template not found');
    }

    const data: Record<string, any> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.type !== undefined) data.type = dto.type.trim() || 'LEASE_AGREEMENT';

    const syncToS3 =
      dto.content !== undefined &&
      isS3HtmlTemplateKey(existing.content) &&
      Boolean(this.s3Service);

    if (syncToS3 && this.s3Service) {
      await this.s3Service.uploadBuffer(
        Buffer.from(dto.content!, 'utf-8'),
        existing.content,
        'text/html',
      );
    } else if (dto.content !== undefined) {
      data.content = dto.content;
    }

    const updated = await (this.prisma as any).upward_pm_document_template.update({
      where: { id: existing.id },
      data,
      select: {
        id: true,
        uuid: true,
        name: true,
        type: true,
        content: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (syncToS3) {
      return {
        ...updated,
        content: dto.content,
        isFile: false,
        storageKey: existing.content,
      };
    }

    return updated;
  }
}
