import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { GetMarketListUseCase } from '../../../application/commerce/use-cases/get-market-list.use-case'
import { AddToMarketListUseCase } from '../../../application/commerce/use-cases/add-to-market-list.use-case'
import { UpdateMarketListItemUseCase } from '../../../application/commerce/use-cases/update-market-list-item.use-case'
import { UpdateMarketListScheduleUseCase } from '../../../application/commerce/use-cases/update-market-list-schedule.use-case'
import { RemoveMarketListItemUseCase } from '../../../application/commerce/use-cases/remove-market-list-item.use-case'
import { ClearMarketListUseCase } from '../../../application/commerce/use-cases/clear-market-list.use-case'
import { CheckoutMarketListUseCase } from '../../../application/commerce/use-cases/checkout-market-list.use-case'
import {
  AddMarketListItemDto,
  CheckoutMarketListDto,
  UpdateMarketListItemDto,
  UpdateMarketListScheduleDto,
} from '../../../application/commerce/dto/market-list.dto'

@Controller('user/market-list')
@UseGuards(JwtAuthGuard)
export class TenantMarketListController {
  constructor(
    private readonly getMarketListUseCase: GetMarketListUseCase,
    private readonly addToMarketListUseCase: AddToMarketListUseCase,
    private readonly updateMarketListItemUseCase: UpdateMarketListItemUseCase,
    private readonly updateMarketListScheduleUseCase: UpdateMarketListScheduleUseCase,
    private readonly removeMarketListItemUseCase: RemoveMarketListItemUseCase,
    private readonly clearMarketListUseCase: ClearMarketListUseCase,
    private readonly checkoutMarketListUseCase: CheckoutMarketListUseCase,
  ) {}

  private extractUserId(req: any): string | number {
    const userId = req.user?.id || req.user?.sub
    if (!userId) {
      throw new UnauthorizedException('Invalid user session')
    }
    return userId
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async getMarketList(@Req() req: any) {
    const data = await this.getMarketListUseCase.execute(this.extractUserId(req))
    return { data }
  }

  @Post('items')
  @HttpCode(HttpStatus.OK)
  async addItem(@Req() req: any, @Body() dto: AddMarketListItemDto) {
    const data = await this.addToMarketListUseCase.execute(this.extractUserId(req), dto)
    return { data }
  }

  @Patch('items/:offeringId')
  @HttpCode(HttpStatus.OK)
  async updateItem(
    @Req() req: any,
    @Param('offeringId', ParseIntPipe) offeringId: number,
    @Body() dto: UpdateMarketListItemDto,
  ) {
    const data = await this.updateMarketListItemUseCase.execute(
      this.extractUserId(req),
      offeringId,
      dto.quantity,
    )
    return { data }
  }

  @Delete('items/:offeringId')
  @HttpCode(HttpStatus.OK)
  async removeItem(
    @Req() req: any,
    @Param('offeringId', ParseIntPipe) offeringId: number,
  ) {
    const data = await this.removeMarketListItemUseCase.execute(
      this.extractUserId(req),
      offeringId,
    )
    return { data }
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  async clear(@Req() req: any) {
    const data = await this.clearMarketListUseCase.execute(this.extractUserId(req))
    return { data }
  }

  @Patch('schedule')
  @HttpCode(HttpStatus.OK)
  async updateSchedule(@Req() req: any, @Body() dto: UpdateMarketListScheduleDto) {
    const data = await this.updateMarketListScheduleUseCase.execute(this.extractUserId(req), dto)
    return { data }
  }

  @Post('checkout')
  @HttpCode(HttpStatus.CREATED)
  async checkout(@Req() req: any, @Body() dto: CheckoutMarketListDto) {
    const data = await this.checkoutMarketListUseCase.execute(this.extractUserId(req), dto)
    return { data }
  }
}
