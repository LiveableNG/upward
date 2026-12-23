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
  const raw =
    process.env.ALLIANCE_APP_URL ||
    process.env.ALLIANCE_FRONTEND_URL ||
    process.env.NEXT_PUBLIC_ALLIANCE_URL ||
    'http://localhost:3004';
  return raw.split(',')[0]!.trim().replace(/\/+$/, '');
}

@Injectable()
export class IssueUpwardPmAllianceSsoTokenUseCase {
  private readonly jwtService = new JwtService();

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
  ) {}

  async execute(actor: PmActorContext, returnPath?: string) {
    // Allow every Upward PM to launch Upward Alliance (Discover, Share, Refer, Earn).
    // Publishing own listings and recruiting sub-agents remain gated behind isEnabled/verification inside Alliance.
    await this.profileRepo.ensureProfile(actor.ownerPmId);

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
