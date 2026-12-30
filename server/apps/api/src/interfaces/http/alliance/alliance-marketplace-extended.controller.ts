/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
  CreateAllianceSettlementAccountDto,
  PresignTempAllianceMediaDto,
  QuickCreateAlliancePropertyDto,
  UploadTempAllianceMediaDto,
} from '../../../application/alliance/dtos/alliance-bulk-listing.dto';
import {
  CreateAllianceShareDto,
  TrackAllianceShareEventDto,
} from '../../../application/alliance/dtos/alliance-share.dto';
import {
  RequestJoinPrincipalDto,
  ReviewSubAgentDto,
} from '../../../application/alliance/dtos/alliance-sub-agent.dto';
import { ListAllianceCompaniesUseCase } from '../../../application/alliance/use-cases/list-alliance-companies.use-case';
import { SubmitAllianceVerificationUseCase } from '../../../application/alliance/use-cases/submit-alliance-verification.use-case';
import { PresignAllianceVerificationDocUseCase } from '../../../application/alliance/use-cases/presign-alliance-verification-doc.use-case';
import { UploadAllianceVerificationDocUseCase } from '../../../application/alliance/use-cases/upload-alliance-verification-doc.use-case';
import { DeleteAllianceVerificationDocUseCase } from '../../../application/alliance/use-cases/delete-alliance-verification-doc.use-case';
import { ReviewAllianceCompanyMemberUseCase } from '../../../application/alliance/use-cases/review-alliance-company-member.use-case';
import { PresignTempAllianceMediaUseCase } from '../../../application/alliance/use-cases/presign-temp-alliance-media.use-case';
import { UploadTempAllianceMediaUseCase } from '../../../application/alliance/use-cases/upload-temp-alliance-media.use-case';
import { BulkCreateAllianceListingsUseCase } from '../../../application/alliance/use-cases/bulk-create-alliance-listings.use-case';
import { GetBulkAllianceListingsJobUseCase } from '../../../application/alliance/use-cases/get-bulk-alliance-listings-job.use-case';
import { GetAllianceComposerContextUseCase } from '../../../application/alliance/use-cases/get-alliance-composer-context.use-case';
import { QuickCreateAlliancePropertyUseCase } from '../../../application/alliance/use-cases/quick-create-alliance-property.use-case';
import { CreateAllianceSettlementAccountUseCase } from '../../../application/alliance/use-cases/create-alliance-settlement-account.use-case';
import { CreateAllianceShareCollectionUseCase } from '../../../application/alliance/use-cases/create-alliance-share-collection.use-case';
import { ListAllianceShareCollectionsUseCase } from '../../../application/alliance/use-cases/list-alliance-share-collections.use-case';
import { ListReceivedAllianceShareCollectionsUseCase } from '../../../application/alliance/use-cases/list-received-alliance-share-collections.use-case';
import { RevokeAllianceShareCollectionUseCase } from '../../../application/alliance/use-cases/revoke-alliance-share-collection.use-case';
import { ListShareableAllianceListingsUseCase } from '../../../application/alliance/use-cases/list-shareable-alliance-listings.use-case';
import { ResolveAllianceShareCollectionUseCase } from '../../../application/alliance/use-cases/resolve-alliance-share-collection.use-case';
import { TrackAllianceShareEventUseCase } from '../../../application/alliance/use-cases/track-alliance-share-event.use-case';
import { GetPrincipalTeamOverviewUseCase } from '../../../application/alliance/use-cases/get-principal-team-overview.use-case';
import { RequestJoinPrincipalUseCase } from '../../../application/alliance/use-cases/request-join-principal.use-case';
import { ReviewSubAgentUseCase } from '../../../application/alliance/use-cases/review-sub-agent.use-case';
import { ResolvePrincipalInviteUseCase } from '../../../application/alliance/use-cases/resolve-principal-invite.use-case';
import { GetAllianceReferralVettingUseCase } from '../../../application/alliance/use-cases/get-alliance-referral-vetting.use-case';
import { CreateAllianceDocumentTemplateUseCase } from '../../../application/alliance/use-cases/create-alliance-document-template.use-case';
import { ListAllianceDocumentTemplatesUseCase } from '../../../application/alliance/use-cases/list-alliance-document-templates.use-case';
import { UpdateAllianceDocumentTemplateUseCase } from '../../../application/alliance/use-cases/update-alliance-document-template.use-case';
import { DeleteAllianceDocumentTemplateUseCase } from '../../../application/alliance/use-cases/delete-alliance-document-template.use-case';
import { ListAllianceMediaLibraryUseCase } from '../../../application/alliance/use-cases/list-alliance-media-library.use-case';
import { DeleteAllianceMediaAssetUseCase } from '../../../application/alliance/use-cases/delete-alliance-media-asset.use-case';
import { CreateAllianceTotalPackageOfferUseCase } from '../../../application/alliance/use-cases/create-alliance-total-package-offer.use-case';
import { ApproveAllianceOfferUseCase } from '../../../application/alliance/use-cases/approve-alliance-offer.use-case';
import {
  CreateAllianceDocumentTemplateDto,
  CreateAllianceTotalPackageOfferDto,
  UpdateAllianceDocumentTemplateDto,
} from '../../../application/alliance/dtos/alliance-offer.dto';
import {
  GetDocumentSignatureContextUseCase,
  SavePmSignatureUseCase,
  UploadPmSignatureUseCase,
} from '../../../application/pm/use-cases/branding';

@Controller()
export class AllianceMarketplaceExtendedController {
  private readonly jwtService = new JwtService();

  constructor(
    private readonly listCompaniesUc: ListAllianceCompaniesUseCase,
    private readonly submitVerificationUc: SubmitAllianceVerificationUseCase,
    private readonly presignVerificationDocUc: PresignAllianceVerificationDocUseCase,
    private readonly uploadVerificationDocUc: UploadAllianceVerificationDocUseCase,
    private readonly deleteVerificationDocUc: DeleteAllianceVerificationDocUseCase,
    private readonly reviewCompanyMemberUc: ReviewAllianceCompanyMemberUseCase,
    private readonly presignTempMediaUc: PresignTempAllianceMediaUseCase,
    private readonly uploadTempMediaUc: UploadTempAllianceMediaUseCase,
    private readonly bulkCreateListingsUc: BulkCreateAllianceListingsUseCase,
    private readonly getBulkListingsJobUc: GetBulkAllianceListingsJobUseCase,
    private readonly getComposerContextUc: GetAllianceComposerContextUseCase,
    private readonly quickCreatePropertyUc: QuickCreateAlliancePropertyUseCase,
    private readonly createSettlementAccountUc: CreateAllianceSettlementAccountUseCase,
    private readonly createShareUc: CreateAllianceShareCollectionUseCase,
    private readonly listSharesUc: ListAllianceShareCollectionsUseCase,
    private readonly listReceivedSharesUc: ListReceivedAllianceShareCollectionsUseCase,
    private readonly revokeShareUc: RevokeAllianceShareCollectionUseCase,
    private readonly listShareableListingsUc: ListShareableAllianceListingsUseCase,
    private readonly resolveShareUc: ResolveAllianceShareCollectionUseCase,
    private readonly trackShareEventUc: TrackAllianceShareEventUseCase,
    private readonly getTeamOverviewUc: GetPrincipalTeamOverviewUseCase,
    private readonly requestJoinPrincipalUc: RequestJoinPrincipalUseCase,
    private readonly reviewSubAgentUc: ReviewSubAgentUseCase,
    private readonly resolvePrincipalInviteUc: ResolvePrincipalInviteUseCase,
    private readonly getReferralVettingUc: GetAllianceReferralVettingUseCase,
    private readonly createTemplateUc: CreateAllianceDocumentTemplateUseCase,
    private readonly listTemplatesUc: ListAllianceDocumentTemplatesUseCase,
    private readonly updateTemplateUc: UpdateAllianceDocumentTemplateUseCase,
    private readonly deleteTemplateUc: DeleteAllianceDocumentTemplateUseCase,
    private readonly listMediaLibraryUc: ListAllianceMediaLibraryUseCase,
    private readonly deleteMediaAssetUc: DeleteAllianceMediaAssetUseCase,
    private readonly createOfferUc: CreateAllianceTotalPackageOfferUseCase,
    private readonly approveOfferUc: ApproveAllianceOfferUseCase,
    private readonly getDocSignatureContextUc: GetDocumentSignatureContextUseCase,
    private readonly uploadPmSignatureUc: UploadPmSignatureUseCase,
    private readonly savePmSignatureUc: SavePmSignatureUseCase,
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

  @Post('alliance/verification/document/upload')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async uploadVerificationDoc(
    @Body() dto: UploadTempAllianceMediaDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.uploadVerificationDocUc.execute(dto, actor);
    return { data };
  }

  @Delete('alliance/verification/document')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteVerificationDoc(
    @CurrentPmActor() actor: PmActorContext,
    @Body() body?: { url?: string },
  ) {
    const data = await this.deleteVerificationDocUc.execute(actor, body?.url);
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

  @Post('pm/alliance/listings/media/upload-temp')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async uploadTempMedia(
    @Body() dto: UploadTempAllianceMediaDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.uploadTempMediaUc.execute(dto, actor);
    return { data };
  }

  @Post('pm/alliance/listings/bulk')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  async bulkCreateListings(
    @Body() dto: BulkCreateAllianceListingsDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.bulkCreateListingsUc.execute(dto, actor);
    return { data };
  }

  @Get('pm/alliance/listings/bulk/jobs/:jobId')
  @UseGuards(AllianceJwtAuthGuard)
  async getBulkListingsJob(
    @Param('jobId') jobId: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.getBulkListingsJobUc.execute(jobId, actor);
    return { data };
  }

  @Get('pm/alliance/composer-context')
  @UseGuards(AllianceJwtAuthGuard)
  async getComposerContext(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.getComposerContextUc.execute(actor);
    return { data };
  }

  @Post('pm/alliance/inventory/properties')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async quickCreateProperty(
    @Body() dto: QuickCreateAlliancePropertyDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.quickCreatePropertyUc.execute(dto, actor);
    return { data };
  }

  @Post('pm/alliance/settlement-accounts')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createSettlementAccount(
    @Body() dto: CreateAllianceSettlementAccountDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.createSettlementAccountUc.execute(dto, actor);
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

  @Get('pm/alliance/shares/received')
  @UseGuards(AllianceJwtAuthGuard)
  async listReceivedShares(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.listReceivedSharesUc.execute(actor);
    return { data };
  }

  @Get('pm/alliance/shares/eligible-listings')
  @UseGuards(AllianceJwtAuthGuard)
  async listShareableListings(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.listShareableListingsUc.execute(actor);
    return { data };
  }

  @Patch('pm/alliance/shares/:uuid/revoke')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async revokeShare(
    @Param('uuid') uuid: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.revokeShareUc.execute(uuid, actor);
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

  // --- 1-Level Principal <-> Sub-Agent Supervision Hierarchy ---

  @Get('pm/alliance/team')
  @UseGuards(AllianceJwtAuthGuard)
  async getTeamOverview(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.getTeamOverviewUc.execute(actor);
    return { data };
  }

  @Post('pm/alliance/team/join')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async requestJoinPrincipal(
    @Body() dto: RequestJoinPrincipalDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.requestJoinPrincipalUc.execute(dto, actor);
    return { data };
  }

  @Patch('pm/alliance/team/sub-agents/:profileUuid/review')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async reviewSubAgent(
    @Param('profileUuid') profileUuid: string,
    @Body() dto: ReviewSubAgentDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.reviewSubAgentUc.execute(profileUuid, dto, actor);
    return { data };
  }

  @Get('public/alliance/principals/:slug')
  async resolvePrincipalInvite(@Param('slug') slug: string) {
    const data = await this.resolvePrincipalInviteUc.execute(slug);
    return { data };
  }

  // --- Total Package Offers, Tenant Vetting & Shared Contract Templates ---

  @Get('pm/alliance/referrals/:uuid/offer-context')
  @UseGuards(AllianceJwtAuthGuard)
  async getReferralOfferContext(
    @Param('uuid') uuid: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.getReferralVettingUc.execute(uuid, actor);
    return { data };
  }

  @Post('pm/alliance/referrals/:uuid/offer')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createTotalPackageOffer(
    @Param('uuid') uuid: string,
    @Body() dto: CreateAllianceTotalPackageOfferDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.createOfferUc.execute(uuid, dto, actor);
    return { data };
  }

  @Post('pm/alliance/referrals/:uuid/offers/approve')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async approveTotalPackageOffer(
    @Param('uuid') uuid: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.approveOfferUc.execute(uuid, actor);
    return { data };
  }

  @Get('pm/alliance/templates')
  @UseGuards(AllianceJwtAuthGuard)
  async listDocumentTemplates(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.listTemplatesUc.execute(actor);
    return { data };
  }

  @Post('pm/alliance/templates')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createDocumentTemplate(
    @Body() dto: CreateAllianceDocumentTemplateDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.createTemplateUc.execute(dto, actor);
    return { data };
  }

  @Patch('pm/alliance/templates/:uuid')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateDocumentTemplate(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateAllianceDocumentTemplateDto,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.updateTemplateUc.execute(uuid, dto, actor);
    return { data };
  }

  @Delete('pm/alliance/templates/:uuid')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteDocumentTemplate(
    @Param('uuid') uuid: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.deleteTemplateUc.execute(uuid, actor);
    return { data };
  }

  // --- Persistent Media Asset Library ---

  @Get('pm/alliance/media-library')
  @UseGuards(AllianceJwtAuthGuard)
  async listMediaLibrary(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.listMediaLibraryUc.execute(actor);
    return { data };
  }

  @Delete('pm/alliance/media-library/:uuid')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteMediaAsset(
    @Param('uuid') uuid: string,
    @CurrentPmActor() actor: PmActorContext,
  ) {
    const data = await this.deleteMediaAssetUc.execute(uuid, actor);
    return { data };
  }

  // --- Shared Signatures (reuses Upward PM upward_pm_signature infrastructure) ---

  @Get('pm/alliance/signatures')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async listSignatures(@CurrentPmActor() actor: PmActorContext) {
    const data = await this.getDocSignatureContextUc.execute({
      actorPmId: actor.ownerPmId,
    });
    return { data };
  }

  @Post('pm/alliance/signatures/upload')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async uploadSignature(
    @CurrentPmActor() actor: PmActorContext,
    @Body() body: { base64Data?: string; contentType?: string },
  ) {
    if (!body?.base64Data || !body?.contentType) {
      throw new BadRequestException('base64Data and contentType are required');
    }
    const data = await this.uploadPmSignatureUc.execute({
      pmId: actor.ownerPmId,
      base64Data: body.base64Data,
      contentType: body.contentType,
    });
    return { data };
  }

  @Post('pm/alliance/signatures')
  @UseGuards(AllianceJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async saveSignature(
    @CurrentPmActor() actor: PmActorContext,
    @Body()
    body: {
      name?: string;
      type?: string;
      fileKey?: string;
      content?: string;
      isDefault?: boolean;
    },
  ) {
    if (!body?.type) {
      throw new BadRequestException('Signature type is required');
    }
    const saved = await this.savePmSignatureUc.execute({
      pmId: actor.ownerPmId,
      name: body.name,
      type: body.type,
      fileKey: body.fileKey,
      content: body.content,
      isDefault: body.isDefault,
    });
    return {
      data: {
        ...saved,
        fileUrl: saved.fileKey
          ? `/api/v1/public/documents/signatures/${saved.uuid}/image`
          : null,
      },
    };
  }
}
