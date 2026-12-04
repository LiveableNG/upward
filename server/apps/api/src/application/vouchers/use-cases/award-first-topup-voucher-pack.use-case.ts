import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  VOUCHER_REPOSITORY,
  VoucherRepository,
} from '../../../domains/vouchers/voucher.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { NotificationService } from '../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../shared/infrastructure/email/email.service'

export const FIRST_TOPUP_PACK_CODE = 'FIRST_TOPUP_3X5K'
export const FIRST_TOPUP_THRESHOLD_KOBO = 1_000_000n // ₦10,000
export const ORDER_VOUCHER_COUNT = 3
export const ORDER_VOUCHER_AMOUNT_KOBO = 500_000n // ₦5,000
export const ORDER_VOUCHER_MIN_ORDER_KOBO = 1_000_000n // ₦10,000

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

@Injectable()
export class AwardFirstTopupVoucherPackUseCase {
  private readonly logger = new Logger(AwardFirstTopupVoucherPackUseCase.name)
  private readonly frontendUrl: string

  constructor(
    @Inject(VOUCHER_REPOSITORY)
    private readonly voucherRepo: VoucherRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly emailService: EmailService,
    @Optional()
    private readonly encryption?: EncryptionService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {
    this.frontendUrl = (
      this.configService?.get<string>('FRONTEND_URL') || 'https://upward.goodtenants.io'
    )
      .split(',')[0]!
      .trim()
  }

  /**
   * Awards the 3 × ₦5,000 order voucher pack once per user when they qualify via:
   * - Wallet top-up reaching ≥ ₦10,000 (first top-up or cumulative deposits), OR
   * - Direct checkout / quote / market-list paid orders reaching ≥ ₦10,000 cumulatively.
   */
  async execute(params: {
    userId: number
    triggerSource: 'WALLET_TOPUP' | 'DIRECT_CHECKOUT'
    reference?: string
  }): Promise<{ awarded: boolean; count: number }> {
    const { userId, triggerSource, reference } = params

    // Quick check: already awarded?
    const existing = await this.prisma.upward_user_voucher.count({
      where: { userId, packCode: FIRST_TOPUP_PACK_CODE },
    })
    if (existing >= ORDER_VOUCHER_COUNT) {
      return { awarded: false, count: 0 }
    }

    // Verify threshold (≥ ₦10,000 via wallet deposits OR cumulative paid commerce orders)
    const [wallet, paidOrderAgg] = await Promise.all([
      this.prisma.upward_commerce_wallet.findUnique({
        where: { userId },
        select: { lifetimeFundedKobo: true },
      }),
      this.prisma.upward_commerce_order.aggregate({
        where: { userId, paymentStatus: 'PAID' },
        _sum: { totalAmountKobo: true },
      }),
    ])

    const totalDepositedKobo = wallet?.lifetimeFundedKobo ?? 0n
    const totalPaidOrdersKobo = paidOrderAgg._sum.totalAmountKobo ?? 0n

    if (
      totalDepositedKobo < FIRST_TOPUP_THRESHOLD_KOBO &&
      totalPaidOrdersKobo < FIRST_TOPUP_THRESHOLD_KOBO
    ) {
      return { awarded: false, count: 0 }
    }

    const result = await this.voucherRepo.issueOrderVoucherPack({
      userId,
      packCode: FIRST_TOPUP_PACK_CODE,
      count: ORDER_VOUCHER_COUNT,
      amountKobo: ORDER_VOUCHER_AMOUNT_KOBO,
      minOrderKobo: ORDER_VOUCHER_MIN_ORDER_KOBO,
      metadata: {
        triggerSource,
        reference: reference || null,
        awardedAt: new Date().toISOString(),
      },
    })

    if (result.alreadyIssued) {
      return { awarded: false, count: 0 }
    }

    this.logger.log(
      `Awarded 3 × ₦5,000 order voucher pack to user #${userId} via ${triggerSource} (ref=${reference || 'n/a'})`,
    )

    void this.dispatchRewardNotifications(userId, triggerSource).catch((err) => {
      this.logger.error(
        `Failed to dispatch 3×₦5k voucher notifications for user #${userId}`,
        err,
      )
    })

    return { awarded: true, count: result.issued.length }
  }

  private async dispatchRewardNotifications(
    userId: number,
    triggerSource: 'WALLET_TOPUP' | 'DIRECT_CHECKOUT',
  ): Promise<void> {
    const title = 'You Unlocked 3 × ₦5,000 Vouchers!'
    const message =
      'Enjoy ₦5,000 off across your next 3 eligible Lifestyle orders of ₦10,000 or more. Apply at checkout anytime.'

    const notifyPromise = this.notificationService.notifyUser(userId, {
      title,
      message,
      type: 'VOUCHER',
      url: '/dashboard/lifestyle',
      data: {
        event: 'ORDER_VOUCHER_PACK_UNLOCKED',
        packCode: FIRST_TOPUP_PACK_CODE,
        count: String(ORDER_VOUCHER_COUNT),
        amountNaira: '5000',
        minOrderNaira: '10000',
        triggerSource,
      },
    })

    const emailPromise = (async () => {
      const user = await this.userRepo.findById(userId)
      if (!user?.email) return

      let tenantEmail: string | null = user.email
      let tenantName = 'Valued Customer'

      try {
        if (this.encryption && !tenantEmail.includes('@')) {
          tenantEmail = this.encryption.decrypt(tenantEmail)
        }
        const first = user.firstName
          ? this.encryption
            ? this.encryption.decrypt(user.firstName)
            : user.firstName
          : ''
        const last = user.lastName
          ? this.encryption
            ? this.encryption.decrypt(user.lastName)
            : user.lastName
          : ''
        const combined = `${first} ${last}`.trim()
        if (combined) tenantName = combined
      } catch {
        // Use plaintext fallback if already unencrypted
      }

      if (!tenantEmail || !tenantEmail.includes('@')) return

      const safeName = escapeHtml(tenantName)
      const ctaUrl = `${this.frontendUrl}/dashboard/lifestyle`
      const triggerCopy =
        triggerSource === 'WALLET_TOPUP'
          ? 'Thanks for topping up your Upward Shopping Wallet!'
          : 'Thanks for shopping on Upward Lifestyle!'

      const html = `
        <div style="background-color: #F6F4EE; padding: 40px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.5; color: #1E1B18;">
          <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #EAE6DF; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);">
            <tr>
              <td style="background: linear-gradient(90deg, #B65B37 0%, #8C4327 100%); height: 6px; font-size: 0; line-height: 0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding: 32px 32px 20px; border-bottom: 1px solid #F0ECE4;">
                <table width="100%" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td valign="middle">
                      <div style="font-size: 18px; font-weight: 800; letter-spacing: 1px; color: #1E1B18; line-height: 1;">UPWARD</div>
                      <div style="font-size: 9.5px; font-weight: 600; letter-spacing: 1.5px; color: #8A8275; margin-top: 4px; text-transform: uppercase;">Lifestyle Vouchers</div>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display: inline-block; background-color: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; padding: 5px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; letter-spacing: 0.5px;">
                        3 VOUCHERS UNLOCKED
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding: 28px 32px 24px;">
                <h1 style="margin: 0 0 8px; font-size: 22px; font-weight: 800; color: #1E1B18; letter-spacing: -0.3px;">
                  You've Unlocked 3 &times; ₦5,000 Vouchers
                </h1>
                <p style="margin: 0 0 22px; font-size: 14.5px; line-height: 1.6; color: #5C554B;">
                  Hi <strong>${safeName}</strong>, ${triggerCopy} We've added <strong>three ₦5,000 vouchers</strong> to your account—ready to use on 3 separate eligible orders.
                </p>

                <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #FAF8F5; border: 1px solid #EAE6DF; border-radius: 12px; margin-bottom: 24px;">
                  <tr>
                    <td style="padding: 20px 24px;">
                      <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #8A8275;">Your Reward Pack</div>
                      <div style="font-size: 28px; font-weight: 800; color: #B65B37; margin-top: 4px; letter-spacing: -0.5px;">
                        3 &times; ₦5,000 <span style="font-size: 14px; font-weight: 600; color: #5C554B;">(₦15,000 total)</span>
                      </div>
                      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-top: 16px; border-top: 1px solid #EAE6DF; padding-top: 14px;">
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Usage</td>
                          <td align="right" style="font-size: 13px; font-weight: 700; color: #1E1B18; padding: 3px 0;">1 voucher per order (3 orders)</td>
                        </tr>
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Minimum Eligible Order</td>
                          <td align="right" style="font-size: 13px; font-weight: 700; color: #1E1B18; padding: 3px 0;">₦10,000</td>
                        </tr>
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Stackable</td>
                          <td align="right" style="font-size: 13px; font-weight: 700; color: #065F46; padding: 3px 0;">Works with Voucher Wallet</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <div style="text-align: center; margin-top: 8px;">
                  <a href="${ctaUrl}" style="display: inline-block; background-color: #B65B37; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 24px; border-radius: 999px;">
                    Shop Eligible Packages
                  </a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding: 18px 32px; background-color: #FAF8F5; border-top: 1px solid #F0ECE4; font-size: 12px; color: #8A8275; text-align: center;">
                Toggle your ₦5,000 voucher on any voucher-eligible checkout in Upward Lifestyle.
              </td>
            </tr>
          </table>
        </div>
      `

      await this.emailService.sendEmailWithRetry({
        email: tenantEmail,
        subject: 'You Unlocked 3 × ₦5,000 Upward Vouchers!',
        html,
        type: 'ORDER_VOUCHER_PACK_UNLOCKED',
      })
    })()

    await Promise.allSettled([notifyPromise, emailPromise])
  }
}
