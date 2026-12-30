import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../../../application/auth/guards/optional-jwt-auth.guard';
import { GetPublicAllianceListingsUseCase } from '../../../application/alliance/use-cases/get-public-alliance-listings.use-case';
import { GetPublicAllianceListingDetailUseCase } from '../../../application/alliance/use-cases/get-public-alliance-listing-detail.use-case';
import { ResolvePublicAllianceReferralUseCase } from '../../../application/alliance/use-cases/resolve-public-alliance-referral.use-case';
import { SubmitAllianceInquiryUseCase } from '../../../application/alliance/use-cases/submit-alliance-inquiry.use-case';
import { GetGuestAllianceDealUseCase } from '../../../application/alliance/use-cases/get-guest-alliance-deal.use-case';
import { SignGuestAllianceDealUseCase } from '../../../application/alliance/use-cases/sign-guest-alliance-deal.use-case';
import { InitializeGuestAllianceDealPaymentUseCase } from '../../../application/alliance/use-cases/initialize-guest-alliance-deal-payment.use-case';
import { PayGuestAllianceDealUseCase } from '../../../application/alliance/use-cases/pay-guest-alliance-deal.use-case';
import { ClaimGuestAllianceAccountUseCase } from '../../../application/alliance/use-cases/claim-guest-alliance-account.use-case';
import {
  PayAllianceOfferDto,
  SignAllianceOfferDto,
} from '../../../application/alliance/dtos/alliance-offer.dto';
import { GetSubjectRatingSummaryUseCase } from '../../../application/alliance/use-cases/get-subject-rating-summary.use-case';
import { GetPublicAssetUseCase } from '../../../application/public/use-cases/documents/get-public-asset.use-case';
import {
  PublicAllianceMarketplaceQueryDto,
  SubmitAllianceInquiryDto,
} from '../../../application/alliance/dtos/alliance-public-marketplace.dto';
import { AllianceRatingSubjectType } from '../../../domains/alliance/alliance.entity';

@Controller('public/alliance')
export class PublicAllianceMarketplaceController {
  constructor(
    private readonly getPublicListingsUc: GetPublicAllianceListingsUseCase,
    private readonly getPublicListingDetailUc: GetPublicAllianceListingDetailUseCase,
    private readonly resolveReferralUc: ResolvePublicAllianceReferralUseCase,
    private readonly submitInquiryUc: SubmitAllianceInquiryUseCase,
    private readonly getGuestDealUc: GetGuestAllianceDealUseCase,
    private readonly signGuestDealUc: SignGuestAllianceDealUseCase,
    private readonly initGuestDealPaymentUc: InitializeGuestAllianceDealPaymentUseCase,
    private readonly payGuestDealUc: PayGuestAllianceDealUseCase,
    private readonly claimGuestAccountUc: ClaimGuestAllianceAccountUseCase,
    private readonly getRatingSummaryUc: GetSubjectRatingSummaryUseCase,
    private readonly getPublicAssetUc: GetPublicAssetUseCase,
  ) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Get('listings')
  async listListings(@Query() query: PublicAllianceMarketplaceQueryDto, @Req() req: any) {
    const userId = req.user?.id ? Number(req.user.id) : undefined;
    const result = await this.getPublicListingsUc.execute(query, userId);
    return {
      success: true,
      data: result.items,
      meta: result.meta,
    };
  }

  @Get('listings/:uuid')
  async getListingDetail(@Param('uuid') uuid: string, @Query('ref') ref?: string) {
    const data = await this.getPublicListingDetailUc.execute(uuid, ref);
    return {
      success: true,
      data,
    };
  }

  @Get('referrals/:shareToken')
  async resolveReferral(@Param('shareToken') shareToken: string) {
    const data = await this.resolveReferralUc.execute(shareToken);
    return {
      success: true,
      data,
    };
  }

  @Get('deal/:token')
  async getGuestDeal(@Param('token') token: string) {
    const data = await this.getGuestDealUc.execute(token);
    return { success: true, data };
  }

  @Post('deal/:token/sign')
  async signGuestDeal(
    @Param('token') token: string,
    @Body() dto: SignAllianceOfferDto,
  ) {
    const data = await this.signGuestDealUc.execute(token, dto);
    return { success: true, data };
  }

  @Post('deal/:token/pay/initialize')
  async initGuestDealPayment(@Param('token') token: string) {
    const data = await this.initGuestDealPaymentUc.execute(token);
    return { success: true, data };
  }

  @Post('deal/:token/pay')
  async payGuestDeal(
    @Param('token') token: string,
    @Body() dto: PayAllianceOfferDto,
  ) {
    const data = await this.payGuestDealUc.execute(token, dto);
    return { success: true, data };
  }

  @Post('deal/:token/claim')
  async claimGuestAccount(
    @Param('token') token: string,
    @Body() body: { claimToken: string; password: string },
  ) {
    const data = await this.claimGuestAccountUc.execute(token, body);
    return { success: true, data };
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('listings/:uuid/inquiries')
  async submitInquiry(
    @Param('uuid') uuid: string,
    @Body() dto: SubmitAllianceInquiryDto,
    @Req() req: any,
  ) {
    const userId = req.user?.id ? Number(req.user.id) : undefined;
    const result = await this.submitInquiryUc.execute(uuid, dto, userId);
    return {
      success: true,
      data: result,
      message: result.message,
    };
  }

  @Get('ratings/summary/:subjectType/:subjectId')
  async getRatingSummary(
    @Param('subjectType') subjectType: AllianceRatingSubjectType,
    @Param('subjectId') subjectId: string,
  ) {
    const data = await this.getRatingSummaryUc.execute(subjectType, Number(subjectId));
    return {
      success: true,
      data,
    };
  }

  @Get('media/:listingUuid/:filename')
  async getListingMedia(
    @Param('listingUuid') listingUuid: string,
    @Param('filename') filename: string,
    @Res({ passthrough: true }) res: any,
  ) {
    return this.getPublicAssetUc.execute(`alliance/listings/${listingUuid}/${filename}`, res);
  }
}
