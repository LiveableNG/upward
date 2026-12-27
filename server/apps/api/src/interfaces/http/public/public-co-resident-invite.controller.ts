import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { AuthenticatedRequest } from '../../../application/auth/interfaces/authenticated-request.interface'
import { GetPublicCoResidentInviteUseCase } from '../../../application/use-cases/co-residents/get-public-co-resident-invite.use-case'
import { AcceptCoResidentInviteByTokenUseCase } from '../../../application/use-cases/co-residents/accept-co-resident-invite-by-token.use-case'

@Controller('public/co-resident-invites')
export class PublicCoResidentInviteController {
  constructor(
    private readonly getPublicInvite: GetPublicCoResidentInviteUseCase,
    private readonly acceptByToken: AcceptCoResidentInviteByTokenUseCase,
  ) {}

  @Get(':token')
  preview(@Param('token') token: string) {
    return this.getPublicInvite.execute(token)
  }

  @Post(':token/accept')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  accept(
    @Req() req: AuthenticatedRequest,
    @Param('token') token: string,
  ) {
    return this.acceptByToken.execute(req.user.id, token)
  }
}
