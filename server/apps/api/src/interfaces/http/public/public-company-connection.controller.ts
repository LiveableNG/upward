import { Controller, Get, Query, Req } from '@nestjs/common'
import { ResolveCompanyLinkUseCase } from '../../../application/use-cases/company-connection/resolve-company-link.use-case'

@Controller('public/company-connection')
export class PublicCompanyConnectionController {
  constructor(
    private readonly resolveCompanyLinkUseCase: ResolveCompanyLinkUseCase,
  ) {}

  @Get('resolve')
  async resolveLink(@Query('token') token: string, @Req() req: any) {
    const ip =
      req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown'
    const rateLimitKey = `link:ip:${ip}`
    const data = await this.resolveCompanyLinkUseCase.execute(
      token,
      rateLimitKey,
    )
    return { success: true, data }
  }
}
