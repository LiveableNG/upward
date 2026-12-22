import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ExchangeAllianceSsoDto } from '../../../application/alliance/dtos/alliance-sso.dto';
import {
  CompleteAllianceProfileDto,
  RequestAllianceOtpDto,
  UpgradeAllianceAgentToPmDto,
  VerifyAllianceOtpDto,
} from '../../../application/alliance/dtos/alliance-onboarding.dto';
import { ExchangeAllianceSsoTokenUseCase } from '../../../application/alliance/use-cases/exchange-alliance-sso-token.use-case';
import { RequestAllianceOtpUseCase } from '../../../application/alliance/use-cases/request-alliance-otp.use-case';
import { VerifyAllianceOtpUseCase } from '../../../application/alliance/use-cases/verify-alliance-otp.use-case';
import { UpgradeAllianceAgentToPmUseCase } from '../../../application/alliance/use-cases/upgrade-alliance-agent-to-pm.use-case';
import { CompleteAllianceProfileUseCase } from '../../../application/alliance/use-cases/complete-alliance-profile.use-case';
import { GetPmAllianceProfileUseCase } from '../../../application/alliance/use-cases/get-pm-alliance-profile.use-case';
import { AllianceJwtAuthGuard } from '../../../application/auth/guards/alliance-jwt-auth.guard';
import { CurrentPmActor } from '../../../application/auth/decorators/current-pm-actor.decorator';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';

@Controller('alliance/auth')
export class AllianceAuthController {
  constructor(
    private readonly exchangeSsoUc: ExchangeAllianceSsoTokenUseCase,
    private readonly requestOtpUc: RequestAllianceOtpUseCase,
    private readonly verifyOtpUc: VerifyAllianceOtpUseCase,
    private readonly upgradeToPmUc: UpgradeAllianceAgentToPmUseCase,
    private readonly completeProfileUc: CompleteAllianceProfileUseCase,
    private readonly getProfileUc: GetPmAllianceProfileUseCase,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly encryption?: EncryptionService,
  ) {}

  @Post('complete-profile')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async completeProfile(
    @Body() dto: CompleteAllianceProfileDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const profile = await this.completeProfileUc.execute(dto, actor);
    return { data: { profile } };
  }

  @Post('upgrade-to-pm')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async upgradeToPm(
    @Body() dto: UpgradeAllianceAgentToPmDto,
    @CurrentPmActor() actor: PmActorContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, profile, identitySource, canLinkInventory, pmAppUrl } =
      await this.upgradeToPmUc.execute(dto, actor);

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('alliance_access_token', accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    return {
      data: {
        profile,
        identitySource,
        canLinkInventory,
        pmAppUrl,
      },
    };
  }

  @Post('request-otp')
  @HttpCode(HttpStatus.OK)
  async requestOtp(@Body() dto: RequestAllianceOtpDto) {
    const data = await this.requestOtpUc.execute(dto);
    return { data };
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body() dto: VerifyAllianceOtpDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, profile, identitySource, canLinkInventory } =
      await this.verifyOtpUc.execute(dto);

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('alliance_access_token', accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    return {
      data: {
        profile,
        identitySource,
        canLinkInventory,
      },
    };
  }

  @Post('sso-exchange')
  @HttpCode(HttpStatus.OK)
  async ssoExchange(
    @Body() dto: ExchangeAllianceSsoDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, profile, returnUrl } = await this.exchangeSsoUc.execute(dto);

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('alliance_access_token', accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    return {
      data: {
        profile,
        identitySource: profile.source,
        canLinkInventory: profile.source === 'UPWARD_PM',
        returnUrl,
      },
    };
  }

  @Get('me')
  @UseGuards(AllianceJwtAuthGuard)
  async me(@CurrentPmActor() actor: PmActorContext, @Req() req: Request) {
    // Require an explicit Alliance session (alliance_access_token) rather than falling back to
    // upward-pm's pm_access_token cookie on shared localhost domains.
    const rawUser = (req as any).user;
    if (!rawUser || rawUser.role !== 'ALLIANCE_PM') {
      throw new UnauthorizedException('Not signed in to Upward Alliance');
    }

    const profile = await this.getProfileUc.execute(actor.ownerPmId);
    const identitySource = actor.identitySource || profile.source || 'UPWARD_PM';

    let employeeDetails: {
      isEmployee: boolean;
      employeeId?: number;
      accessLevel?: string;
      employeeName?: string | null;
      employeeEmail?: string | null;
      jobTitle?: string | null;
    } = { isEmployee: false };

    if (actor.isEmployee && actor.employeeId && this.prisma) {
      const emp = await (this.prisma as any).upward_pm_employee.findUnique({
        where: { id: actor.employeeId },
        select: { firstName: true, lastName: true, email: true, jobTitle: true, accessLevel: true },
      });
      const safeDec = (val?: string | null) => {
        if (!val) return null;
        if (!this.encryption || !String(val).includes(':')) return String(val).trim();
        try {
          return this.encryption.decrypt(val).trim();
        } catch {
          return String(val).trim();
        }
      };
      const first = safeDec(emp?.firstName) || '';
      const last = safeDec(emp?.lastName) || '';
      employeeDetails = {
        isEmployee: true,
        employeeId: actor.employeeId,
        accessLevel: emp?.accessLevel || actor.accessLevel || 'CUSTOM',
        employeeName: `${first} ${last}`.trim() || null,
        employeeEmail: safeDec(emp?.email),
        jobTitle: emp?.jobTitle || null,
      };
    }

    return {
      data: {
        profile,
        identitySource,
        canLinkInventory: identitySource === 'UPWARD_PM',
        actor: employeeDetails,
      },
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Res({ passthrough: true }) res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie('alliance_access_token', {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
    });
    return { data: { success: true } };
  }
}
