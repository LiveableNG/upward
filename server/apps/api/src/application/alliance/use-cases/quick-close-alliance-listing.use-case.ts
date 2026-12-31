import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  IAllianceListingRepository,
  IAllianceProfileRepository,
  IAllianceReferralRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { QuickCloseAllianceListingDto } from '../dtos/alliance-commission.dto';
import { ConvertAllianceReferralUseCase } from './convert-alliance-referral.use-case';
import { isPrincipalOfListingOwner } from '../utils/alliance-actor-policy';
import { assertEmployeeListingAccess } from '../utils/alliance-employee-scope.util';

@Injectable()
export class QuickCloseAllianceListingUseCase {
  constructor(
    @Inject(ALLIANCE_LISTING_REPOSITORY)
    private readonly listingRepo: IAllianceListingRepository,
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    @Inject(ALLIANCE_REFERRAL_REPOSITORY)
    private readonly referralRepo: IAllianceReferralRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly convertReferralUseCase: ConvertAllianceReferralUseCase,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  private normalizeEmail(email?: string): string | null {
    if (!email) return null;
    const trimmed = email.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : null;
  }

  private normalizePhone(phone?: string): string | null {
    if (!phone) return null;
    let cleaned = phone.trim().replace(/\s+/g, '');
    if (!cleaned) return null;

    if (!cleaned.startsWith('+')) {
      if (cleaned.startsWith('0') && cleaned.length === 11) {
        cleaned = '+234' + cleaned.substring(1);
      } else if (cleaned.length === 10) {
        cleaned = '+234' + cleaned;
      }
    }
    return cleaned;
  }

  async execute(
    listingUuid: string,
    dto: QuickCloseAllianceListingDto,
    actor: PmActorContext,
  ) {
    const pmId = actor.ownerPmId;

    const listing = await this.listingRepo.findByUuid(listingUuid);
    if (!listing) {
      throw new NotFoundException('Alliance listing not found');
    }
    if (listing.status === 'ARCHIVED') {
      throw new BadRequestException('This listing has already been archived');
    }

    const profile = await this.profileRepo.findByPmId(pmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    const isListingOwner = listing.pmId === pmId;
    const isPrincipal =
      !isListingOwner && this.prisma
        ? await isPrincipalOfListingOwner(this.prisma, pmId, listing.pmId)
        : false;
    if (!isListingOwner && !isPrincipal) {
      throw new ForbiddenException(
        'Only the listing owner or Principal can mark this listing as rented',
      );
    }

    if (isListingOwner) {
      await assertEmployeeListingAccess(this.prisma, actor, listing);
    }

    // 1. Existing selected lead/referral: preserve exact agent attribution
    if (dto.referralUuid && dto.referralUuid.trim().length > 0) {
      const referral = await this.referralRepo.findByUuid(dto.referralUuid.trim());
      if (!referral || referral.listingId !== listing.id) {
        throw new NotFoundException('Selected lead was not found for this listing');
      }
      if (referral.status === 'CLOSED' || referral.status === 'LOST') {
        throw new BadRequestException('Selected lead is closed or lost and cannot be converted');
      }

      return this.convertReferralUseCase.execute(
        referral.uuid,
        {
          sourceAmount: dto.amountPaid,
          moveInDate: dto.moveInDate,
          tenancyDurationMonths: dto.tenancyDurationMonths,
          transactionReference: dto.transactionReference,
          notes: dto.notes?.trim() || 'Offline payment confirmed via Quick Close',
          receiptUrl: dto.receiptUrl,
          receiptFileName: dto.receiptFileName,
          receiptFileType: dto.receiptFileType,
          receiptFileSize: dto.receiptFileSize,
        },
        actor,
      );
    }

    // 2. Walk-in / WhatsApp / Direct offline tenant
    const tenantName = dto.tenantName?.trim() || '';
    const normalizedEmail = this.normalizeEmail(dto.tenantEmail);
    const normalizedPhone = this.normalizePhone(dto.tenantPhone);

    if (!tenantName) {
      throw new BadRequestException('Please select an existing lead or enter the tenant name');
    }
    if (!normalizedEmail && !normalizedPhone) {
      throw new BadRequestException(
        'Please provide a phone number or email address for the tenant',
      );
    }

    let matchedUser = normalizedEmail ? await this.userRepo.findByEmail(normalizedEmail) : null;
    if (!matchedUser && normalizedPhone) {
      matchedUser = await this.userRepo.findByPhone(normalizedPhone);
    }
    if (matchedUser && matchedUser.email?.endsWith('@upward.com')) {
      matchedUser = null;
    }

    const clientIdentityKey = matchedUser
      ? `usr:${matchedUser.id}`
      : normalizedEmail
        ? `email:${normalizedEmail}`
        : `phone:${normalizedPhone}`;

    // Reuse active referral if this tenant was already referred by an agent on this listing
    let referral = await this.referralRepo.findActiveReferral(listing.id, clientIdentityKey);
    if (!referral) {
      referral = await this.referralRepo.create({
        listingId: listing.id,
        referringPmId: listing.pmId,
        matchedUserId: matchedUser?.id ?? null,
        clientIdentityKey,
        clientName: tenantName,
        clientEmail: dto.tenantEmail?.trim() ?? null,
        clientPhone: dto.tenantPhone?.trim() ?? null,
        clientNormalizedEmail: normalizedEmail,
        clientNormalizedPhone: normalizedPhone,
        shareToken: randomUUID(),
        status: 'ACTIVE',
        stage: 'APPLICATION',
        notes: dto.notes?.trim() || 'Offline deal logged via Quick Close',
      });
    }

    return this.convertReferralUseCase.execute(
      referral.uuid,
      {
        sourceAmount: dto.amountPaid,
        moveInDate: dto.moveInDate,
        tenancyDurationMonths: dto.tenancyDurationMonths,
        transactionReference: dto.transactionReference,
        notes: dto.notes?.trim() || 'Offline payment confirmed via Quick Close',
        receiptUrl: dto.receiptUrl,
        receiptFileName: dto.receiptFileName,
        receiptFileType: dto.receiptFileType,
        receiptFileSize: dto.receiptFileSize,
      },
      actor,
    );
  }
}
