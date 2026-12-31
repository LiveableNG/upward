import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AllianceListingIntent,
  AllianceListingVisibility,
  AllianceTargetType,
} from '../../../domains/alliance/alliance.entity';
import {
  AllianceListingPackageFeeDto,
  AllianceShortletConfigDto,
} from './alliance-listing.dto';

export class PresignTempAllianceMediaDto {
  @IsString()
  @IsNotEmpty()
  filename!: string;

  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  fileSize!: number;
}

export class UploadTempAllianceMediaDto {
  @IsString()
  @IsNotEmpty()
  base64Data!: string;

  @IsString()
  @IsOptional()
  contentType?: string;

  @IsString()
  @IsOptional()
  filename?: string;

  @IsOptional()
  @IsString()
  propertyUuid?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  label?: string;

  @IsOptional()
  @IsBoolean()
  saveToLibrary?: boolean;
}

export class BulkUnitMediaItemDto {
  @IsString()
  @IsNotEmpty()
  storageKey!: string;

  @IsString()
  @IsNotEmpty()
  publicUrl!: string;

  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  fileSize!: number;
}

export class BulkUnitItemDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(['PROPERTY', 'UNIT'] as const)
  @IsOptional()
  targetType?: AllianceTargetType;

  @IsEnum(['RENT', 'SHORTLET', 'SALE'] as const)
  @IsOptional()
  intent?: AllianceListingIntent;

  @IsEnum(['ALLIANCE', 'PRIVATE'] as const)
  @IsOptional()
  visibility?: AllianceListingVisibility;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  price!: number;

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

  @IsEnum(['LINKED_INVENTORY', 'INDEPENDENT'] as const)
  @IsOptional()
  sourceType?: 'LINKED_INVENTORY' | 'INDEPENDENT';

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

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  settlementAccountId?: number;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  splitProfileId?: number;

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

  @IsBoolean()
  @IsOptional()
  publishImmediately?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUnitMediaItemDto)
  @IsOptional()
  media?: BulkUnitMediaItemDto[];
}

export class BulkCreateAllianceListingsDto {
  @IsBoolean()
  @IsOptional()
  publishUnderPrincipal?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => BulkUnitItemDto)
  units!: BulkUnitItemDto[];
}

export class QuickCreateAlliancePropertyDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  area?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  propertyType?: string;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  settlementAccountId?: number;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  splitProfileId?: number;

  @IsBoolean()
  @IsOptional()
  publishUnderPrincipal?: boolean;
}

export class CreateAllianceSettlementAccountDto {
  @IsString()
  @IsNotEmpty()
  bankName!: string;

  @IsString()
  @IsOptional()
  bankCode?: string;

  @IsString()
  @IsNotEmpty()
  accountNumber!: string;

  @IsString()
  @IsNotEmpty()
  accountName!: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;
}
