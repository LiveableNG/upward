import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAllianceOfferItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  label!: string;

  @IsEnum(['SERVICE_CHARGE', 'CAUTION', 'LEGAL', 'OTHER'])
  category!: 'SERVICE_CHARGE' | 'CAUTION' | 'LEGAL' | 'OTHER';

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  amount!: number;
}

export class CreateAllianceTotalPackageOfferDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAllianceOfferItemDto)
  items?: CreateAllianceOfferItemDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  documentTemplateId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  expiresInDays?: number;

  @IsOptional()
  @IsString()
  moveInDate?: string;

  @IsOptional()
  @IsInt()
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
  @IsInt()
  @Min(1)
  @Max(50)
  guestsCount?: number;

  @IsOptional()
  @IsBoolean()
  isDepositOnly?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1_000_000_000)
  depositAmount?: number;
}

export class CreateAllianceDocumentTemplateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name!: string;

  @IsString()
  @IsNotEmpty()
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;
}

export class UpdateAllianceDocumentTemplateDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;
}

export class SignAllianceOfferDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  signedByName!: string;

  @IsOptional()
  @IsString()
  signatureData?: string;
}

export class PayAllianceOfferDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentReference?: string;

  @IsOptional()
  @IsEnum(['WALLET', 'TRANSFER', 'CARD'])
  paymentMethod?: 'WALLET' | 'TRANSFER' | 'CARD';
}
