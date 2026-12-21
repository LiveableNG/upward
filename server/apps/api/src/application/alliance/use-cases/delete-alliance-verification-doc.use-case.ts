/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

@Injectable()
export class DeleteAllianceVerificationDocUseCase {
  private readonly logger = new Logger(DeleteAllianceVerificationDocUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(actor: PmActorContext, targetUrl?: string) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: actor.ownerPmId },
      select: { id: true, verificationDocUrl: true },
    });

    const urlToDelete = targetUrl?.trim() || profile?.verificationDocUrl || null;

    if (urlToDelete && this.s3Service) {
      // Safety check: only delete objects inside this PM's verification prefix
      const expectedPrefix = `alliance/verifications/pm-${actor.ownerPmId}/`;
      if (urlToDelete.includes(expectedPrefix)) {
        try {
          await this.s3Service.deleteObject(urlToDelete);
        } catch (err: any) {
          this.logger.warn(
            `Failed to delete verification document from S3 (${urlToDelete}): ${err?.message}`,
          );
        }
      }
    }

    if (profile && (!targetUrl || profile.verificationDocUrl === targetUrl.trim())) {
      await (this.prisma as any).upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: { verificationDocUrl: null },
      });
    }

    return { success: true };
  }
}
