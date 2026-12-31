import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard';
import { AllianceJwtAuthGuard } from '../../../application/auth/guards/alliance-jwt-auth.guard';
import { CurrentPmActor } from '../../../application/auth/decorators/current-pm-actor.decorator';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  SelectAllianceWorkspaceModeDto,
  UpdatePmAllianceProfileDto,
  VerifyAllianceBankAccountDto,
} from '../../../application/alliance/dtos/alliance.dto';
import { GetPmAllianceProfileUseCase } from '../../../application/alliance/use-cases/get-pm-alliance-profile.use-case';
import { UpdatePmAllianceProfileUseCase } from '../../../application/alliance/use-cases/update-pm-alliance-profile.use-case';
import { SelectAllianceWorkspaceModeUseCase } from '../../../application/alliance/use-cases/select-alliance-workspace-mode.use-case';
import { IssueUpwardPmAllianceSsoTokenUseCase } from '../../../application/alliance/use-cases/issue-upward-pm-alliance-sso-token.use-case';
import {
  GetBanksUseCase,
  VerifyAccountUseCase,
} from '../../../application/use-cases/payments/payment.use-cases';

@Controller('pm/alliance/profile')
@UseGuards(AllianceJwtAuthGuard)
export class PmAllianceProfileController {
  constructor(
    private readonly getProfileUseCase: GetPmAllianceProfileUseCase,
    private readonly updateProfileUseCase: UpdatePmAllianceProfileUseCase,
    private readonly selectWorkspaceModeUseCase: SelectAllianceWorkspaceModeUseCase,
    private readonly issueSsoTokenUseCase: IssueUpwardPmAllianceSsoTokenUseCase,
    private readonly getBanksUseCase: GetBanksUseCase,
    private readonly verifyAccountUseCase: VerifyAccountUseCase,
  ) {}

  @Get()
  async getProfile(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.getProfileUseCase.execute(actor.ownerPmId);
    return { data };
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @CurrentPmActor() actor: PmActorContext,
    @Body() body: UpdatePmAllianceProfileDto,
  ) {
    const data = await this.updateProfileUseCase.execute(actor.ownerPmId, body);
    return { data };
  }

  @Patch('workspace-mode')
  @HttpCode(HttpStatus.OK)
  async selectWorkspaceMode(
    @CurrentPmActor() actor: PmActorContext,
    @Body() body: SelectAllianceWorkspaceModeDto,
  ) {
    const data = await this.selectWorkspaceModeUseCase.execute(actor, body);
    return { data };
  }

  @Get('banks')
  @HttpCode(HttpStatus.OK)
  async getBanks() {
    return this.getBanksUseCase.execute();
  }

  @Post('verify-bank')
  @HttpCode(HttpStatus.OK)
  async verifyBank(@Body() body: VerifyAllianceBankAccountDto) {
    return this.verifyAccountUseCase.execute(body.accountNumber, body.bankCode);
  }

  @Post('sso-token')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async issueSsoToken(
    @CurrentPmActor() actor: PmActorContext,
    @Body() body?: { next?: string },
  ) {
    const data = await this.issueSsoTokenUseCase.execute(actor, body?.next);
    return { data };
  }
}
