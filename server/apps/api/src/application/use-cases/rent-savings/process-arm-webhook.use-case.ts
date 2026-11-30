import { Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import * as crypto from 'crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'

export interface ArmWebhookPayload {
  // Official ARM Connect /merchant-crm-webhook fields (Guide p.13)
  membershipId?: string
  approvalStatus?: string
  merchantId?: string
  zanibalId?: string
  email?: string
  bvn?: string
  rejectionReason?: string
  rejectedDocuments?: unknown[]
  // Legacy / alternative envelope keys
  eventType?: string
  event?: string
  status?: string
  CustomerMembershipId?: string
  customerMembershipId?: string
  crmAccountNumber?: string
  CrmAccountNumber?: string
  customerEmail?: string
  CustomerEmail?: string
  customerId?: string
  purchaseId?: string
  withdrawalId?: string
  data?: Record<string, any>
  [key: string]: unknown
}

export interface ArmWebhookAuthMeta {
  token?: string
  headerSecret?: string
}

@Injectable()
export class ProcessArmWebhookUseCase {
  private readonly logger = new Logger(ProcessArmWebhookUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private assertAuthorizedWebhook(auth?: ArmWebhookAuthMeta): void {
    const configuredSecret = (
      this.configService?.get<string>('ARM_WEBHOOK_SECRET') ||
      process.env.ARM_WEBHOOK_SECRET ||
      ''
    ).trim()
    if (!configuredSecret) return

    const candidate = (auth?.headerSecret || auth?.token || '').trim()
    if (!candidate) {
      throw new UnauthorizedException('Missing ARM webhook secret token')
    }

    const expectedBuf = Buffer.from(configuredSecret)
    const candidateBuf = Buffer.from(candidate)
    if (
      expectedBuf.length !== candidateBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      throw new UnauthorizedException('Invalid ARM webhook secret token')
    }
  }

  private normalizeSyncStatus(rawStatus: string): {
    armSyncStatus?: 'APPROVED' | 'REJECTED' | 'SUBMITTED'
    providerCrmStatus?: 'Approved' | 'Rejected' | 'Submitted'
  } {
    const normalized = rawStatus.trim().toUpperCase()
    if (normalized.includes('APPROV')) {
      return { armSyncStatus: 'APPROVED', providerCrmStatus: 'Approved' }
    }
    if (normalized.includes('REJECT') || normalized.includes('FAIL')) {
      return { armSyncStatus: 'REJECTED', providerCrmStatus: 'Rejected' }
    }
    if (normalized.includes('SUBMIT') || normalized.includes('PENDING') || normalized.includes('REVIEW')) {
      return { armSyncStatus: 'SUBMITTED', providerCrmStatus: 'Submitted' }
    }
    return {}
  }

  async execute(payload: ArmWebhookPayload, auth?: ArmWebhookAuthMeta) {
    this.assertAuthorizedWebhook(auth)

    const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload || {}
    const approvalStatus = String(
      payload?.approvalStatus ||
        data?.approvalStatus ||
        payload?.status ||
        data?.status ||
        payload?.eventType ||
        payload?.event ||
        data?.eventType ||
        'UNKNOWN',
    ).trim()
    const membershipId = String(
      data?.customerMembershipId ||
        data?.CustomerMembershipId ||
        payload?.customerMembershipId ||
        payload?.CustomerMembershipId ||
        data?.membershipId ||
        payload?.membershipId ||
        '',
    ).trim()
    const crmAccountNumber = String(
      data?.crmAccountNumber ||
        data?.CrmAccountNumber ||
        payload?.crmAccountNumber ||
        payload?.CrmAccountNumber ||
        '',
    ).trim()
    const zanibalId = String(data?.zanibalId || payload?.zanibalId || '').trim()
    const rawEmail = String(
      data?.customerEmail ||
        data?.CustomerEmail ||
        payload?.customerEmail ||
        payload?.CustomerEmail ||
        data?.email ||
        payload?.email ||
        '',
    )
      .trim()
      .toLowerCase()
    const customerId = String(data?.customerId || payload?.customerId || '').trim()
    const cleanBvn = String(data?.bvn || payload?.bvn || '')
      .replace(/\D/g, '')
      .trim()
    const rejectionReason = String(
      data?.rejectionReason || data?.failureReason || payload?.rejectionReason || '',
    ).trim()

    this.logger.log(
      `Processing ARM Connect webhook [${approvalStatus}] membershipId=${membershipId || 'n/a'} email=${rawEmail || 'n/a'} zanibalId=${zanibalId || 'n/a'}`,
    )

    const omnibusMembershipId = (
      this.configService?.get<string>('ARM_OMNIBUS_MEMBERSHIP_ID') ||
      process.env.ARM_OMNIBUS_MEMBERSHIP_ID ||
      '3005679'
    ).trim()
    const merchantEmail = (
      this.configService?.get<string>('ARM_EMAIL') ||
      process.env.ARM_EMAIL ||
      ''
    )
      .trim()
      .toLowerCase()

    // Check if ARM sent our own merchant-level CRM approval webhook (Guide p.13)
    const isMerchantEvent =
      Boolean(membershipId && omnibusMembershipId && membershipId === omnibusMembershipId) ||
      Boolean(rawEmail && merchantEmail && rawEmail === merchantEmail)

    if (isMerchantEvent) {
      this.logger.log(
        `ARM merchant-level CRM webhook received: membershipId=${membershipId || omnibusMembershipId}, status=${approvalStatus}`,
      )
      return {
        status: 'success',
        received: true,
        scope: 'MERCHANT',
        approvalStatus,
        membershipId: membershipId || null,
        zanibalId: zanibalId || null,
      }
    }

    let resolvedUserId: number | null = null

    if (membershipId || customerId) {
      const kyc = await this.prisma.upward_kyc_verification.findFirst({
        where: {
          armCustomerMembershipId: {
            in: [membershipId, customerId].filter(Boolean),
          },
        },
        select: { userId: true },
      })
      resolvedUserId = kyc?.userId ?? null
    }

    if (!resolvedUserId && rawEmail) {
      const emailHash = this.encryption.hash(rawEmail)
      const user = await this.prisma.upward_user.findUnique({
        where: { emailHash },
        select: { id: true },
      })
      resolvedUserId = user?.id ?? null
    }

    if (!resolvedUserId && cleanBvn.length === 11) {
      const bvnHash = this.encryption.hash(cleanBvn)
      const kycByBvn = await this.prisma.upward_kyc_verification.findFirst({
        where: { idType: 'BVN', idNumberHash: bvnHash },
        orderBy: { createdAt: 'desc' },
        select: { userId: true },
      })
      resolvedUserId = kycByBvn?.userId ?? null
    }

    const { armSyncStatus, providerCrmStatus } = this.normalizeSyncStatus(approvalStatus)

    if (resolvedUserId) {
      await this.prisma.upward_kyc_verification.updateMany({
        where: { userId: resolvedUserId },
        data: {
          ...(membershipId ? { armCustomerMembershipId: membershipId } : {}),
          ...(crmAccountNumber ? { armCrmAccountNumber: crmAccountNumber } : {}),
          ...(zanibalId ? { armZanibalId: zanibalId } : {}),
          ...(armSyncStatus ? { armSyncStatus } : {}),
          ...(armSyncStatus === 'APPROVED' ? { armFailureReason: null } : {}),
          ...(armSyncStatus === 'REJECTED' && rejectionReason
            ? { armFailureReason: rejectionReason }
            : {}),
          armCompletedSections: 63,
        },
      })

      await this.prisma.upward_rent_vault.updateMany({
        where: { userId: resolvedUserId },
        data: {
          ...(membershipId ? { providerMembershipId: membershipId } : {}),
          ...(crmAccountNumber ? { providerAccountNumber: crmAccountNumber } : {}),
          ...(providerCrmStatus ? { providerCrmStatus } : {}),
        },
      })

      if (this.prisma.upward_notification && (armSyncStatus === 'APPROVED' || armSyncStatus === 'REJECTED')) {
        await this.prisma.upward_notification
          .create({
            data: {
              userId: resolvedUserId,
              title:
                armSyncStatus === 'APPROVED'
                  ? 'Investment Account Approved'
                  : 'Action Needed: Investment KYC Review',
              message:
                armSyncStatus === 'APPROVED'
                  ? 'Your ARM Money Market investor profile has been approved.'
                  : `Your ARM investor KYC verification requires attention${rejectionReason ? `: ${rejectionReason}` : '.'}`,
              type: 'SYSTEM',
              url: '/dashboard/rent-savings',
            },
          })
          .catch(() => {})
      }
    } else {
      this.logger.warn(
        `ARM webhook did not match any user: membershipId=${membershipId || 'n/a'}, email=${rawEmail || 'n/a'}`,
      )
    }

    return {
      status: 'success',
      received: true,
      matched: Boolean(resolvedUserId),
      approvalStatus,
      armSyncStatus: armSyncStatus || null,
      membershipId: membershipId || null,
      crmAccountNumber: crmAccountNumber || null,
      zanibalId: zanibalId || null,
    }
  }
}
