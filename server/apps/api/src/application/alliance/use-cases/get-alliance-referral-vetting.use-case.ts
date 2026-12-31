/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import {
  getAgencyTeamPmIdsForSubAgent,
  isPrincipalOfListingOwner,
  resolveAlliancePublishPolicy,
} from '../utils/alliance-actor-policy';
import { sanitizePackageFees } from '../utils/alliance-stage1-offer.util';
import {
  isBinaryS3DocumentKey,
  isS3HtmlTemplateKey,
} from '../utils/alliance-contract-template.util';
import {
  getConfirmedShortletDateRanges,
  sanitizeShortletConfigOrNull,
} from '../utils/alliance-shortlet.util';

function maskEmail(email?: string | null): string | null {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (trimmed.length <= 6) return '****';
  return `${trimmed.slice(0, 4)}****${trimmed.slice(-3)}`;
}

@Injectable()
export class GetAllianceReferralVettingUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly s3Service?: S3Service,
  ) {}

  async execute(referralUuid: string, actor: PmActorContext) {
    const pmId = actor.ownerPmId;

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { uuid: referralUuid },
      include: {
        listing: {
          select: {
            id: true,
            uuid: true,
            pmId: true,
            title: true,
            intent: true,
            shortletConfig: true,
            titleDocumentType: true,
            price: true,
            currency: true,
            packageFees: true,
            documentTemplateId: true,
            coBrokerCommissionType: true,
            coBrokerCommissionRate: true,
            subAgentCommissionRate: true,
          },
        },
        offers: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });

    if (!referral || !referral.listing) {
      throw new NotFoundException('Referral not found');
    }

    const listingOwnerPmId: number = referral.listing.pmId;
    const isListingOwner = listingOwnerPmId === pmId;
    const isPrincipalOfOwner =
      !isListingOwner && (await isPrincipalOfListingOwner(this.prisma, pmId, listingOwnerPmId));
    const isReferringAgent = referral.referringPmId === pmId;

    if (!isListingOwner && !isPrincipalOfOwner && !isReferringAgent) {
      throw new ForbiddenException('You do not have access to this referral');
    }

    // Resolve actor's policy to know if they are a supervised sub-agent or Principal
    let actorPolicy: Awaited<ReturnType<typeof resolveAlliancePublishPolicy>> | null = null;
    try {
      actorPolicy = await resolveAlliancePublishPolicy(this.prisma, pmId);
    } catch {
      actorPolicy = null;
    }

    // Determine Principal PM ID (who owns templates & settlement accounts).
    // Independently verified sub-agents own their own listings/templates/payouts.
    let principalPmId = listingOwnerPmId;
    const ownerProfile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: listingOwnerPmId },
      select: {
        parentProfileId: true,
        subAgentStatus: true,
        verificationStatus: true,
        parentProfile: { select: { pmId: true } },
      },
    });
    if (
      ownerProfile?.parentProfileId &&
      ownerProfile?.subAgentStatus === 'APPROVED' &&
      ownerProfile?.verificationStatus !== 'VERIFIED' &&
      ownerProfile?.parentProfile?.pmId
    ) {
      principalPmId = ownerProfile.parentProfile.pmId;
    }

    const actorIsPrincipal = pmId === principalPmId;
    const actorIsSubAgentOfListing = Boolean(
      (actorPolicy?.isSupervisedSubAgent && actorPolicy.principalPmId === principalPmId) ||
        actorPolicy?.linkedPrincipalPmId === principalPmId,
    );

    // Locked business rules:
    // - Principal can create Total Package offers for ALL leads (own, sub-agent, external).
    // - Supervised Sub-Agent can draft Total Package offers ONLY for their own lead (referringPmId === pmId),
    //   using existing Principal templates (cannot create templates).
    // - External Agent CANNOT draft Total Package offers or contracts.
    const canCreateOffer =
      actorIsPrincipal || (actorIsSubAgentOfListing && referral.referringPmId === pmId);
    const canCreateTemplate = actorIsPrincipal;

    // Calculate locked one-time commission fee for this referral
    let isSubAgentReferrer = false;
    if (referral.referringPmId) {
      const refTeam = await getAgencyTeamPmIdsForSubAgent(this.prisma, referral.referringPmId);
      if (
        refTeam.includes(listingOwnerPmId) ||
        (referral.referringPmId === listingOwnerPmId && refTeam.length > 0)
      ) {
        isSubAgentReferrer = true;
      }
    }
    const isDirectPrincipalLead =
      referral.referringPmId === principalPmId && !isSubAgentReferrer;

    const baseRent = Number(referral.listing.price || 0);
    let lockedCommissionAmount = 0;
    if (!isDirectPrincipalLead) {
      if (isSubAgentReferrer) {
        lockedCommissionAmount = Math.max(0, Math.round(Number(referral.listing.subAgentCommissionRate ?? 0)));
      } else {
        const raw = Number(referral.listing.coBrokerCommissionRate ?? 0);
        lockedCommissionAmount =
          referral.listing.coBrokerCommissionType === 'PERCENTAGE'
            ? Math.round((baseRent * raw) / 100)
            : Math.max(0, Math.round(raw));
      }
    }

    // Fetch Upward Credibility Score if matchedUserId exists
    let upwardScore: number | null = null;
    let scoreTier: string | null = null;
    let isVerifiedUser = false;
    if (referral.matchedUserId) {
      const user = await this.prisma.upward_user.findUnique({
        where: { id: referral.matchedUserId },
        select: { id: true, isIdentityVerified: true },
      });
      isVerifiedUser = Boolean(user?.isIdentityVerified);

      const scoreRow = await (this.prisma as any).upward_credit_score
        ?.findFirst({
          where: { userId: referral.matchedUserId },
          orderBy: { createdAt: 'desc' },
          select: { score: true, tier: true },
        })
        .catch(() => null);
      if (scoreRow) {
        upwardScore = Number(scoreRow.score);
        scoreTier = scoreRow.tier || null;
      }
    }

    // Anti-stealing protection: for an external agent's lead, mask raw email/phone from the
    // Principal until a Total Package offer has been sent/signed/paid.
    const rawLatestOffer = referral.offers?.[0] || null;
    let latestOffer = rawLatestOffer;
    if (rawLatestOffer) {
      if (isS3HtmlTemplateKey(rawLatestOffer.contractContent)) {
        const fetchedHtml = this.s3Service
          ? await this.s3Service.getFileContent(rawLatestOffer.contractContent).catch(() => null)
          : null;
        latestOffer = {
          ...rawLatestOffer,
          contractContent: fetchedHtml,
          contractPreviewUrl: null,
        };
      } else if (isBinaryS3DocumentKey(rawLatestOffer.contractContent)) {
        const contractPreviewUrl = this.s3Service
          ? await this.s3Service.getDownloadUrl(rawLatestOffer.contractContent).catch(() => null)
          : null;
        latestOffer = {
          ...rawLatestOffer,
          contractPreviewUrl,
        };
      }
    }
    const isExternalAgentLead = !isSubAgentReferrer && !isDirectPrincipalLead;
    const contactsRevealed =
      isReferringAgent ||
      !isExternalAgentLead ||
      Boolean(latestOffer && ['SENT', 'SIGNED', 'PAID'].includes(latestOffer.status));

    // Fetch Principal's source & existing Upward PM / Alliance document templates
    const [principalProfile, rawTemplates] = await Promise.all([
      (this.prisma as any).upward_alliance_pm_profile.findUnique({
        where: { pmId: principalPmId },
        select: { source: true },
      }),
      (this.prisma as any).upward_pm_document_template.findMany({
        where: { pmId: principalPmId },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, uuid: true, name: true, type: true, content: true, updatedAt: true },
      }),
    ]);

    const availableTemplates = await Promise.all(
      rawTemplates.map(async (tpl: any) => {
        if (isS3HtmlTemplateKey(tpl.content)) {
          const fetchedHtml = this.s3Service
            ? await this.s3Service.getFileContent(tpl.content).catch(() => null)
            : null;
          return {
            ...tpl,
            content: fetchedHtml,
            previewUrl: null,
          };
        }
        if (isBinaryS3DocumentKey(tpl.content)) {
          const previewUrl = this.s3Service
            ? await this.s3Service.getDownloadUrl(tpl.content).catch(() => null)
            : null;
          return {
            ...tpl,
            content: null,
            previewUrl,
          };
        }
        return {
          ...tpl,
          content: tpl.content,
          previewUrl: null,
        };
      }),
    );

    const listingIntent: string = referral.listing.intent || 'RENT';
    const bookedDateRanges =
      listingIntent === 'SHORTLET'
        ? await getConfirmedShortletDateRanges(
            this.prisma,
            referral.listing.id,
            latestOffer?.id,
            referral.listing.shortletConfig,
          )
        : undefined;

    return {
      referralUuid: referral.uuid,
      dealToken: referral.shareToken || null,
      stage: referral.stage,
      status: referral.status,
      listingTitle: referral.listing.title,
      listingIntent,
      shortletConfig: sanitizeShortletConfigOrNull(listingIntent, referral.listing.shortletConfig),
      titleDocumentType: referral.listing.titleDocumentType ?? null,
      bookedDateRanges,
      currency: referral.listing.currency || 'NGN',
      lockedBaseRent: baseRent,
      lockedCommissionAmount,
      canCreateOffer,
      canCreateTemplate,
      principalSource: (principalProfile?.source || 'UPWARD_PM') as
        | 'UPWARD_PM'
        | 'GOOD_TENANTS'
        | 'ALLIANCE_DIRECT',
      isExternalAgentLead,
      tenantVetting: {
        displayName: referral.clientName,
        email: contactsRevealed ? referral.clientEmail : maskEmail(referral.clientEmail),
        phone: contactsRevealed ? referral.clientPhone : maskPhone(referral.clientPhone),
        contactsRevealed,
        upwardScore,
        scoreTier,
        isVerifiedUser,
      },
      availableTemplates,
      listingPackageFees: sanitizePackageFees(referral.listing.packageFees),
      listingDocumentTemplateId: referral.listing.documentTemplateId ?? null,
      latestOffer,
    };
  }
}
