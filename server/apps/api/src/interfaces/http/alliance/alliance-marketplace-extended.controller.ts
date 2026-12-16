/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import {
  AllianceJwtAuthGuard,
  AllianceSessionJwtPayload,
  getAllianceJwtSecret,
} from '../../../application/auth/guards/alliance-jwt-auth.guard';
import { CurrentPmActor } from '../../../application/auth/decorators/current-pm-actor.decorator';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  ReviewCompanyMemberDto,
  SubmitAllianceVerificationDto,
} from '../../../application/alliance/dtos/alliance-onboarding.dto';
import {
  BulkCreateAllianceListingsDto,
  PresignTempAllianceMediaDto,
} from '../../../application/alliance/dtos/alliance-bulk-listing.dto';
import {
  CreateAllianceShareDto,
  TrackAllianceShareEventDto,
} from '../../../application/alliance/dtos/alliance-share.dto';
import { ListAllianceCompaniesUseCase } from '../../../application/alliance/use-cases/list-alliance-companies.use-case';
import { SubmitAllianceVerificationUseCase } from '../../../application/alliance/use-cases/submit-alliance-verification.use-case';
import { PresignAllianceVerificationDocUseCase } from '../../../application/alliance/use-cases/presign-alliance-verification-doc.use-case';
import { ReviewAllianceCompanyMemberUseCase } from '../../../application/alliance/use-cases/review-alliance-company-member.use-case';
import { PresignTempAllianceMediaUseCase } from '../../../application/alliance/use-cases/presign-temp-alliance-media.use-case';
import { BulkCreateAllianceListingsUseCase } from '../../../application/alliance/use-cases/bulk-create-alliance-listings.use-case';
import { CreateAllianceShareCollectionUseCase } from '../../../application/alliance/use-cases/create-alliance-share-collection.use-case';
import { ListAllianceShareCollectionsUseCase } from '../../../application/alliance/use-cases/list-alliance-share-collections.use-case';
import { ResolveAllianceShareCollectionUseCase } from '../../../application/alliance/use-cases/resolve-alliance-share-collection.use-case';
import { TrackAllianceShareEventUseCase } from '../../../application/alliance/use-cases/track-alliance-share-event.use-case';

@Controller()
export class AllianceMarketplaceExtendedController {
  private readonly jwtService = new JwtService();

  constructor(
    private readonly listCompaniesUc: ListAllianceCompaniesUseCase,
    private readonly submitVerificationUc: SubmitAllianceVerificationUseCase,
    private readonly presignVerificationDocUc: PresignAllianceVerificationDocUseCase,
    private readonly reviewCompanyMemberUc: ReviewAllianceCompanyMemberUseCase,
    private readonly presignTempMediaUc: PresignTempAllianceMediaUseCase,
    private readonly bulkCreateListingsUc: BulkCreateAllianceListingsUseCase,
    private readonly createShareUc: CreateAllianceShareCollectionUseCase,
    private readonly listSharesUc: ListAllianceShareCollectionsUseCase,
    private readonly resolveShareUc: ResolveAllianceShareCollectionUseCase,
    private readonly trackShareEventUc: TrackAllianceShareEventUseCase,
  ) {}

  private extractOptionalAlliancePmId(req: Request): number | undefined {
    const token = (req as any)?.cookies?.['alliance_access_token'];
    if (!token) return undefined;
    try {
      const decoded = this.jwtService.verify<AllianceSessionJwtPayload>(token, {
        secret: getAllianceJwtSecret(),
        audience: 'upward-alliance',
      });
      return decoded?.ownerPmId;
    } catch {
      return undefined;
    }
  }

  // --- Company Directory & Verification ---

  @Get('alliance/companies')
  async listCompanies(@Query('search') search?: string) {
    const data = await this.listCompaniesUc.execute(search);
    return { data };
  }

  @Post('alliance/verification/document/presign')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async presignVerificationDoc(
    @Body() dto: PresignTempAllianceMediaDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.presignVerificationDocUc.execute(dto, actor);
    return { data };
  }

  @Post('alliance/verification/submit')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async submitVerification(
    @Body() dto: SubmitAllianceVerificationDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.submitVerificationUc.execute(dto, actor);
    return { data };
  }

  @Post('alliance/companies/:companyUuid/members/:profileUuid/review')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async reviewCompanyMember(
    @Param('companyUuid') companyUuid: string,
    @Param('profileUuid') profileUuid: string,
    @Body() dto: ReviewCompanyMemberDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.reviewCompanyMemberUc.execute(
      companyUuid,
      profileUuid,
      dto,
      actor,
    );
    return { data };
  }

  // --- Eager Pre-Listing Media Presign & Bulk Multi-Unit Upload ---

  @Post('pm/alliance/listings/media/presign-temp')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async presignTempMedia(
    @Body() dto: PresignTempAllianceMediaDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.presignTempMediaUc.execute(dto, actor);
    return { data };
  }

  @Post('pm/alliance/listings/bulk')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async bulkCreateListings(
    @Body() dto: BulkCreateAllianceListingsDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.bulkCreateListingsUc.execute(dto, actor);
    return { data };
  }

  // --- Dual Multi-Property Share Collections & Action Tracking ---

  @Post('pm/alliance/shares')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createShare(
    @Body() dto: CreateAllianceShareDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.createShareUc.execute(dto, actor);
    return { data };
  }

  @Get('pm/alliance/shares')
  @UseGuards(AllianceJwtAuthGuard)
  async listShares(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.listSharesUc.execute(actor);
    return { data };
  }

  @Get('public/alliance/shares/:token')
  async resolveShare(@Param('token') token: string, @Req() req: Request) {
    const viewerPmId = this.extractOptionalAlliancePmId(req);
    const data = await this.resolveShareUc.execute(token, viewerPmId);
    return { data };
  }

  @Post('public/alliance/shares/:token/events')
  @HttpCode(HttpStatus.CREATED)
  async trackShareEvent(
    @Param('token') token: string,
    @Body() dto: TrackAllianceShareEventDto,
    @Req() req: Request,
  ) {
    const viewerPmId = this.extractOptionalAlliancePmId(req);
    const data = await this.trackShareEventUc.execute(token, dto, viewerPmId);
    return { data };
  }
}
