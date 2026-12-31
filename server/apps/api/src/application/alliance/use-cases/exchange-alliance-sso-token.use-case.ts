/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import {
  ALLIANCE_PROFILE_REPOSITORY,
  IAllianceProfileRepository,
} from '../../../domains/alliance/alliance.repository.interface';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { ExchangeAllianceSsoDto } from '../dtos/alliance-sso.dto';
import {
  AllianceSessionJwtPayload,
  getAllianceJwtSecret,
} from '../../auth/guards/alliance-jwt-auth.guard';
import { getAllianceUpwardSsoSecret } from './issue-upward-pm-alliance-sso-token.use-case';

interface GoodTenantsSsoClaims {
  iss: string;
  aud: string;
  sub: string;
  companyId?: string | number;
  email: string;
  name: string;
  companyName?: string;
  phone?: string;
  avatarUrl?: string;
}

interface UpwardPmSsoClaims {
  iss: string;
  aud: string;
  sub: string;
  ownerPmUuid?: string;
  isEmployee?: boolean;
  employeeId?: number;
  employeeUuid?: string;
  accessLevel?: string;
}

@Injectable()
export class ExchangeAllianceSsoTokenUseCase {
  private readonly logger = new Logger(ExchangeAllianceSsoTokenUseCase.name);
  private readonly jwtService = new JwtService();

  constructor(
    @Inject(ALLIANCE_PROFILE_REPOSITORY)
    private readonly profileRepo: IAllianceProfileRepository,
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  private safeDecrypt(value?: string | null): string | null {
    if (!value) return null;
    try {
      return this.encryption.decrypt(value);
    } catch {
      return value;
    }
  }

  private hashLower(value: string): string {
    return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
  }

  private splitName(fullName: string): { firstName: string; lastName: string } {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return { firstName: 'Partner', lastName: 'Manager' };
    }
    if (parts.length === 1) {
      return { firstName: parts[0]!, lastName: '' };
    }
    return {
      firstName: parts[0]!,
      lastName: parts.slice(1).join(' '),
    };
  }

  private getGoodTenantsSsoSecret(): string {
    const secret = process.env.ALLIANCE_SSO_GT_SECRET;
    if (!secret) {
      throw new UnauthorizedException(
        'Good Tenants SSO integration is not configured on this server',
      );
    }
    return secret;
  }

  async execute(dto: ExchangeAllianceSsoDto) {
    if (dto.provider === 'UPWARD_PM') {
      return this.exchangeUpwardPmToken(dto.token, dto.returnUrl);
    }
    if (dto.provider === 'GOOD_TENANTS') {
      return this.exchangeGoodTenantsToken(dto.token, dto.returnUrl);
    }
    throw new BadRequestException('Unsupported SSO provider');
  }

  private async exchangeUpwardPmToken(token: string, returnUrl?: string) {
    let claims: UpwardPmSsoClaims;
    try {
      claims = this.jwtService.verify<UpwardPmSsoClaims>(token, {
        secret: getAllianceUpwardSsoSecret(),
        issuer: 'upward-pm',
        audience: 'upward-alliance',
      });
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        throw new UnauthorizedException('SSO token has expired');
      }
      throw new UnauthorizedException('Invalid Upward PM SSO token');
    }

    const pmId = Number(claims.sub);
    if (!Number.isInteger(pmId) || pmId <= 0) {
      throw new UnauthorizedException('Invalid PM identifier in SSO token');
    }

    const pm = await this.prisma.upward_property_manager.findUnique({
      where: { id: pmId },
      select: {
        id: true,
        uuid: true,
        email: true,
        firstName: true,
        lastName: true,
        businessName: true,
        phone: true,
        profilePic: true,
        pmType: true,
      },
    });
    if (!pm) {
      throw new UnauthorizedException('Property manager account not found');
    }
    if (pm.pmType === 'ALLIANCE_DIRECT_AGENT' || pm.pmType === 'ALLIANCE_FEDERATED_GT') {
      throw new ForbiddenException(
        'This account is an Alliance-only agent. Sign in via Upward Alliance or upgrade to Upward PM.',
      );
    }

    // Ensure Alliance profile exists for every Upward PM (publishing remains gated behind isEnabled inside Alliance)
    await this.profileRepo.ensureProfile(pm.id);

    const email = this.safeDecrypt(pm.email);
    const firstName = this.safeDecrypt(pm.firstName) || '';
    const lastName = this.safeDecrypt(pm.lastName) || '';
    const companyName = this.safeDecrypt(pm.businessName);
    const phone = this.safeDecrypt(pm.phone);
    const displayName = `${firstName} ${lastName}`.trim() || companyName || 'Property Manager';

    const profile = await this.profileRepo.update(pm.id, {
      source: 'UPWARD_PM',
      displayName,
      email,
      phone,
      companyName,
      avatarUrl: pm.profilePic ?? null,
    });

    const sessionPayload: AllianceSessionJwtPayload = {
      sub: pm.uuid,
      role: 'ALLIANCE_PM',
      aud: 'upward-alliance',
      ownerPmId: pm.id,
      ownerPmUuid: pm.uuid,
      identitySource: 'UPWARD_PM',
      isEmployee: Boolean(claims.isEmployee),
      employeeId: claims.employeeId,
      employeeUuid: claims.employeeUuid,
      accessLevel: claims.accessLevel,
    };

    const accessToken = this.jwtService.sign(sessionPayload, {
      secret: getAllianceJwtSecret(),
      expiresIn: '12h',
    });

    return {
      accessToken,
      profile,
      returnUrl: returnUrl || process.env.PM_APP_URL || null,
    };
  }

  private async exchangeGoodTenantsToken(token: string, returnUrl?: string) {
    let claims: GoodTenantsSsoClaims;
    try {
      claims = this.jwtService.verify<GoodTenantsSsoClaims>(token, {
        secret: this.getGoodTenantsSsoSecret(),
        issuer: 'good-tenants',
        audience: 'upward-alliance',
      });
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Good Tenants SSO token has expired');
      }
      throw new UnauthorizedException('Invalid Good Tenants SSO token');
    }

    const externalPmId = String(claims.sub || '').trim();
    const rawCompanyId =
      claims.companyId !== undefined && claims.companyId !== null
        ? String(claims.companyId).trim()
        : '';
    const externalCompanyId =
      rawCompanyId || (/^\d+$/.test(externalPmId) ? externalPmId : null);
    const normalizedEmail = String(claims.email || '').trim().toLowerCase();
    const displayName = String(claims.name || '').trim();

    if (!externalPmId || !normalizedEmail || !displayName) {
      throw new BadRequestException(
        'Good Tenants SSO token must include sub, email, and name claims',
      );
    }

    let profile = this.profileRepo.findByExternalIdentity
      ? await this.profileRepo.findByExternalIdentity('GOOD_TENANTS', externalPmId)
      : null;
    let pmId: number;
    let pmUuid: string;

    if (profile) {
      const pm = await this.prisma.upward_property_manager.findUnique({
        where: { id: profile.pmId },
        select: { id: true, uuid: true },
      });
      if (!pm) {
        throw new UnauthorizedException('Federated Alliance identity record is missing');
      }
      pmId = pm.id;
      pmUuid = pm.uuid;

      profile = await this.profileRepo.update(pmId, {
        displayName,
        email: normalizedEmail,
        phone: claims.phone?.trim() || profile.phone,
        companyName: claims.companyName?.trim() || profile.companyName,
        avatarUrl: claims.avatarUrl?.trim() || profile.avatarUrl,
      });

      // Good Tenants PMs are treated as approved Principals (can publish and own sub-agents)
      await (this.prisma as any).upward_alliance_pm_profile.update({
        where: { pmId },
        data: {
          verificationStatus: 'VERIFIED',
          verificationMethod: 'ADMIN_OVERRIDE',
          ...(externalCompanyId ? { externalCompanyId } : {}),
        },
      });
    } else {
      // Create a lightweight federated identity row in upward_property_manager so all existing
      // Alliance foreign keys (listings, referrals, trackers, ratings, commissions) work seamlessly.
      // Password login is impossible because passwordHash is set to a non-bcrypt sentinel.
      const { firstName, lastName } = this.splitName(displayName);
      const rawEmailHash = this.hashLower(normalizedEmail);
      const existingEmailCollision = await this.prisma.upward_property_manager.findUnique({
        where: { emailHash: rawEmailHash },
        select: { id: true, uuid: true, pmType: true },
      });

      if (existingEmailCollision && existingEmailCollision.pmType === 'ALLIANCE_DIRECT_AGENT') {
        // In-place account promotion: this GT PM previously signed in via web OTP (e.g. from a shared link).
        // Upgrade their existing account so all saved shares, referrals, and leads stay intact with zero duplicates.
        await this.prisma.upward_property_manager.update({
          where: { id: existingEmailCollision.id },
          data: {
            pmType: 'ALLIANCE_FEDERATED_GT',
            passwordHash: 'FEDERATED_GT_SSO',
            firstName: this.encryption.encrypt(firstName),
            lastName: this.encryption.encrypt(lastName || 'Partner'),
            businessName: claims.companyName?.trim()
              ? this.encryption.encrypt(claims.companyName.trim())
              : undefined,
            phone: claims.phone?.trim() ? this.encryption.encrypt(claims.phone.trim()) : undefined,
            profilePic: claims.avatarUrl?.trim() || undefined,
            isVerified: true,
          },
        });

        pmId = existingEmailCollision.id;
        pmUuid = existingEmailCollision.uuid;

        profile = await this.profileRepo.update(pmId, {
          source: 'GOOD_TENANTS',
          externalPmId,
          displayName,
          email: normalizedEmail,
          phone: claims.phone?.trim() || null,
          companyName: claims.companyName?.trim() || null,
          avatarUrl: claims.avatarUrl?.trim() || null,
          isEnabled: true,
          enabledAt: new Date(),
        });

        await (this.prisma as any).upward_alliance_pm_profile.update({
          where: { pmId },
          data: {
            verificationStatus: 'VERIFIED',
            verificationMethod: 'ADMIN_OVERRIDE',
            verifiedAt: new Date(),
            ...(externalCompanyId ? { externalCompanyId } : {}),
          },
        });

        this.logger.log(
          `Promoted web-OTP ALLIANCE_DIRECT_AGENT (pmId=${pmId}) to federated Good Tenants Alliance profile (externalPmId=${externalPmId})`,
        );
      } else {
        const pmStorageEmail = existingEmailCollision
          ? `gt-sso+${externalPmId}@federated.alliance.local`
          : normalizedEmail;
        const pmStorageEmailHash = this.hashLower(pmStorageEmail);

        const createdPm = await this.prisma.upward_property_manager.create({
          data: {
            email: this.encryption.encrypt(pmStorageEmail),
            emailHash: pmStorageEmailHash,
            passwordHash: 'FEDERATED_GT_SSO',
            firstName: this.encryption.encrypt(firstName),
            lastName: this.encryption.encrypt(lastName || 'Partner'),
            businessName: claims.companyName?.trim()
              ? this.encryption.encrypt(claims.companyName.trim())
              : null,
            phone: claims.phone?.trim() ? this.encryption.encrypt(claims.phone.trim()) : null,
            profilePic: claims.avatarUrl?.trim() || null,
            pmType: 'ALLIANCE_FEDERATED_GT',
            isVerified: true,
          },
          select: { id: true, uuid: true },
        });

        pmId = createdPm.id;
        pmUuid = createdPm.uuid;

        profile = await this.profileRepo.update(pmId, {
          source: 'GOOD_TENANTS',
          externalPmId,
          displayName,
          email: normalizedEmail,
          phone: claims.phone?.trim() || null,
          companyName: claims.companyName?.trim() || null,
          avatarUrl: claims.avatarUrl?.trim() || null,
          isEnabled: true,
          enabledAt: new Date(),
        });

        // Good Tenants PMs are treated as approved Principals (can publish and own sub-agents)
        await (this.prisma as any).upward_alliance_pm_profile.update({
          where: { pmId },
          data: {
            verificationStatus: 'VERIFIED',
            verificationMethod: 'ADMIN_OVERRIDE',
            ...(externalCompanyId ? { externalCompanyId } : {}),
          },
        });

        this.logger.log(
          `Provisioned federated Good Tenants Alliance profile (pmId=${pmId}, externalPmId=${externalPmId})`,
        );
      }
    }

    if (!profile.isEnabled) {
      throw new ForbiddenException('Your Upward Alliance access is currently disabled');
    }

    const sessionPayload: AllianceSessionJwtPayload = {
      sub: pmUuid,
      role: 'ALLIANCE_PM',
      aud: 'upward-alliance',
      ownerPmId: pmId,
      ownerPmUuid: pmUuid,
      identitySource: 'GOOD_TENANTS',
      isEmployee: false,
    };

    const accessToken = this.jwtService.sign(sessionPayload, {
      secret: getAllianceJwtSecret(),
      expiresIn: '12h',
    });

    return {
      accessToken,
      profile,
      returnUrl: returnUrl || process.env.GT_DASHBOARD_URL || null,
    };
  }
}
