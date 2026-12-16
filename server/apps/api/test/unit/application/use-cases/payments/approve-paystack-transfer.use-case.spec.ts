import { BadRequestException } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import { ApprovePaystackTransferUseCase } from '../../../../../src/application/use-cases/payments/approve-paystack-transfer.use-case'

describe('ApprovePaystackTransferUseCase', () => {
  const SECRET = 'sk_live_test_secret_key'

  let useCase: ApprovePaystackTransferUseCase
  let prismaMock: any
  let configMock: any
  let paymentConfigMock: any

  const sign = (body: string | object) => {
    const raw = typeof body === 'string' ? body : JSON.stringify(body)
    return createHmac('sha512', SECRET).update(raw).digest('hex')
  }

  beforeEach(() => {
    prismaMock = {
      upward_settlement_batch: {
        findUnique: jest.fn(),
      },
      upward_transaction: {
        findUnique: jest.fn(),
      },
    }

    configMock = {
      get: jest.fn((key: string) => (key === 'PAYSTACK_SECRET_KEY' ? SECRET : undefined)),
    }

    paymentConfigMock = {
      getGatewayFee: jest.fn((amount: number) => Math.min(2000, Math.round(amount * 0.015))),
    }

    useCase = new ApprovePaystackTransferUseCase(prismaMock, configMock, paymentConfigMock)
  })

  it('approves a valid PENDING settlement batch transfer', async () => {
    const payload = {
      source: 'balance',
      amount: 15000000, // ₦150,000 in kobo
      recipient: 'RCP_abc123',
      reference: 'BATCH-SETTLE-1234567890abcdef',
      reason: 'Upward Batch Settlement: 1 properties',
      currency: 'NGN',
    }
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8')
    const sig = sign(rawBody.toString('utf8'))

    prismaMock.upward_settlement_batch.findUnique.mockResolvedValue({
      id: 1,
      transferReference: payload.reference,
      totalAmount: 150000,
      status: 'PENDING',
    })

    const result = await useCase.execute(payload, sig, rawBody)

    expect(result).toEqual({
      status: true,
      approved: true,
      reference: payload.reference,
      type: 'SETTLEMENT_BATCH',
    })
    expect(prismaMock.upward_settlement_batch.findUnique).toHaveBeenCalledWith({
      where: { transferReference: payload.reference },
    })
  })

  it('approves a valid refund transfer when transaction is PROCESSING_REFUND', async () => {
    const payload = {
      reference: 'REFUND-PAY-999',
      amount: 9850000, // ₦100,000 - ₦1,500 fee = ₦98,500 in kobo
      recipient: 'RCP_tenant',
    }
    const sig = sign(payload)

    prismaMock.upward_transaction.findUnique.mockResolvedValue({
      id: 42,
      reference: 'PAY-999',
      amount: 100000,
      status: 'SUCCESS',
      settlementStatus: 'PROCESSING_REFUND',
    })

    const result = await useCase.execute(payload, sig)

    expect(result).toEqual({
      status: true,
      approved: true,
      reference: 'REFUND-PAY-999',
      type: 'REFUND',
    })
  })

  it('rejects when x-paystack-signature is missing or invalid', async () => {
    const payload = { reference: 'BATCH-SETTLE-abc', amount: 100000 }

    await expect(useCase.execute(payload, undefined)).rejects.toThrow(BadRequestException)
    await expect(useCase.execute(payload, 'bad_signature')).rejects.toThrow(BadRequestException)
  })

  it('rejects when settlement batch amount does not match', async () => {
    const payload = {
      reference: 'BATCH-SETTLE-mismatch',
      amount: 20000000, // ₦200,000
    }
    const sig = sign(payload)

    prismaMock.upward_settlement_batch.findUnique.mockResolvedValue({
      id: 2,
      transferReference: payload.reference,
      totalAmount: 150000, // ₦150,000
      status: 'PENDING',
    })

    await expect(useCase.execute(payload, sig)).rejects.toThrow(BadRequestException)
  })

  it('rejects when settlement batch is already COMPLETED', async () => {
    const payload = {
      reference: 'BATCH-SETTLE-done',
      amount: 15000000,
    }
    const sig = sign(payload)

    prismaMock.upward_settlement_batch.findUnique.mockResolvedValue({
      id: 3,
      transferReference: payload.reference,
      totalAmount: 150000,
      status: 'COMPLETED',
    })

    await expect(useCase.execute(payload, sig)).rejects.toThrow(BadRequestException)
  })

  it('rejects unrecognized transfer references', async () => {
    const payload = {
      reference: 'UNKNOWN-REF-123',
      amount: 500000,
    }
    const sig = sign(payload)

    await expect(useCase.execute(payload, sig)).rejects.toThrow(BadRequestException)
  })

  it('approves array-wrapped transfers payloads ({ transfers: [...] } and { data: [...] })', async () => {
    const payload = {
      transfers: [
        {
          reference: 'BATCH-SETTLE-array-test',
          amount: 450000000, // ₦4,500,000 in kobo
          recipient: 'RCP_array',
        },
      ],
    }
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8')
    const sig = sign(rawBody.toString('utf8'))

    prismaMock.upward_settlement_batch.findUnique.mockResolvedValue({
      id: 1724,
      transferReference: 'BATCH-SETTLE-array-test',
      totalAmount: 4500000,
      status: 'PENDING',
    })

    const result = await useCase.execute(payload, sig, rawBody)

    expect(result).toEqual({
      status: true,
      approved: true,
      reference: 'BATCH-SETTLE-array-test',
      type: 'SETTLEMENT_BATCH',
    })
  })
})
