/* eslint-disable @typescript-eslint/no-explicit-any */
import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

export interface AllianceSessionJwtPayload {
  sub: string;
  role: 'ALLIANCE_PM';
  aud: 'upward-alliance';
  ownerPmId: number;
  ownerPmUuid: string;
  identitySource: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  isEmployee?: boolean;
  employeeId?: number;
  employeeUuid?: string;
  accessLevel?: string;
}

export function getAllianceJwtSecret(): string {
  if (process.env.ALLIANCE_JWT_SECRET) {
    return process.env.ALLIANCE_JWT_SECRET;
  }
  const baseSecret = process.env.JWT_SECRET || 'super-secret-key';
  return `${baseSecret}:alliance`;
}

@Injectable()
export class AllianceJwtAuthGuard extends JwtAuthGuard {
  private readonly allianceJwtService = new JwtService();

  override canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const cookieToken = request?.cookies?.['alliance_access_token'];

    let bearerToken: string | undefined;
    const authHeader = request?.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      bearerToken = authHeader.slice(7).trim();
    }

    const allianceToken = cookieToken || bearerToken;

    if (allianceToken) {
      try {
        const decoded = this.allianceJwtService.verify<AllianceSessionJwtPayload>(allianceToken, {
          secret: getAllianceJwtSecret(),
          audience: 'upward-alliance',
        });

        if (decoded && decoded.role === 'ALLIANCE_PM' && decoded.ownerPmId) {
          request.user = {
            id: decoded.sub,
            sub: decoded.sub,
            role: 'ALLIANCE_PM',
            ownerPmId: decoded.ownerPmId,
            ownerPmUuid: decoded.ownerPmUuid || decoded.sub,
            identitySource: decoded.identitySource || 'UPWARD_PM',
            isEmployee: Boolean(decoded.isEmployee),
            employeeId: decoded.employeeId,
            employeeUuid: decoded.employeeUuid,
            accessLevel: decoded.accessLevel,
          };
          return true;
        }
      } catch (err: any) {
        // If a valid PM session cookie or Bearer token is also present (e.g. upward-pm
        // calling /pm/alliance/profile while an old alliance_access_token cookie is expired
        // on the same host/domain), fall through to JwtAuthGuard instead of rejecting.
        const hasPmFallbackToken = Boolean(request?.cookies?.['pm_access_token'] || bearerToken);
        if (cookieToken && !hasPmFallbackToken) {
          if (err?.name === 'TokenExpiredError') {
            throw new UnauthorizedException('Alliance session has expired');
          }
          throw new UnauthorizedException('Invalid Alliance session token');
        }
        // Otherwise fall through to JwtAuthGuard.
      }
    }

    return super.canActivate(context);
  }
}
