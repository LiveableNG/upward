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
import { AcceptUserAllianceJourneyUseCase } from '../../../application/alliance/use-cases/accept-user-alliance-journey.use-case';
import { GetUserAllianceOfferUseCase } from '../../../application/alliance/use-cases/get-user-alliance-offer.use-case';
import { SignAllianceOfferUseCase } from '../../../application/alliance/use-cases/sign-alliance-offer.use-case';
import { DeclineUserAllianceOfferUseCase } from '../../../application/alliance/use-cases/decline-user-alliance-offer.use-case';
import { PayAllianceOfferUseCase } from '../../../application/alliance/use-cases/pay-alliance-offer.use-case';
import { InitializeAllianceOfferPaymentUseCase } from '../../../application/alliance/use-cases/initialize-alliance-offer-payment.use-case';
import {
  PayAllianceOfferDto,
  SignAllianceOfferDto,
} from '../../../application/alliance/dtos/alliance-offer.dto';
import { SubmitAllianceRatingDto } from '../../../application/alliance/dtos/alliance-rating.dto';

@UseGuards(JwtAuthGuard)
@Controller('user/alliance')
export class UserAllianceController {
  constructor(
    private readonly submitRatingUc: SubmitAllianceRatingUseCase,
    private readonly getJourneysUc: GetUserAllianceJourneysUseCase,
    private readonly withdrawJourneyUc: WithdrawUserAllianceJourneyUseCase,
    private readonly acceptJourneyUc: AcceptUserAllianceJourneyUseCase,
    private readonly getOfferUc: GetUserAllianceOfferUseCase,
    private readonly signOfferUc: SignAllianceOfferUseCase,
    private readonly declineOfferUc: DeclineUserAllianceOfferUseCase,
    private readonly payOfferUc: PayAllianceOfferUseCase,
    private readonly initOfferPaymentUc: InitializeAllianceOfferPaymentUseCase,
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

  @Patch('journeys/:referralUuid/accept')
  async acceptJourney(
    @Param('referralUuid') referralUuid: string,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.acceptJourneyUc.execute(referralUuid, userIdentifier);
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

  @Get('journeys/:referralUuid/offer')
  async getOffer(
    @Param('referralUuid') referralUuid: string,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.getOfferUc.execute(referralUuid, userIdentifier);
    return { success: true, data };
  }

  @Post('journeys/:referralUuid/offer/sign')
  async signOffer(
    @Param('referralUuid') referralUuid: string,
    @Body() dto: SignAllianceOfferDto,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.signOfferUc.execute(referralUuid, dto, userIdentifier);
    return { success: true, data };
  }

  @Patch('journeys/:referralUuid/offer/decline')
  async declineOffer(
    @Param('referralUuid') referralUuid: string,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.declineOfferUc.execute(referralUuid, userIdentifier);
    return { success: true, data };
  }

  @Post('journeys/:referralUuid/offer/pay/initialize')
  async initializeOfferPayment(
    @Param('referralUuid') referralUuid: string,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.initOfferPaymentUc.execute(referralUuid, userIdentifier);
    return { success: true, data };
  }

  @Post('journeys/:referralUuid/offer/pay')
  async payOffer(
    @Param('referralUuid') referralUuid: string,
    @Body() dto: PayAllianceOfferDto,
    @Req() req: any,
  ) {
    const userIdentifier = req.user?.id || req.user?.sub;
    const data = await this.payOfferUc.execute(referralUuid, dto, userIdentifier);
    return { success: true, data };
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
