import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { AuthenticatedRequest } from '../../../application/auth/interfaces/authenticated-request.interface'
import { ValidateCompanyCodeUseCase } from '../../../application/use-cases/company-connection/validate-company-code.use-case'
import { ResolveCompanyLinkUseCase } from '../../../application/use-cases/company-connection/resolve-company-link.use-case'
import { SearchConnectableCompaniesUseCase } from '../../../application/use-cases/company-connection/search-connectable-companies.use-case'
import { CreateCompanyConnectionRequestUseCase } from '../../../application/use-cases/company-connection/create-company-connection-request.use-case'
import { GetCompanyConnectionStatusUseCase } from '../../../application/use-cases/company-connection/get-company-connection-status.use-case'
import { ResetTenantConnectionRequestUseCase } from '../../../application/use-cases/company-connection/reset-tenant-connection-request.use-case'
import {
  CreateCompanyConnectionRequestDto,
  ValidateCompanyCodeDto,
} from '../../../application/use-cases/company-connection/company-connection.dto'

@Controller('user/company-connection')
@UseGuards(JwtAuthGuard)
export class TenantCompanyConnectionController {
  constructor(
    private readonly validateCompanyCodeUseCase: ValidateCompanyCodeUseCase,
    private readonly resolveCompanyLinkUseCase: ResolveCompanyLinkUseCase,
    private readonly searchConnectableCompaniesUseCase: SearchConnectableCompaniesUseCase,
    private readonly createCompanyConnectionRequestUseCase: CreateCompanyConnectionRequestUseCase,
    private readonly getCompanyConnectionStatusUseCase: GetCompanyConnectionStatusUseCase,
    private readonly resetTenantConnectionRequestUseCase: ResetTenantConnectionRequestUseCase,
  ) {}

  @Post('validate-code')
  @HttpCode(HttpStatus.OK)
  async validateCode(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ValidateCompanyCodeDto,
  ) {
    const rateLimitKey = `code:user:${req.user.id}`
    const data = await this.validateCompanyCodeUseCase.execute(
      dto.code,
      rateLimitKey,
    )
    return { success: true, data }
  }

  @Get('resolve-link')
  async resolveLink(
    @Req() req: AuthenticatedRequest,
    @Query('token') token: string,
  ) {
    const rateLimitKey = `link:user:${req.user.id}`
    const data = await this.resolveCompanyLinkUseCase.execute(
      token,
      rateLimitKey,
    )
    return { success: true, data }
  }

  @Get('companies')
  async searchCompanies(@Query('q') query?: string) {
    const data = await this.searchConnectableCompaniesUseCase.execute(query)
    return { success: true, data }
  }

  @Post('requests')
  @HttpCode(HttpStatus.CREATED)
  async createRequest(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateCompanyConnectionRequestDto,
  ) {
    const data = await this.createCompanyConnectionRequestUseCase.execute(
      req.user.id,
      dto,
    )
    return { success: true, data }
  }

  @Get('status')
  async getStatus(@Req() req: AuthenticatedRequest) {
    const data = await this.getCompanyConnectionStatusUseCase.execute(
      req.user.id,
    )
    return { success: true, data }
  }

  @Delete('requests/:propertyUuid')
  @HttpCode(HttpStatus.OK)
  async resetRequest(
    @Req() req: AuthenticatedRequest,
    @Param('propertyUuid') propertyUuid: string,
  ) {
    const data = await this.resetTenantConnectionRequestUseCase.execute(
      req.user.id,
      propertyUuid,
    )
    return { success: true, data }
  }
}
