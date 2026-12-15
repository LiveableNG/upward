import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { PaymentConfigurationService } from '../../../shared/infrastructure/common/payment-config.service'

export interface PaystackTransferApprovalResult {
  status: true
  approved: true
  reference: string
  type: 'SETTLEMENT_BATCH' | 'REFUND'
}

@Injectable()
export class ApprovePaystackTransferUseCase {
  private readonly logger = new Logger(ApprovePaystackTransferUseCase.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly paymentConfig: PaymentConfigurationService,
  ) {}

  async execute(
    payload: any,
    signature?: string,
    rawBody?: Buffer | string,
  ): Promise<PaystackTransferApprovalResult> {
    this.verifySignature(payload, signature, rawBody)

    const transfer = payload?.data && typeof payload.data === 'object' ? payload.data : payload
    const reference = typeof transfer?.reference === 'string' ? transfer.reference.trim() : ''
    const amountKobo = Number(transfer?.amount)

    if (!reference || !Number.isFinite(amountKobo) || amountKobo <= 0) {
      this.logger.warn(
        `Rejected Paystack transfer approval: missing/invalid reference or amount (ref=${reference}, amount=${transfer?.amount})`,
      )
      throw new BadRequestException('Invalid transfer approval payload')
    }

    if (reference.startsWith('BATCH-SETTLE-')) {
      return this.approveSettlementBatch(reference, amountKobo)
    }

    if (reference.startsWith('REFUND-')) {
      return this.approveRefundTransfer(reference, amountKobo)
    }

    this.logger.warn(`Rejected Paystack transfer approval: unrecognized reference ${reference}`)
    throw new BadRequestException('Unrecognized transfer reference')
  }

  private verifySignature(payload: any, signature?: string, rawBody?: Buffer | string): void {
    const secretKey =
      this.configService.get<string>('PAYSTACK_SECRET_KEY') ||
      process.env.PAYSTACK_SECRET_KEY ||
      ''

    if (!secretKey) {
      this.logger.error('PAYSTACK_SECRET_KEY is not configured; rejecting transfer approval')
      throw new BadRequestException('Transfer approval secret is not configured')
    }

    if (!signature || typeof signature !== 'string') {
      this.logger.warn('Transfer approval request received without x-paystack-signature')
      throw new BadRequestException('Missing Paystack signature')
    }

    const signedBuffer =
      rawBody !== undefined
        ? Buffer.isBuffer(rawBody)
          ? rawBody
          : Buffer.from(rawBody, 'utf8')
        : Buffer.from(JSON.stringify(payload ?? {}), 'utf8')

    const expectedHash = createHmac('sha512', secretKey).update(signedBuffer).digest('hex')
    const providedBuf = Buffer.from(signature.trim(), 'utf8')
    const expectedBuf = Buffer.from(expectedHash, 'utf8')

    const isMatch =
      providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)

    if (!isMatch) {
      this.logger.warn(
        `Invalid transfer approval signature. Received: ${signature.slice(0, 8)}..., Expected: ${expectedHash.slice(0, 8)}...`,
      )
      throw new BadRequestException('Invalid Paystack signature')
    }
  }

  private async approveSettlementBatch(
    reference: string,
    amountKobo: number,
  ): Promise<PaystackTransferApprovalResult> {
    const batch = await this.prisma.upward_settlement_batch.findUnique({
      where: { transferReference: reference },
    })

    if (!batch) {
      this.logger.warn(`Rejected transfer approval: batch not found for reference ${reference}`)
      throw new BadRequestException('Settlement batch not found')
    }

    if (batch.status !== 'PENDING') {
      this.logger.warn(
        `Rejected transfer approval: batch ${reference} has non-PENDING status ${batch.status}`,
      )
      throw new BadRequestException(`Settlement batch is not pending (status: ${batch.status})`)
    }

    const expectedAmountKobo = Math.round(Number(batch.totalAmount) * 100)
    if (Math.abs(amountKobo - expectedAmountKobo) > 1) {
      this.logger.warn(
        `Rejected transfer approval: amount mismatch for batch ${reference} (expected=${expectedAmountKobo} kobo, got=${amountKobo} kobo)`,
      )
      throw new BadRequestException('Transfer amount does not match settlement batch')
    }

    this.logger.log(
      `Approved Paystack settlement batch transfer ${reference} (₦${batch.totalAmount})`,
    )

    return {
      status: true,
      approved: true,
      reference,
      type: 'SETTLEMENT_BATCH',
    }
  }

  private async approveRefundTransfer(
    reference: string,
    amountKobo: number,
  ): Promise<PaystackTransferApprovalResult> {
    const originalTxRef = reference.slice('REFUND-'.length)
    if (!originalTxRef) {
      throw new BadRequestException('Invalid refund transfer reference')
    }

    const tx = await this.prisma.upward_transaction.findUnique({
      where: { reference: originalTxRef },
    })

    if (!tx) {
      this.logger.warn(
        `Rejected refund transfer approval: original transaction not found for ${reference}`,
      )
      throw new BadRequestException('Original transaction not found for refund')
    }

    if (
      tx.status !== 'SUCCESS' ||
      !['PROCESSING_REFUND', 'PENDING_REFUND'].includes(tx.settlementStatus)
    ) {
      this.logger.warn(
        `Rejected refund transfer approval: transaction ${originalTxRef} not eligible (status=${tx.status}, settlementStatus=${tx.settlementStatus})`,
      )
      throw new BadRequestException('Transaction is not eligible for refund transfer')
    }

    const expectedRefundNaira = tx.amount - this.paymentConfig.getGatewayFee(tx.amount)
    const expectedAmountKobo = Math.round(expectedRefundNaira * 100)

    if (Math.abs(amountKobo - expectedAmountKobo) > 1) {
      this.logger.warn(
        `Rejected refund transfer approval: amount mismatch for ${reference} (expected=${expectedAmountKobo} kobo, got=${amountKobo} kobo)`,
      )
      throw new BadRequestException('Transfer amount does not match expected refund amount')
    }

    this.logger.log(`Approved Paystack refund transfer ${reference} (₦${expectedRefundNaira})`)

    return {
      status: true,
      approved: true,
      reference,
      type: 'REFUND',
    }
  }
}
