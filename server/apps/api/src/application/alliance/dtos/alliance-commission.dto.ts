import {
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  Min,
  Max,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AllianceCommissionStatus,
  AllianceCommissionType,
} from '../../../domains/alliance/alliance.entity';

export class ConvertAllianceReferralDto {
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  sourceAmount!: number;

  @IsOptional()
  @IsNumber()
  sourceTransactionId?: number;

  @IsOptional()
  @IsString()
  transactionReference?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number;

  @IsOptional()
  @IsEnum(['PERCENTAGE', 'FIXED'])
  commissionType?: AllianceCommissionType;

  @IsOptional()
  @IsString()
  moveInDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(60)
  tenancyDurationMonths?: number;

  @IsOptional()
  @IsString()
  checkInDate?: string;

  @IsOptional()
  @IsString()
  checkOutDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  guestsCount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;

  @IsOptional()
  @IsString()
  receiptFileType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  receiptFileSize?: number;
}

export class QuickCloseAllianceListingDto {
  @IsOptional()
  @IsString()
  referralUuid?: string;

  @IsOptional()
  @IsString()
  tenantName?: string;

  @IsOptional()
  @IsString()
  tenantEmail?: string;

  @IsOptional()
  @IsString()
  tenantPhone?: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amountPaid!: number;

  @IsOptional()
  @IsString()
  moveInDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(60)
  tenancyDurationMonths?: number;

  @IsOptional()
  @IsString()
  transactionReference?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;

  @IsOptional()
  @IsString()
  receiptFileType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  receiptFileSize?: number;
}

export class ListAllianceCommissionsQueryDto {
  @IsOptional()
  @IsEnum(['PENDING', 'EARNED', 'PAYABLE', 'PAID', 'REVERSED'])
  status?: AllianceCommissionStatus;

  @IsOptional()
  @IsString()
  listingUuid?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;
}
