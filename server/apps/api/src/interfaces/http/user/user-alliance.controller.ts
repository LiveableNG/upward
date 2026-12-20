import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard';
import { SubmitAllianceRatingUseCase } from '../../../application/alliance/use-cases/submit-alliance-rating.use-case';
import { GetUserAllianceJourneysUseCase } from '../../../application/alliance/use-cases/get-user-alliance-journeys.use-case';
import { WithdrawUserAllianceJourneyUseCase } from '../../../application/alliance/use-cases/withdraw-user-alliance-journey.use-case';
import { SubmitAllianceRatingDto } from '../../../application/alliance/dtos/alliance-rating.dto';

@UseGuards(JwtAuthGuard)
@Controller('user/alliance')
export class UserAllianceController {
  constructor(
    private readonly submitRatingUc: SubmitAllianceRatingUseCase,
    private readonly getJourneysUc: GetUserAllianceJourneysUseCase,
    private readonly withdrawJourneyUc: WithdrawUserAllianceJourneyUseCase,
  ) {}

  @Get('journeys')
  async getUserJourneys(@Req() req: any) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.getJourneysUc.execute(userIdentifier);
    return {
      success: true,
      data,
    };
  }

  @Patch('journeys/:referralUuid/withdraw')
  async withdrawJourney(
    @Param('referralUuid') referralUuid: string,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.withdrawJourneyUc.execute(referralUuid, userIdentifier);
    return {
      success: true,
      data,
    };
  }

  @Post('ratings')
  async submitClientRating(
    @Body() dto: SubmitAllianceRatingDto,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const result = await this.submitRatingUc.execute(dto, {
      type: 'CLIENT',
      userId: userIdentifier,
    });
    return {
      success: true,
      data: result,
      message: 'Rating submitted successfully',
    };
  }
}
