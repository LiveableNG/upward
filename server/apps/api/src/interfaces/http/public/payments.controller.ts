/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto'
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  Req,
  HttpException,
  HttpStatus,
  HttpCode,
  BadRequestException,
  Inject,
  Sse,
  MessageEvent,
} from '@nestjs/common'
import { Observable, merge, interval } from 'rxjs'
import { map } from 'rxjs/operators'
import { EVENT_BUS, EventBus } from '../../../application/events/domain-event'
import { USER_REPOSITORY, UserRepository } from '../../../domains/users/user.repository'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { OptionalJwtAuthGuard } from '../../../application/auth/guards/optional-jwt-auth.guard'
import {
  SaveLandlordUseCase,
  GetSavedLandlordsUseCase,
  RecordTransactionUseCase,
  GetBanksUseCase,
  VerifyAccountUseCase,
  GetTransactionUseCase,
  GetUserTransactionsUseCase,
  GenerateReceiptPdfUseCase,
  GetPendingPaymentsUseCase,
  ResolveSubaccountUseCase,
  GetPropertyBalanceUseCase,
  CreateManualPaymentRequestUseCase,
  CancelManualPaymentRequestUseCase,
  InitializePaymentUseCase,
  SwitchDedicatedAccountUseCase,
  ProcessPaymentWebhookUseCase,
  GetBankDetailsUseCase,
  SaveBankDetailsUseCase,
  SimulateTransferUseCase,
} from '../../../application/use-cases/payments/payment.use-cases'
import {
  GetBenefitsStatusUseCase,
  InitializeBenefitsPaymentUseCase,
  ConfirmBenefitsPaymentUseCase,
} from '../../../application/use-cases/payments/benefits-subscription.use-cases'
import {
  GetUserInsuranceEnrolmentsUseCase,
  InitializeInsuranceEnrolmentUseCase,
  ConfirmInsuranceEnrolmentUseCase,
} from '../../../application/use-cases/payments/insurance-enrolment.use-cases'
import { PlatformRatesService } from '../../../shared/infrastructure/common/platform-rates.service'
import { VerifyGatewayTransactionUseCase } from '../../../application/use-cases/payments/verify-transaction.use-case'
import { GetRentDepositSummaryUseCase } from '../../../application/use-cases/payments/get-rent-deposit-summary.use-case'
import { ApplyRentDepositToPaymentRequestUseCase } from '../../../application/use-cases/payments/apply-rent-deposit-to-payment-request.use-case'
import { GenerateRentDepositReceiptPdfUseCase } from '../../../application/use-cases/payments/generate-rent-deposit-receipt-pdf.use-case'
import { ApprovePaystackTransferUseCase } from '../../../application/use-cases/payments/approve-paystack-transfer.use-case'

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly saveLandlordUc: SaveLandlordUseCase,
    private readonly getSavedLandlordsUc: GetSavedLandlordsUseCase,
    private readonly recordTransactionUc: RecordTransactionUseCase,
    private readonly getBanksUc: GetBanksUseCase,
    private readonly verifyAccountUc: VerifyAccountUseCase,
    private readonly getTxUc: GetTransactionUseCase,
    private readonly getUserTxsUc: GetUserTransactionsUseCase,
    private readonly generateReceiptPdfUc: GenerateReceiptPdfUseCase,
    private readonly getPendingPaymentsUc: GetPendingPaymentsUseCase,
    private readonly resolveSubaccountUc: ResolveSubaccountUseCase,
    private readonly getPropertyBalanceUc: GetPropertyBalanceUseCase,
    private readonly createManualRequestUc: CreateManualPaymentRequestUseCase,
    private readonly cancelManualRequestUc: CancelManualPaymentRequestUseCase,
    private readonly initializePaymentUc: InitializePaymentUseCase,
    private readonly switchDedicatedAccountUc: SwitchDedicatedAccountUseCase,
    private readonly processWebhookUc: ProcessPaymentWebhookUseCase,
    private readonly verifyGatewayTransactionUc: VerifyGatewayTransactionUseCase,
    private readonly getBankDetailsUc: GetBankDetailsUseCase,
    private readonly saveBankDetailsUc: SaveBankDetailsUseCase,
    private readonly simulateTransferUc: SimulateTransferUseCase,
    private readonly getBenefitsStatusUc: GetBenefitsStatusUseCase,
    private readonly initializeBenefitsPaymentUc: InitializeBenefitsPaymentUseCase,
    private readonly confirmBenefitsPaymentUc: ConfirmBenefitsPaymentUseCase,
    private readonly getUserInsuranceEnrolmentsUc: GetUserInsuranceEnrolmentsUseCase,
    private readonly initializeInsuranceEnrolmentUc: InitializeInsuranceEnrolmentUseCase,
    private readonly confirmInsuranceEnrolmentUc: ConfirmInsuranceEnrolmentUseCase,
    private readonly platformRatesService: PlatformRatesService,
    private readonly getRentDepositSummaryUc: GetRentDepositSummaryUseCase,
    private readonly applyRentDepositUc: ApplyRentDepositToPaymentRequestUseCase,
    private readonly generateRentDepositReceiptPdfUc: GenerateRentDepositReceiptPdfUseCase,
    private readonly approvePaystackTransferUc: ApprovePaystackTransferUseCase,
    @Inject(USER_REPOSITORY) private readonly userRepo: UserRepository,
    @Inject(EVENT_BUS) private readonly eventBus: EventBus,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('rent-deposit')
  async getRentDepositSummary(
    @Req() req: any,
    @Query('propertyUuid') propertyUuid?: string,
  ) {
    const data = await this.getRentDepositSummaryUc.execute(req.user.id, propertyUuid)
    return {
      data,
      message: 'Rent deposit summary retrieved',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('rent-deposit/apply')
  async applyRentDeposit(@Req() req: any, @Body() body: any) {
    if (!body?.paymentRequestUuid) {
      throw new BadRequestException('Payment request UUID is required')
    }
    const amount = Number(body.amountToApply)
    if (isNaN(amount) || amount <= 0) {
      throw new BadRequestException('Amount to apply must be greater than zero')
    }

    const data = await this.applyRentDepositUc.execute({
      userUuid: req.user.id,
      paymentRequestUuid: body.paymentRequestUuid,
      amountToApply: amount,
      lineItemAllocations: body.lineItemAllocations,
      narration: body.narration,
    })

    return {
      data,
      message: 'Rent deposit balance applied successfully',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('rent-deposit/receipt/:uuid')
  async getRentDepositReceipt(
    @Param('uuid') uuid: string,
    @Req() req: any,
    @Res({ passthrough: false }) res: any,
  ) {
    const result = await this.generateRentDepositReceiptPdfUc.execute({
      transactionUuid: uuid,
      userUuid: req.user.id,
    })

    const acceptHeader = String(req.headers?.accept || '')
    const isBrowserNavigation =
      req.query?.format === 'pdf' ||
      acceptHeader.includes('application/pdf') ||
      (acceptHeader.includes('text/html') && !acceptHeader.includes('application/json'))

    if (isBrowserNavigation) {
      res.header('Content-Type', 'application/pdf')
      res.header('Content-Disposition', `inline; filename="${result.fileName}"`)
      return res.send(result.buffer)
    }

    return res.send({
      data: {
        url: result.url,
        fileName: result.fileName,
      },
      message: 'Rent deposit receipt generated',
      meta: {},
    })
  }

  @UseGuards(JwtAuthGuard)
  @Get('benefits/status')
  async getBenefitsStatus(@Req() req: any) {
    const data = await this.getBenefitsStatusUc.execute(req.user.id)
    return {
      data,
      message: 'Benefits status retrieved',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('benefits/initialize')
  async initializeBenefitsPayment(@Req() req: any) {
    const data = await this.initializeBenefitsPaymentUc.execute({
      userUuid: req.user.id,
    })
    return {
      data,
      message: 'Benefits payment initialized',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('benefits/confirm')
  async confirmBenefitsPayment(@Req() req: any, @Body() body: any) {
    if (!body?.reference) {
      throw new BadRequestException('Payment reference is required')
    }
    const data = await this.confirmBenefitsPaymentUc.execute({
      userUuid: req.user.id,
      reference: body.reference,
    })
    return {
      data,
      message: 'Benefits payment confirmed',
      meta: {},
    }
  }

  @Get('platform-rates')
  async getPlatformRates() {
    const data = await this.platformRatesService.getRates()
    return {
      data,
      message: 'Platform rates retrieved',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('insurance/enrolments')
  async getUserInsuranceEnrolments(@Req() req: any) {
    const data = await this.getUserInsuranceEnrolmentsUc.execute(req.user.id)
    return {
      data,
      message: 'Insurance enrolments retrieved',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('insurance/enrolments/initialize')
  async initializeInsuranceEnrolment(@Req() req: any, @Body() body: any) {
    const data = await this.initializeInsuranceEnrolmentUc.execute(req.user.id, body)
    return {
      data,
      message: 'Insurance payment initialized',
      meta: {},
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('insurance/enrolments/:uuid/confirm')
  async confirmInsuranceEnrolment(
    @Req() req: any,
    @Param('uuid') uuid: string,
    @Body() body?: { reference?: string },
  ) {
    const data = await this.confirmInsuranceEnrolmentUc.execute(
      req.user.id,
      uuid,
      body?.reference,
    )
    return {
      data,
      message: 'Insurance enrolment confirmed',
      meta: {},
    }
  }

  @Get('verify/:reference')
  async verifyPayment(@Param('reference') reference: string, @Req() req: any) {
    const userId = req.user?.uuid || 'GUEST'
    const result = await this.verifyGatewayTransactionUc.execute({
      userId,
      reference,
    })

    return {
      status: true,
      message: 'Verification complete',
      data: {
        isVerified: result.isVerified,
        status: result.isVerified ? 'SUCCESS' : 'PENDING',
        settlementStatus: (result as any).existing?.settlementStatus,
        amount: result.verifiedAmount,
        reference,
      },
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('transactions/pending')
  async getPendingPayments(@Req() req: any) {
    const userId = req.user.id
    return this.getPendingPaymentsUc.execute(userId)
  }

  @UseGuards(JwtAuthGuard)
  @Get('transactions')
  async getUserTransactions(@Req() req: any) {
    const userId = req.user.id
    return this.getUserTxsUc.execute(userId)
  }

  @UseGuards(JwtAuthGuard)
  @Get('property-balance/:propertyUuid')
  async getPropertyBalance(@Param('propertyUuid') propertyUuid: string) {
    return this.getPropertyBalanceUc.execute(propertyUuid)
  }


  @UseGuards(JwtAuthGuard)
  @Get('landlords')
  async getSavedLandlords(@Req() req: any) {
    const userId = req.user.id
    return this.getSavedLandlordsUc.execute(userId)
  }

  @UseGuards(JwtAuthGuard)
  @Post('landlords')
  async saveLandlord(@Req() req: any, @Body() body: any) {
    const userId = req.user.id
    return this.saveLandlordUc.execute({
      userId,
      name: body.name,
      accountName: body.accountName,
      accountNumber: body.accountNumber,
      bankName: body.bankName,
      bankCode: body.bankCode,
      lastAmount: body.lastAmount,
      lastPaid: body.lastPaid ? new Date(body.lastPaid) : undefined,
    })
  }

  @UseGuards(JwtAuthGuard)
  @Post('transactions')
  async recordTransaction(@Req() req: any, @Body() body: any) {
    const userId = req.user.id
    const result = await this.recordTransactionUc.execute({
      userId,
      type: body.type || 'RENT',
      status: body.status || 'SUCCESS',
      amount: body.amount,
      reference: body.reference,
      narration: body.narration,
      landlordId: body.landlordId,
      lineItems: body.lineItems,
      paymentType: body.paymentType,
      propertyAddress: body.propertyAddress,
      userPropertyUuid: body.userPropertyUuid,
      currency: body.currency || 'NGN',
    })

    return {
      status: true,
      data: result,
    }
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('initialize')
  async initializePayment(@Req() req: any, @Body() body: any) {
    const userId = req.user?.id
    const result = await this.initializePaymentUc.execute({
      userId,
      amount: body.amount,
      paymentRequestUuid: body.paymentRequestUuid,
      metadata: body.metadata,
    })

    return {
      status: true,
      data: result,
    }
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('switch-dva')
  async switchDedicatedAccount(@Req() req: any, @Body() body: any) {
    const userId = req.user?.id
    const result = await this.switchDedicatedAccountUc.execute({
      userId,
      userPropertyId: body.userPropertyId ? Number(body.userPropertyId) : undefined,
      paymentRequestUuid: body.paymentRequestUuid,
      preferredBank: body.preferredBank,
    })

    return {
      status: true,
      data: result,
    }
  }

  @Post('webhook')
  async handleWebhook(@Body() payload: any, @Req() req: any) {
    const signature = req.headers['x-paystack-signature']
    return this.processWebhookUc.execute(payload, signature, req.url)
  }

  @Post('paystack/transfer-approval')
  @HttpCode(HttpStatus.OK)
  async handlePaystackTransferApproval(@Body() payload: any, @Req() req: any) {
    const signature = req.headers['x-paystack-signature']
    return this.approvePaystackTransferUc.execute(payload, signature, req.rawBody)
  }

  @UseGuards(JwtAuthGuard)
  @Get('bank-details')
  async getBankDetails(@Req() req: any) {
    return this.getBankDetailsUc.execute(req.user.id)
  }

  @UseGuards(JwtAuthGuard)
  @Post('bank-details')
  async saveBankDetails(@Req() req: any, @Body() body: any) {
    return this.saveBankDetailsUc.execute(req.user.id, body)
  }

  @UseGuards(JwtAuthGuard)
  @Post('manual-request')
  async createManualRequest(@Req() req: any, @Body() body: any) {
    const userId = req.user.id
    return this.createManualRequestUc.execute({
      userId,
      amount: body.amount,
      landlordUuid: body.landlordUuid,
      landlordDetails: body.landlordDetails,
      propertyUuid: body.propertyUuid,
      metadata: body.metadata,
    })
  }

  @UseGuards(JwtAuthGuard)
  @Post('manual-request/:uuid/cancel')
  async cancelManualRequest(@Req() req: any, @Param('uuid') uuid: string) {
    const userId = req.user.id
    return this.cancelManualRequestUc.execute(userId, uuid)
  }

  @UseGuards(JwtAuthGuard)
  @Post('transactions/receipt')
  async getReceiptPdf(@Body() body: any) {
    const url = await this.generateReceiptPdfUc.execute(body)
    return { url }
  }

  @UseGuards(JwtAuthGuard)
  @Get('transactions/:id')
  async getTransaction(@Param('id') id: string) {
    return this.getTxUc.execute(id)
  }

  @Get('banks')
  async getBanks() {
    return this.getBanksUc.execute()
  }

  @Get('verify-account')
  async verifyAccount(@Req() req: any) {
    const { accountNumber, bankCode } = req.query
    if (!accountNumber || !bankCode) {
      throw new BadRequestException('Account number and bank code are required')
    }

    try {
      return await this.verifyAccountUc.execute(accountNumber, bankCode)
    } catch (e: any) {
      const msg = e.message || ''
      if (msg.includes('rate limit')) {
        throw new HttpException(msg, HttpStatus.TOO_MANY_REQUESTS)
      }
      if (msg.includes('not be resolved')) {
        throw new BadRequestException(msg)
      }
      throw new HttpException(msg || 'Failed to verify account', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('resolve-subaccount')
  async resolveSubaccount(@Req() req: any) {
    const { accountNumber, bankCode, businessName } = req.query
    if (!accountNumber || !bankCode) {
      throw new BadRequestException('Account number and bank code are required')
    }
    return this.resolveSubaccountUc.execute(accountNumber, bankCode, businessName)
  }

  @UseGuards(JwtAuthGuard)
  @Post('simulate-transfer')
  async simulateTransfer(@Body() body: any) {
    if (!body.beneficiaryBank || !body.beneficiaryAccount || !body.amount) {
      throw new BadRequestException('beneficiaryBank, beneficiaryAccount and amount are required')
    }
    return this.simulateTransferUc.execute({
      beneficiaryBank: body.beneficiaryBank,
      beneficiaryAccount: body.beneficiaryAccount,
      amount: Number(body.amount),
      narration: typeof body.narration === 'string' ? body.narration : undefined,
    })
  }

  @Sse('sse/:userUuid')
  sse(@Param('userUuid') userUuid: string): Observable<MessageEvent> {
    const sseObservable = new Observable<MessageEvent>((subscriber) => {
      let userId: number | null = null;
      this.userRepo.findByUuid(userUuid).then(user => {
        if (user?.id != null) {
          userId = user.id;
        }
      }).catch(err => {
        console.error('[SSE] Error fetching user ID:', err);
      });

      const subSucceeded = this.eventBus.subscribe('payment.succeeded', (event: any) => {
        const belongsToUser = event.data?.userId === userId || 
                              event.data?.userUuid === userUuid || 
                              String(event.data?.userId) === userUuid;
        if (belongsToUser) {
          subscriber.next({
            data: {
              type: 'payment.succeeded',
              paymentRequestId: event.data.paymentRequestId,
              paymentRequestUuid: event.data.paymentRequestUuid,
              amount: event.data.amount,
              reference: event.data.reference,
            }
          } as MessageEvent);
        }
      });

      const subRequestCreated = this.eventBus.subscribe('payment.request.created', (event: any) => {
        const belongsToUser = event.userId === userId || String(event.userId) === userUuid;
        if (belongsToUser) {
          subscriber.next({
            data: {
              type: 'payment.request.created',
              paymentRequestId: event.id,
              paymentRequestUuid: event.uuid,
              amount: event.amount,
            }
          } as MessageEvent);
        }
      });

      const subRequestUpdated = this.eventBus.subscribe('payment.request.updated', (event: any) => {
        const belongsToUser = event.userId === userId || String(event.userId) === userUuid;
        if (belongsToUser) {
          subscriber.next({
            data: {
              type: 'payment.request.updated',
              paymentRequestId: event.id,
              paymentRequestUuid: event.uuid,
              amount: event.amount,
            }
          } as MessageEvent);
        }
      });

      const subGoalsUpdated = this.eventBus.subscribe('user.goals.updated', (event: any) => {
        const belongsToUser =
          event?.userId === userId ||
          event?.userUuid === userUuid ||
          String(event?.userId) === userUuid;
        if (belongsToUser) {
          subscriber.next({
            data: {
              type: 'user.goals.updated',
              userId: event?.userId,
              timestamp: Date.now(),
            },
          } as MessageEvent);
        }
      });

      const subCatalogUpdated = this.eventBus.subscribe('goals.catalog.updated', (event: any) => {
        subscriber.next({
          data: {
            type: 'goals.catalog.updated',
            timestamp: Date.now(),
          },
        } as MessageEvent);
      });

      const subRentVaultUpdated = this.eventBus.subscribe('rent-vault.updated', (event: any) => {
        const belongsToUser =
          event?.userId === userId ||
          event?.userUuid === userUuid ||
          String(event?.userId) === userUuid;
        if (belongsToUser) {
          subscriber.next({
            data: {
              type: 'rent-vault.updated',
              vaultUuid: event?.vaultUuid,
              amountKobo: event?.amountKobo,
              reference: event?.reference,
              timestamp: Date.now(),
            },
          } as MessageEvent);
        }
      });

      return () => {
        subSucceeded.unsubscribe();
        subRequestCreated.unsubscribe();
        subRequestUpdated.unsubscribe();
        subGoalsUpdated.unsubscribe();
        subCatalogUpdated.unsubscribe();
        subRentVaultUpdated.unsubscribe();
      };
    });

    const heartbeat = interval(15000).pipe(
      map(() => ({ data: { type: 'heartbeat' } } as MessageEvent))
    );

    return merge(sseObservable, heartbeat);
  }

  @Sse('sse/request/:requestUuid')
  sseRequest(@Param('requestUuid') requestUuid: string): Observable<MessageEvent> {
    const sseObservable = new Observable<MessageEvent>((subscriber) => {
      const subSucceeded = this.eventBus.subscribe('payment.succeeded', (event: any) => {
        if (event.data?.paymentRequestUuid === requestUuid) {
          subscriber.next({
            data: {
              type: 'payment.succeeded',
              paymentRequestId: event.data.paymentRequestId,
              paymentRequestUuid: event.data.paymentRequestUuid,
              amount: event.data.amount,
              reference: event.data.reference,
            }
          } as MessageEvent);
        }
      });

      const subRequestUpdated = this.eventBus.subscribe('payment.request.updated', (event: any) => {
        if (event.uuid === requestUuid) {
          subscriber.next({
            data: {
              type: 'payment.request.updated',
              paymentRequestId: event.id,
              paymentRequestUuid: event.uuid,
              amount: event.amount,
            }
          } as MessageEvent);
        }
      });

      return () => {
        subSucceeded.unsubscribe();
        subRequestUpdated.unsubscribe();
      };
    });

    const heartbeat = interval(15000).pipe(
      map(() => ({ data: { type: 'heartbeat' } } as MessageEvent))
    );

    return merge(sseObservable, heartbeat);
  }
}
