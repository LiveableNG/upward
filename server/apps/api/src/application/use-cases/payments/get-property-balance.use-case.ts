import { Inject, Injectable, Optional } from '@nestjs/common'
import {
  PROPERTY_REPOSITORY,
  PropertyRepository,
} from '../../../domains/companies/property.repository'
import {
  PAYMENT_REQUEST_REPOSITORY,
  IPaymentRequestRepository,
} from '../../../domains/payments/payment.repository'
import { PaymentConfigurationService } from '../../../shared/infrastructure/common/payment-config.service'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'

@Injectable()
export class GetPropertyBalanceUseCase {
  constructor(
    @Inject(PROPERTY_REPOSITORY)
    private readonly propertyRepo: PropertyRepository,
    @Inject(PAYMENT_REQUEST_REPOSITORY)
    private readonly paymentRequestRepo: IPaymentRequestRepository,
    private readonly paymentConfig: PaymentConfigurationService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly encryption?: EncryptionService,
  ) { }

  private safeDecrypt(val?: string | null): string {
    if (!val) return ''
    try {
      return this.encryption ? this.encryption.decrypt(val) : val
    } catch {
      return val
    }
  }

  async execute(propertyUuid: string) {
    const prop = await this.propertyRepo.findByUuid(propertyUuid)
    if (!prop) throw new Error('Property not found')

    const allPending = await this.paymentRequestRepo.findByUserIdAndStatus(prop.userId, 'PENDING')
    const allPartial = await this.paymentRequestRepo.findByUserIdAndStatus(prop.userId, 'PARTIAL')

    const propRequests = [...allPending, ...allPartial].filter((p: any) => p.userPropertyId === prop.id)
    const requestTotal = propRequests.reduce((sum: number, pr: any) => sum + pr.amount, 0)

    const totalOwed = prop.rentAmount || requestTotal || 0
    const amountPaid = prop.amountPaid || 0
    const calculatedRemaining = Math.max(0, totalOwed - amountPaid)
    const remainingBalance = (prop.amountRemaining === 0 || prop.amountRemaining > totalOwed)
      ? calculatedRemaining
      : (prop.amountRemaining ?? calculatedRemaining)

    const sortedRequests = [...propRequests].sort(
      (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    )
    const allowPartial = sortedRequests[0]?.allowPartial ?? false

    const rates = await this.paymentConfig.getDynamicProcessingRates(prop.userId, prop.id)
    const activeBenefitsFee = rates.benefitsPaid ? 0 : rates.benefitsFee
    const processingFee = rates.transactionFee + activeBenefitsFee

    let contributions: Array<{ firstName: string; role: 'MAIN_RESIDENT' | 'CO_RESIDENT'; amountPaid: number }> = []
    if (this.prisma?.upward_transaction?.findMany && prop.id) {
      const txs = await this.prisma.upward_transaction
        .findMany({
          where: {
            status: 'SUCCESS',
            paymentRequest: { userPropertyId: prop.id },
          },
          select: {
            amount: true,
            userId: true,
            user: { select: { firstName: true } },
          },
        })
        .catch(() => [])
      const byUser = new Map<number, { firstName: string; role: 'MAIN_RESIDENT' | 'CO_RESIDENT'; amountPaid: number }>()
      for (const tx of txs) {
        const cur = byUser.get(tx.userId) ?? {
          firstName: this.safeDecrypt(tx.user?.firstName) || 'Resident',
          role: tx.userId === prop.userId ? 'MAIN_RESIDENT' : 'CO_RESIDENT',
          amountPaid: 0,
        }
        cur.amountPaid += Number(tx.amount || 0)
        byUser.set(tx.userId, cur)
      }
      contributions = Array.from(byUser.values())
    }

    return {
      propertyUuid: prop.uuid,
      address: [prop.location?.address, prop.location?.area, prop.location?.state, prop.location?.country].filter(Boolean).join(', '),
      rentAmount: totalOwed,
      totalOwed: totalOwed,
      amountPaid: amountPaid,
      remainingBalance: remainingBalance,
      currency: prop.currency || 'NGN',
      dueDate: prop.rentEndDate,
      hasActiveRequest: propRequests.length > 0,
      allowPartial,
      processingFee,
      contributions,
      processingRates: {
        transactionFee: rates.transactionFee,
        benefitsFee: rates.benefitsFee,
        rentValue: rates.rentValue,
        benefitsPaid: rates.benefitsPaid || false,
        benefitsPaidForRequest: rates.benefitsPaidForRequest || false,
      },
    }
  }
}
