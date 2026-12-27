import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { AuthenticatedRequest } from '../../../application/auth/interfaces/authenticated-request.interface'
import {
  InviteCoResidentDto,
  UpdateCoResidentPermissionsDto,
} from '../../../application/use-cases/co-residents/co-resident.dto'
import { InviteCoResidentUseCase } from '../../../application/use-cases/co-residents/invite-co-resident.use-case'
import { ListUnitCoResidentsUseCase } from '../../../application/use-cases/co-residents/list-unit-co-residents.use-case'
import { UpdateCoResidentPermissionsUseCase } from '../../../application/use-cases/co-residents/update-co-resident-permissions.use-case'
import { RevokeCoResidentUseCase } from '../../../application/use-cases/co-residents/revoke-co-resident.use-case'
import { GetPendingCoResidentInvitesUseCase } from '../../../application/use-cases/co-residents/get-pending-co-resident-invites.use-case'
import { RespondCoResidentInviteUseCase } from '../../../application/use-cases/co-residents/respond-co-resident-invite.use-case'
import { LeaveUnitAsCoResidentUseCase } from '../../../application/use-cases/co-residents/leave-unit-as-co-resident.use-case'

@Controller('co-residents')
@UseGuards(JwtAuthGuard)
export class CoResidentController {
  constructor(
    private readonly inviteCoResident: InviteCoResidentUseCase,
    private readonly listUnitCoResidents: ListUnitCoResidentsUseCase,
    private readonly updatePermissions: UpdateCoResidentPermissionsUseCase,
    private readonly revokeCoResident: RevokeCoResidentUseCase,
    private readonly getPendingInvites: GetPendingCoResidentInvitesUseCase,
    private readonly respondInvite: RespondCoResidentInviteUseCase,
    private readonly leaveUnit: LeaveUnitAsCoResidentUseCase,
  ) {}

  @Get('invites/pending')
  getMyPendingInvites(@Req() req: AuthenticatedRequest) {
    return this.getPendingInvites.execute(req.user.id)
  }

  @Post('invites/:uuid/approve')
  @HttpCode(HttpStatus.OK)
  approveInvite(
    @Req() req: AuthenticatedRequest,
    @Param('uuid') uuid: string,
  ) {
    return this.respondInvite.execute(req.user.id, uuid, 'APPROVE')
  }

  @Post('invites/:uuid/decline')
  @HttpCode(HttpStatus.OK)
  declineInvite(
    @Req() req: AuthenticatedRequest,
    @Param('uuid') uuid: string,
  ) {
    return this.respondInvite.execute(req.user.id, uuid, 'DECLINE')
  }

  @Get('properties/:propertyUuid')
  listForProperty(
    @Req() req: AuthenticatedRequest,
    @Param('propertyUuid') propertyUuid: string,
  ) {
    return this.listUnitCoResidents.execute(req.user.id, propertyUuid)
  }

  @Post('properties/:propertyUuid/invite')
  @HttpCode(HttpStatus.CREATED)
  invite(
    @Req() req: AuthenticatedRequest,
    @Param('propertyUuid') propertyUuid: string,
    @Body() dto: InviteCoResidentDto,
  ) {
    return this.inviteCoResident.execute(req.user.id, propertyUuid, dto)
  }

  @Patch(':uuid/permissions')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('uuid') uuid: string,
    @Body() dto: UpdateCoResidentPermissionsDto,
  ) {
    return this.updatePermissions.execute(req.user.id, uuid, dto)
  }

  @Delete(':uuid')
  revoke(@Req() req: AuthenticatedRequest, @Param('uuid') uuid: string) {
    return this.revokeCoResident.execute(req.user.id, uuid)
  }

  @Post(':uuid/leave')
  @HttpCode(HttpStatus.OK)
  leave(@Req() req: AuthenticatedRequest, @Param('uuid') uuid: string) {
    return this.leaveUnit.execute(req.user.id, uuid)
  }
}
