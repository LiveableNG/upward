/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { resolveAlliancePublishPolicy } from '../utils/alliance-actor-policy';
import {
  ALLIANCE_CONTRACT_PLACEHOLDERS,
  DEFAULT_NIGERIAN_TENANCY_TEMPLATE,
  isS3DocumentTemplateKey,
} from '../utils/alliance-contract-template.util';

@Injectable()
export class ListAllianceDocumentTemplatesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(actor: PmActorContext) {
    const policy = await resolveAlliancePublishPolicy(this.prisma, actor.ownerPmId);
    const canManage = Boolean(policy.isVerifiedPrincipal && !policy.isSupervisedSubAgent);
    const ownerPmId = policy.isSupervisedSubAgent && policy.principalPmId
      ? policy.principalPmId
      : actor.ownerPmId;

    const rawTemplates = await (this.prisma as any).upward_pm_document_template.findMany({
      where: { pmId: ownerPmId },
      orderBy: { updatedAt: 'desc' },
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

    const templates = await Promise.all(
      (rawTemplates || []).map(async (tpl: any) => {
        const isFile = isS3DocumentTemplateKey(tpl.content);
        let previewUrl: string | null = null;
        if (isFile && this.s3Service) {
          try {
            previewUrl = await this.s3Service.getDownloadUrl(tpl.content);
          } catch {
            previewUrl = null;
          }
        }
        return {
          ...tpl,
          isFile,
          previewUrl,
        };
      }),
    );

    return {
      templates,
      canManage,
      defaultTemplate: DEFAULT_NIGERIAN_TENANCY_TEMPLATE,
      placeholders: ALLIANCE_CONTRACT_PLACEHOLDERS,
    };
  }
}
