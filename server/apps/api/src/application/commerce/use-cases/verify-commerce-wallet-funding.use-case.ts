import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  COMMERCE_WALLET_REPOSITORY,
  CommerceWalletRepository,
} from '../../../domains/commerce/commerce-wallet.repository'
import {
  IPaymentGateway,
  PAYMENT_GATEWAY,
} from '../../../domains/payments/payment.repository'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { NotificationService } from '../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../shared/infrastructure/email/email.service'
import { VerifyCommerceWalletFundingDto } from '../dto/commerce-wallet.dto'
import { PayCommerceOrderWithWalletUseCase } from './pay-commerce-order-with-wallet.use-case'
import { AwardFirstTopupVoucherPackUseCase } from '../../vouchers/use-cases/award-first-topup-voucher-pack.use-case'

function formatKoboToNgn(kobo: bigint, currency = 'NGN'): string {
  const amount = Number(kobo) / 100
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatEmailDate(date: Date): string {
  try {
    return date.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return date.toISOString()
  }
}

@Injectable()
export class VerifyCommerceWalletFundingUseCase {
  private readonly logger = new Logger(VerifyCommerceWalletFundingUseCase.name)
  private readonly frontendUrl: string

  constructor(
    @Inject(COMMERCE_WALLET_REPOSITORY)
    private readonly walletRepo: CommerceWalletRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
    @Inject(USER_REPOSITORY)
    private readonly userRepo: UserRepository,
    private readonly payOrderWithWalletUseCase: PayCommerceOrderWithWalletUseCase,
    private readonly encryption: EncryptionService,
    private readonly emailService: EmailService,
    private readonly notificationService: NotificationService,
    private readonly configService: ConfigService,
    @Optional()
    private readonly awardVoucherPackUseCase?: AwardFirstTopupVoucherPackUseCase,
  ) {
    this.frontendUrl = (
      this.configService.get<string>('FRONTEND_URL') || 'https://upward.goodtenants.io'
    )
      .split(',')[0]!
      .trim()
  }

  async execute(userIdentifier: number | string, dto: VerifyCommerceWalletFundingDto) {
    const resolvedUserId =
      typeof userIdentifier === 'number'
        ? userIdentifier
        : (await this.userRepo.findByUuid(userIdentifier))?.id

    if (!resolvedUserId) {
      throw new NotFoundException('User not found')
    }

    const verification = await this.paymentGateway.verifyTransaction(dto.reference)
    if (!verification?.status) {
      this.logger.warn(`Paystack wallet funding verification failed for ref=${dto.reference}`)
      throw new BadRequestException(
        'Payment verification failed with Paystack. Please try again or check your reference.',
      )
    }

    const amountKobo = BigInt(Math.round((verification.amount || 0) * 100))
    if (amountKobo <= 0n) {
      throw new BadRequestException('Verified payment amount is invalid')
    }

    const meta = (verification as any)?.metadata || {}
    const targetOrderUuid = dto.orderUuid || meta?.orderUuid || undefined

    // 1. Idempotently credit tenant's Shopping Wallet available balance
    const creditRes = await this.walletRepo.creditWalletFromPaystack({
      userId: resolvedUserId,
      amountKobo,
      reference: dto.reference,
      narration: targetOrderUuid
        ? 'Wallet top-up for order checkout'
        : 'Funded Shopping Wallet via Paystack',
      metadata: {
        gateway: 'paystack',
        orderUuid: targetOrderUuid || null,
      },
    })

    // 2. If this was a shortfall top-up for a specific order, atomically complete the order payment into Escrow
    let orderPaymentResult: Awaited<
      ReturnType<PayCommerceOrderWithWalletUseCase['execute']>
    > | null = null

    if (targetOrderUuid) {
      orderPaymentResult = await this.payOrderWithWalletUseCase.execute({
        userIdentifier: resolvedUserId,
        orderUuid: targetOrderUuid,
      })
    }

    const latestWallet = await this.walletRepo.getOrCreateWallet(resolvedUserId)

    // 2b. Award 3 × ₦5,000 order voucher pack once user reaches ≥ ₦10,000 wallet top-up
    let voucherPackAwarded = false
    if (this.awardVoucherPackUseCase) {
      try {
        const packRes = await this.awardVoucherPackUseCase.execute({
          userId: resolvedUserId,
          triggerSource: 'WALLET_TOPUP',
          reference: dto.reference,
        })
        voucherPackAwarded = packRes.awarded
      } catch (packErr) {
        this.logger.error(
          `Failed to evaluate 3×₦5k voucher pack award for user #${resolvedUserId} (ref=${dto.reference})`,
          packErr,
        )
      }
    }

    // 3. Fire-and-forget Email + Push + In-App notification (idempotent & non-blocking)
    if (!creditRes.alreadyProcessed) {
      void this.dispatchWalletFundedNotifications({
        userId: resolvedUserId,
        amountKobo,
        availableBalanceKobo: latestWallet.availableBalanceKobo,
        escrowBalanceKobo: latestWallet.escrowBalanceKobo,
        reference: dto.reference,
        appliedToOrderUuid: targetOrderUuid,
      }).catch((err) => {
        this.logger.error(
          `Failed to dispatch wallet top-up notifications for user #${resolvedUserId} (ref=${dto.reference})`,
          err,
        )
      })
    }

    return {
      success: true,
      alreadyProcessed: creditRes.alreadyProcessed,
      creditedAmountKobo: amountKobo.toString(),
      availableBalanceKobo: latestWallet.availableBalanceKobo.toString(),
      escrowBalanceKobo: latestWallet.escrowBalanceKobo.toString(),
      orderPayment: orderPaymentResult,
      voucherPackAwarded,
    }
  }

  private async dispatchWalletFundedNotifications(params: {
    userId: number
    amountKobo: bigint
    availableBalanceKobo: bigint
    escrowBalanceKobo: bigint
    reference: string
    appliedToOrderUuid?: string
  }): Promise<void> {
    const formattedAmount = formatKoboToNgn(params.amountKobo)
    const formattedAvailable = formatKoboToNgn(params.availableBalanceKobo)
    const formattedEscrow = formatKoboToNgn(params.escrowBalanceKobo)
    const targetUrl = params.appliedToOrderUuid
      ? `/dashboard/lifestyle/orders?uuid=${encodeURIComponent(params.appliedToOrderUuid)}`
      : '/dashboard/lifestyle'

    const pushMessage = params.appliedToOrderUuid
      ? `Your Shopping Wallet was topped up with ${formattedAmount} and applied to your order.`
      : `Your Shopping Wallet has been credited with ${formattedAmount}. Available balance: ${formattedAvailable}.`

    // 1. In-App + Push Notification (in parallel with user lookup for email)
    const notifyPromise = this.notificationService.notifyUser(params.userId, {
      title: 'Shopping Wallet Funded',
      message: pushMessage,
      type: 'PAYMENT',
      url: targetUrl,
      data: {
        event: 'COMMERCE_WALLET_FUNDED',
        reference: params.reference,
        amountKobo: params.amountKobo.toString(),
      },
    })

    const emailPromise = (async () => {
      const user = await this.userRepo.findById(params.userId)
      if (!user?.email) return

      let tenantEmail: string | null = null
      let tenantName = 'Valued Customer'

      try {
        tenantEmail = this.encryption.decrypt(user.email)
        const first = user.firstName ? this.encryption.decrypt(user.firstName) : ''
        const last = user.lastName ? this.encryption.decrypt(user.lastName) : ''
        const combined = `${first} ${last}`.trim()
        if (combined) tenantName = combined
      } catch (err) {
        this.logger.warn(
          `Could not decrypt email/name for user #${params.userId} during wallet top-up email`,
          err,
        )
        return
      }

      if (!tenantEmail) return

      const safeName = escapeHtml(tenantName)
      const safeRef = escapeHtml(params.reference)
      const ctaUrl = `${this.frontendUrl}${targetUrl}`
      const timestamp = formatEmailDate(new Date())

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
                      <div style="font-size: 9.5px; font-weight: 600; letter-spacing: 1.5px; color: #8A8275; margin-top: 4px; text-transform: uppercase;">Shopping Wallet</div>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display: inline-block; background-color: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; padding: 5px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; letter-spacing: 0.5px;">
                        &#10003; CREDITED
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding: 28px 32px 24px;">
                <h1 style="margin: 0 0 8px; font-size: 22px; font-weight: 800; color: #1E1B18; letter-spacing: -0.3px;">
                  Wallet Top-Up Confirmed
                </h1>
                <p style="margin: 0 0 24px; font-size: 14.5px; line-height: 1.6; color: #5C554B;">
                  Hi <strong>${safeName}</strong>, your Upward Shopping Wallet has been credited${params.appliedToOrderUuid ? ' and applied toward your order checkout' : ' and is ready for instant 1-tap checkout'}.
                </p>

                <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #FAF8F5; border: 1px solid #EAE6DF; border-radius: 12px; margin-bottom: 24px;">
                  <tr>
                    <td style="padding: 20px 24px;">
                      <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #8A8275;">Amount Credited</div>
                      <div style="font-size: 28px; font-weight: 800; color: #B65B37; margin-top: 4px; letter-spacing: -0.5px;">
                        ${formattedAmount}
                      </div>
                      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-top: 16px; border-top: 1px solid #EAE6DF; padding-top: 14px;">
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Available Balance</td>
                          <td align="right" style="font-size: 13px; font-weight: 700; color: #1E1B18; padding: 3px 0;">${formattedAvailable}</td>
                        </tr>
                        ${
                          params.escrowBalanceKobo > 0n
                            ? `<tr>
                                <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Held in Order Escrow</td>
                                <td align="right" style="font-size: 13px; font-weight: 700; color: #065F46; padding: 3px 0;">${formattedEscrow}</td>
                              </tr>`
                            : ''
                        }
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Reference</td>
                          <td align="right" style="font-size: 12.5px; font-weight: 600; color: #1E1B18; padding: 3px 0;">${safeRef}</td>
                        </tr>
                        <tr>
                          <td style="font-size: 12.5px; color: #7A7268; padding: 3px 0;">Date</td>
                          <td align="right" style="font-size: 12.5px; color: #5C554B; padding: 3px 0;">${timestamp}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <div style="text-align: center; margin-top: 8px;">
                  <a href="${ctaUrl}" style="display: inline-block; background-color: #B65B37; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 24px; border-radius: 999px;">
                    ${params.appliedToOrderUuid ? 'View Your Order' : 'Explore Lifestyle'}
                  </a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding: 18px 32px; background-color: #FAF8F5; border-top: 1px solid #F0ECE4; font-size: 12px; color: #8A8275; text-align: center;">
                Upward Commerce &amp; Lifestyle &middot; Funds held for orders are protected in Upward Escrow.
              </td>
            </tr>
          </table>
        </div>
      `

      await this.emailService.sendEmailWithRetry({
        email: tenantEmail,
        subject: `Wallet Top-Up Confirmed: ${formattedAmount} - Upward`,
        html,
        type: 'COMMERCE_WALLET_FUNDED',
      })
    })()

    await Promise.allSettled([notifyPromise, emailPromise])
  }
}
