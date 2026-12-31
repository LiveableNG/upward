import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  IsInt,
  IsBoolean,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  AllianceSourceType,
  AllianceTargetType,
  AllianceListingIntent,
  AllianceListingStatus,
} from '../../../domains/alliance/alliance.entity';

export class AllianceListingPackageFeeDto {
  @IsString()
  @IsNotEmpty()
  label!: string;

  @IsEnum(['SERVICE_CHARGE', 'CAUTION', 'LEGAL', 'OTHER'] as const)
  category!: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount!: number;
}

export class AllianceShortletBlockedRangeDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  startDate!: string;

  @IsString()
  @IsNotEmpty()
  endDate!: string;

  @IsString()
  @IsOptional()
  note?: string | null;
}

export class AllianceShortletConfigDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  minNights?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  maxGuests?: number;

  @IsString()
  @IsOptional()
  checkInTime?: string;

  @IsString()
  @IsOptional()
  checkOutTime?: string;

  @IsString()
  @IsOptional()
  houseRules?: string | null;

  @IsBoolean()
  @IsOptional()
  requireHostApproval?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  amenities?: string[];

  @IsEnum(['FLEXIBLE', 'MODERATE', 'STRICT', 'NON_REFUNDABLE'] as const)
  @IsOptional()
  cancellationPolicy?: 'FLEXIBLE' | 'MODERATE' | 'STRICT' | 'NON_REFUNDABLE';

  @IsString()
  @IsOptional()
  cautionRefundNote?: string | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllianceShortletBlockedRangeDto)
  @IsOptional()
  blockedDates?: AllianceShortletBlockedRangeDto[];

  @IsOptional()
  photoLabels?: Record<string, string>;
}

export class CreateAllianceListingDto {
  @IsEnum(['LINKED_INVENTORY', 'INDEPENDENT'] as const, {
    message: 'sourceType must be LINKED_INVENTORY or INDEPENDENT',
  })
  @IsNotEmpty()
  sourceType!: AllianceSourceType;

  @IsEnum(['PROPERTY', 'UNIT'] as const, {
    message: 'targetType must be PROPERTY or UNIT',
  })
  @IsNotEmpty()
  targetType!: AllianceTargetType;

  @IsEnum(['RENT', 'SHORTLET', 'SALE'] as const, {
    message: 'intent must be RENT, SHORTLET, or SALE',
  })
  @IsOptional()
  intent?: AllianceListingIntent;

  @IsEnum(['ALLIANCE', 'PRIVATE'] as const, {
    message: 'visibility must be ALLIANCE or PRIVATE',
  })
  @IsOptional()
  visibility?: 'ALLIANCE' | 'PRIVATE';

  @IsString()
  @IsOptional()
  targetPropertyUuid?: string;

  @IsString()
  @IsOptional()
  targetUnitUuid?: string;

  @IsString()
  @IsOptional()
  externalPropertyId?: string;

  @IsString()
  @IsOptional()
  externalUnitId?: string;

  @IsString()
  @IsOptional()
  externalPropertyLabel?: string;

  @IsString()
  @IsOptional()
  externalUnitName?: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  price?: number;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  propertyType?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  bedrooms?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  bathrooms?: number;

  @IsBoolean()
  @IsOptional()
  allowFlexibleRent?: boolean;

  @IsArray()
  @IsEnum(['ANNUAL', 'BIANNUAL', 'QUARTERLY'] as const, { each: true })
  @IsOptional()
  allowedPaymentPlans?: ('ANNUAL' | 'BIANNUAL' | 'QUARTERLY')[];

  @IsEnum(['PERCENTAGE', 'FIXED'] as const)
  @IsOptional()
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED';

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  coBrokerCommissionRate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  subAgentCommissionRate?: number;

  @IsBoolean()
  @IsOptional()
  includeCommissionInTotal?: boolean;

  @IsBoolean()
  @IsOptional()
  shareWithParent?: boolean;

  @IsBoolean()
  @IsOptional()
  publishUnderPrincipal?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllianceListingPackageFeeDto)
  @IsOptional()
  packageFees?: AllianceListingPackageFeeDto[];

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  documentTemplateId?: number | null;

  @ValidateNested()
  @Type(() => AllianceShortletConfigDto)
  @IsOptional()
  shortletConfig?: AllianceShortletConfigDto | null;

  @IsString()
  @IsOptional()
  titleDocumentType?: string | null;
}

export class UpdateAllianceListingDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  price?: number;

  @IsEnum(['RENT', 'SHORTLET', 'SALE'] as const, {
    message: 'intent must be RENT, SHORTLET, or SALE',
  })
  @IsOptional()
  intent?: AllianceListingIntent;

  @IsEnum(['ALLIANCE', 'PRIVATE'] as const, {
    message: 'visibility must be ALLIANCE or PRIVATE',
  })
  @IsOptional()
  visibility?: 'ALLIANCE' | 'PRIVATE';

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  propertyType?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  bedrooms?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  bathrooms?: number;

  @IsBoolean()
  @IsOptional()
  allowFlexibleRent?: boolean;

  @IsArray()
  @IsEnum(['ANNUAL', 'BIANNUAL', 'QUARTERLY'] as const, { each: true })
  @IsOptional()
  allowedPaymentPlans?: ('ANNUAL' | 'BIANNUAL' | 'QUARTERLY')[];

  @IsEnum(['PERCENTAGE', 'FIXED'] as const)
  @IsOptional()
  coBrokerCommissionType?: 'PERCENTAGE' | 'FIXED';

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  coBrokerCommissionRate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  subAgentCommissionRate?: number;

  @IsBoolean()
  @IsOptional()
  includeCommissionInTotal?: boolean;

  @IsBoolean()
  @IsOptional()
  shareWithParent?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllianceListingPackageFeeDto)
  @IsOptional()
  packageFees?: AllianceListingPackageFeeDto[];

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  documentTemplateId?: number | null;

  @ValidateNested()
  @Type(() => AllianceShortletConfigDto)
  @IsOptional()
  shortletConfig?: AllianceShortletConfigDto | null;

  @IsString()
  @IsOptional()
  titleDocumentType?: string | null;
}

export class ListAllianceListingsQueryDto {
  @IsEnum(['MINE', 'TEAM'] as const)
  @IsOptional()
  scope?: 'MINE' | 'TEAM';

  @IsEnum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'] as const)
  @IsOptional()
  status?: AllianceListingStatus;

  @IsEnum(['PROPERTY', 'UNIT'] as const)
  @IsOptional()
  targetType?: AllianceTargetType;

  @IsEnum(['LINKED_INVENTORY', 'INDEPENDENT'] as const)
  @IsOptional()
  sourceType?: AllianceSourceType;

  @IsBoolean()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  excludeArchived?: boolean;

  @IsBoolean()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  draftsOnly?: boolean;

  @IsString()
  @IsOptional()
  search?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}

export class DiscoverAllianceListingsQueryDto {
  @IsEnum(['RENT', 'SHORTLET', 'SALE'] as const)
  @IsOptional()
  intent?: AllianceListingIntent;

  @IsEnum(['PROPERTY', 'UNIT'] as const)
  @IsOptional()
  targetType?: AllianceTargetType;

  @IsString()
  @IsOptional()
  propertyType?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsOptional()
  trackedOnly?: boolean | string;

  @IsEnum(['newest', 'price_asc', 'price_desc'] as const)
  @IsOptional()
  sortBy?: 'newest' | 'price_asc' | 'price_desc' = 'newest';

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}
