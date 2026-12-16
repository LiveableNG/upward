import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AllianceIdentitySource } from '../../../domains/alliance/alliance.entity';

export class ExchangeAllianceSsoDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsEnum(['UPWARD_PM', 'GOOD_TENANTS'] as const, {
    message: 'provider must be UPWARD_PM or GOOD_TENANTS',
  })
  @IsNotEmpty()
  provider!: AllianceIdentitySource;

  @IsString()
  @IsOptional()
  returnUrl?: string;
}
