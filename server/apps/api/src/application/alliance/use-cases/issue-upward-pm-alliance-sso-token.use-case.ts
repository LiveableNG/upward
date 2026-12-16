import {
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

export function getAllianceUpwardSsoSecret(): string {
  if (process.env.ALLIANCE_SSO_UPWARD_SECRET) {
    return process.env.ALLIANCE_SSO_UPWARD_SECRET;
  }
  const baseSecret = process.env.JWT_SECRET || 'super-secret-key';
  return `${baseSecret}:alliance-sso-upward`;
}

export function getAllianceAppBaseUrl(): string {
  const raw = process.env.ALLIANCE_APP_URL || 'http://localhost:3004';
  return raw.trim().replace(/\/+$/, '');
}

@Injectable()
export class IssueUpwardPmAllianceSsoTokenUseCase {
  private readonly jwtService = new JwtService();

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
  ) {}

  async execute(actor: PmActorContext, returnPath?: string) {
    const profile = await this.profileRepo.findByPmId(actor.ownerPmId);
    if (!profile || !profile.isEnabled) {
      throw new ForbiddenException('Property manager is not enabled for Upward Alliance');
    }

    const expiresInSeconds = 60;
    const token = this.jwtService.sign(
      {
        sub: String(actor.ownerPmId),
        ownerPmUuid: actor.ownerPmUuid || '',
        isEmployee: actor.isEmployee,
        employeeId: actor.employeeId,
        employeeUuid: actor.employeeUuid,
        accessLevel: actor.accessLevel,
      },
      {
        secret: getAllianceUpwardSsoSecret(),
        issuer: 'upward-pm',
        audience: 'upward-alliance',
        expiresIn: expiresInSeconds,
      },
    );

    const baseUrl = getAllianceAppBaseUrl();
    const params = new URLSearchParams({
      provider: 'UPWARD_PM',
      token,
    });
    if (returnPath && returnPath.startsWith('/')) {
      params.set('next', returnPath);
    }

    return {
      token,
      expiresIn: expiresInSeconds,
      launchUrl: `${baseUrl}/sso/callback?${params.toString()}`,
    };
  }
}
