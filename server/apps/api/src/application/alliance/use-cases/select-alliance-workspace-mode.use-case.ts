/* eslint-disable @typescript-eslint/no-explicit-any */
import { Inject, Injectable } from '@nestjs/common';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { SelectAllianceWorkspaceModeDto } from '../dtos/alliance.dto';

@Injectable()
export class SelectAllianceWorkspaceModeUseCase {
  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(actor: PmActorContext, dto: SelectAllianceWorkspaceModeDto) {
    await this.profileRepo.ensureProfile(actor.ownerPmId);
    const now = new Date();

    await (this.prisma as any).upward_alliance_pm_profile.update({
      where: { pmId: actor.ownerPmId },
      data: {
        selectedWorkspaceMode: dto.mode,
        workspaceModeSelectedAt: now,
      },
    });

    return {
      selectedWorkspaceMode: dto.mode,
      workspaceModeSelectedAt: now,
      hasSelectedWorkspaceMode: true,
    };
  }
}
