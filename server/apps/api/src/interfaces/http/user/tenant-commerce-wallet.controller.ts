import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { GetCommerceWalletUseCase } from '../../../application/commerce/use-cases/get-commerce-wallet.use-case'
import { InitializeCommerceWalletFundingUseCase } from '../../../application/commerce/use-cases/initialize-commerce-wallet-funding.use-case'
import { VerifyCommerceWalletFundingUseCase } from '../../../application/commerce/use-cases/verify-commerce-wallet-funding.use-case'
import { PayCommerceOrderWithWalletUseCase } from '../../../application/commerce/use-cases/pay-commerce-order-with-wallet.use-case'
import {
  FundCommerceWalletDto,
  VerifyCommerceWalletFundingDto,
} from '../../../application/commerce/dto/commerce-wallet.dto'

@Controller('user/commerce')
@UseGuards(JwtAuthGuard)
export class TenantCommerceWalletController {
  constructor(
    private readonly getCommerceWalletUseCase: GetCommerceWalletUseCase,
    private readonly initializeFundingUseCase: InitializeCommerceWalletFundingUseCase,
    private readonly verifyFundingUseCase: VerifyCommerceWalletFundingUseCase,
    private readonly payOrderWithWalletUseCase: PayCommerceOrderWithWalletUseCase,
  ) {}

  private extractUserId(req: any): string | number {
    const userId = req.user?.id || req.user?.sub
    if (!userId) {
      throw new UnauthorizedException('Invalid user session')
    }
    return userId
  }

  @Get('wallet')
  @HttpCode(HttpStatus.OK)
  async getWallet(@Req() req: any) {
    const data = await this.getCommerceWalletUseCase.execute(this.extractUserId(req))
    return { data }
  }

  @Post('wallet/fund/initialize')
  @HttpCode(HttpStatus.OK)
  async initializeFunding(@Req() req: any, @Body() dto: FundCommerceWalletDto) {
    const data = await this.initializeFundingUseCase.execute(this.extractUserId(req), dto)
    return { data }
  }

  @Post('wallet/fund/verify')
  @HttpCode(HttpStatus.OK)
  async verifyFunding(@Req() req: any, @Body() dto: VerifyCommerceWalletFundingDto) {
    const data = await this.verifyFundingUseCase.execute(this.extractUserId(req), dto)
    return { data }
  }

  @Post('orders/:uuid/pay-wallet')
  @HttpCode(HttpStatus.OK)
  async payOrderWithWallet(@Req() req: any, @Param('uuid') orderUuid: string) {
    const data = await this.payOrderWithWalletUseCase.execute({
      userIdentifier: this.extractUserId(req),
      orderUuid,
    })
    return { data }
  }
}
