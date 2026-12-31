/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { S3Service } from '../../../shared/infrastructure/common/s3/s3.service';
import { isS3DocumentTemplateKey } from '../utils/alliance-contract-template.util';

export type GuestDealAccountState = 'CLAIMED' | 'UNCLAIMED' | 'EXISTING_ACCOUNT' | 'GUEST';

@Injectable()
export class GetGuestAllianceDealUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly s3Service?: S3Service,
  ) {}

  async execute(shareToken: string) {
    const token = String(shareToken || '').trim();
    if (!token) throw new NotFoundException('Deal link is invalid');

    const referral = await (this.prisma as any).upward_alliance_referral.findUnique({
      where: { shareToken: token },
      include: {
        listing: {
          include: {
            media: { orderBy: { sortOrder: 'asc' }, take: 1 },
            pm: {
              select: {
                uuid: true,
                businessName: true,
                firstName: true,
                lastName: true,
                phone: true,
                allianceProfile: {
                  select: { companyName: true, displayName: true, pmTitle: true, phone: true },
                },
              },
            },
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
      throw new NotFoundException('Deal room not found or link has expired');
    }

    const listing = referral.listing;
    const primaryMediaRow = listing.media?.[0] || null;
    let primaryImageUrl: string | null = null;
    if (primaryMediaRow && this.s3Service) {
      primaryImageUrl = await this.s3Service
        .getDownloadUrl(primaryMediaRow.storageKey || primaryMediaRow.publicUrl)
        .catch(() => null);
    }

    const rawOffer = referral.offers?.[0] || null;
    let offer = rawOffer;
    if (rawOffer) {
      const hasLegacyCommissionItem = (rawOffer.items || []).some(
        (item: any) =>
          String(item.category || '').toUpperCase() === 'COMMISSION' &&
          Number(item.amount) > 0,
      );
      offer = hasLegacyCommissionItem
        ? { ...rawOffer }
        : { ...rawOffer, commissionAmount: 0 };

      if (isS3DocumentTemplateKey(rawOffer.contractContent)) {
        const contractPreviewUrl = this.s3Service
          ? await this.s3Service.getDownloadUrl(rawOffer.contractContent).catch(() => null)
          : null;
        offer = {
          ...offer,
          contractPreviewUrl,
          isExternalDocument: true,
        };
      }
    }

    let accountState: GuestDealAccountState = 'GUEST';
    if (referral.matchedUserId) {
      const linkedUser = await this.prisma.upward_user.findUnique({
        where: { id: referral.matchedUserId },
        select: { id: true, isFromInvite: true, joinedAt: true },
      });
      if (linkedUser) {
        accountState =
          linkedUser.isFromInvite && !linkedUser.joinedAt ? 'UNCLAIMED' : 'CLAIMED';
      }
    } else if (referral.clientNormalizedEmail || referral.clientNormalizedPhone) {
      const orClauses: any[] = [];
      if (referral.clientNormalizedEmail) {
        orClauses.push({ emailHash: this.encryption.hash(referral.clientNormalizedEmail) });
      }
      if (referral.clientNormalizedPhone) {
        orClauses.push({ phoneHash: this.encryption.hash(referral.clientNormalizedPhone) });
      }
      if (orClauses.length > 0) {
        const existing = await this.prisma.upward_user.findFirst({
          where: { OR: orClauses },
          select: { id: true },
        });
        if (existing) accountState = 'EXISTING_ACCOUNT';
      }
    }

    const safeDecrypt = (val?: string | null) => {
      if (!val) return '';
      try {
        return this.encryption.decrypt(val);
      } catch {
        return val;
      }
    };

    const pmName =
      listing.pm?.allianceProfile?.companyName ||
      listing.pm?.allianceProfile?.displayName ||
      safeDecrypt(listing.pm?.businessName) ||
      `${safeDecrypt(listing.pm?.firstName)} ${safeDecrypt(listing.pm?.lastName)}`.trim() ||
      'Property Manager';

    const revealHostPhone =
      listing.intent === 'SHORTLET' && rawOffer?.status === 'PAID';
    const hostPhone = revealHostPhone
      ? listing.pm?.allianceProfile?.phone || safeDecrypt(listing.pm?.phone) || null
      : null;

    return {
      token,
      referralUuid: referral.uuid,
      stage: referral.stage,
      status: referral.status,
      clientName: referral.clientName,
      clientEmail: referral.clientEmail,
      clientPhone: referral.clientPhone,
      accountState,
      listing: {
        uuid: listing.uuid,
        title: listing.title,
        intent: listing.intent,
        shortletConfig: listing.shortletConfig ?? null,
        titleDocumentType: listing.titleDocumentType ?? null,
        status: listing.status,
        price: listing.price,
        currency: listing.currency || 'NGN',
        address: listing.address,
        city: listing.city,
        state: listing.state,
        country: listing.country,
        primaryImageUrl,
      },
      pm: {
        displayName: pmName,
        pmTitle: listing.pm?.allianceProfile?.pmTitle || null,
        phone: hostPhone,
      },
      offer,
    };
  }
}
