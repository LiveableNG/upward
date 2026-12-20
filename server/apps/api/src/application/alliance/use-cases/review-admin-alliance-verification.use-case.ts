/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { ReviewAdminAllianceVerificationDto } from '../dtos/alliance-onboarding.dto';
import { AllianceNotificationService } from '../services/alliance-notification.service';

@Injectable()
export class ReviewAdminAllianceVerificationUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute(profileUuid: string, dto: ReviewAdminAllianceVerificationDto) {
    const profile = await (this.prisma as any).upward_alliance_pm_profile.findUnique({
      where: { uuid: profileUuid },
      include: { company: true },
    });

    if (!profile) {
      throw new NotFoundException('Alliance profile not found');
    }

    const isApproved = dto.decision === 'VERIFIED';

    const updated = await this.prisma.$transaction(async (tx: any) => {
      // If verifying a company-directory submission, approve company & membership too
      if (profile.companyId && profile.verificationMethod === 'COMPANY_DIRECTORY') {
        if (isApproved && profile.company?.status === 'PENDING') {
          await tx.upward_alliance_company.update({
            where: { id: profile.companyId },
            data: { status: 'APPROVED' },
          });
        }
      }

      return tx.upward_alliance_pm_profile.update({
        where: { id: profile.id },
        data: {
          verificationStatus: dto.decision,
          verifiedAt: isApproved ? new Date() : null,
          isEnabled: isApproved ? true : profile.isEnabled,
          ...(profile.companyId
            ? { companyMembershipStatus: isApproved ? 'APPROVED' : 'REJECTED' }
            : {}),
        },
        include: { company: true },
      });
    });

    if (this.allianceNotifications && profile.pmId) {
      await this.allianceNotifications.notifyPm(profile.pmId, {
        title: isApproved ? 'Account Verified on Upward Alliance' : 'Verification Needs Attention',
        message: isApproved
          ? 'Your Upward Alliance account has been verified! You can now publish listings and invite sub-agents.'
          : 'Your verification submission was not approved. Please review your details and resubmit.',
        type: isApproved ? 'ALLIANCE_VERIFICATION_APPROVED' : 'ALLIANCE_VERIFICATION_REJECTED',
        url: isApproved ? '/listings/new' : '/verify',
        isPopup: true,
        email: {
          subject: isApproved
            ? 'Verified: Your Upward Alliance Account Is Approved'
            : 'Update on Your Upward Alliance Verification',
          heading: isApproved ? 'Your Account Is Verified!' : 'Verification Update Required',
          bodyHtml: isApproved
            ? `<p>Congratulations! Your Upward Alliance verification has been approved.</p><p>You now have full access to publish listings, configure settlement accounts, and manage your team.</p>`
            : `<p>Your recent Upward Alliance verification submission was not approved. Please review your credentials and submit again from your Verification page.</p>`,
          ctaLabel: isApproved ? 'Publish Your First Listing' : 'Review Verification',
          ctaUrl: isApproved ? '/listings/new' : '/verify',
        },
      });
    }

    return updated;
  }
}
