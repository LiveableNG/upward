import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ExchangeAllianceSsoDto } from '../../../application/alliance/dtos/alliance-sso.dto';
import { ExchangeAllianceSsoTokenUseCase } from '../../../application/alliance/use-cases/exchange-alliance-sso-token.use-case';
import { GetPmAllianceProfileUseCase } from '../../../application/alliance/use-cases/get-pm-alliance-profile.use-case';
import { AllianceJwtAuthGuard } from '../../../application/auth/guards/alliance-jwt-auth.guard';
import { CurrentPmActor } from '../../../application/auth/decorators/current-pm-actor.decorator';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

@Controller('alliance/auth')
export class AllianceAuthController {
  constructor(
    private readonly exchangeSsoUc: ExchangeAllianceSsoTokenUseCase,
    private readonly getProfileUc: GetPmAllianceProfileUseCase,
  ) {}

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
  async me(@CurrentPmActor() actor: PmActorContext) {
    const profile = await this.getProfileUc.execute(actor.ownerPmId);
    const identitySource = actor.identitySource || profile.source || 'UPWARD_PM';
    return {
      data: {
        profile,
        identitySource,
        canLinkInventory: identitySource === 'UPWARD_PM',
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
