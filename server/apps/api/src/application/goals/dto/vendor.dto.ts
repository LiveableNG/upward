import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'
import { DeliveryCoverageType, OfferingFulfillmentMode } from '@prisma/client'

export class CreateVendorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  slug!: string

  @IsString()
  @IsOptional()
  logoUrl?: string

  @IsEmail()
  @IsOptional()
  email?: string

  @IsString()
  @IsOptional()
  @MaxLength(50)
  phone?: string

  @IsString()
  @IsOptional()
  website?: string

  @IsNumber()
  @IsOptional()
  rating?: number

  @IsBoolean()
  @IsOptional()
  isActive?: boolean

  @IsString()
  @IsOptional()
  legalName?: string

  @IsString()
  @IsOptional()
  description?: string

  @IsString()
  @IsOptional()
  address?: string

  @IsString()
  @IsOptional()
  bankName?: string

  @IsString()
  @IsOptional()
  accountNumber?: string

  @IsString()
  @IsOptional()
  accountName?: string

  @IsBoolean()
  @IsOptional()
  isVerified?: boolean

  @IsEnum(DeliveryCoverageType)
  @IsOptional()
  defaultDeliveryCoverage?: DeliveryCoverageType

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  defaultDeliveryZones?: string[]

  @IsEnum(OfferingFulfillmentMode)
  @IsOptional()
  fulfillmentMode?: OfferingFulfillmentMode

  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  deliveryDaysOfMonth?: number[]

  @IsNumber()
  @IsOptional()
  cutoffHoursBeforeDelivery?: number

  @IsString()
  @IsOptional()
  @MaxLength(255)
  deliveryScheduleNote?: string
}

export class UpdateVendorDto {
  @IsString()
  @IsOptional()
  @MaxLength(150)
  name?: string

  @IsString()
  @IsOptional()
  @MaxLength(100)
  slug?: string

  @IsString()
  @IsOptional()
  logoUrl?: string

  @IsEmail()
  @IsOptional()
  email?: string

  @IsString()
  @IsOptional()
  @MaxLength(50)
  phone?: string

  @IsString()
  @IsOptional()
  website?: string

  @IsNumber()
  @IsOptional()
  rating?: number

  @IsBoolean()
  @IsOptional()
  isActive?: boolean

  @IsString()
  @IsOptional()
  legalName?: string

  @IsString()
  @IsOptional()
  description?: string

  @IsString()
  @IsOptional()
  address?: string

  @IsString()
  @IsOptional()
  bankName?: string

  @IsString()
  @IsOptional()
  accountNumber?: string

  @IsString()
  @IsOptional()
  accountName?: string

  @IsBoolean()
  @IsOptional()
  isVerified?: boolean

  @IsEnum(DeliveryCoverageType)
  @IsOptional()
  defaultDeliveryCoverage?: DeliveryCoverageType

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  defaultDeliveryZones?: string[]

  @IsEnum(OfferingFulfillmentMode)
  @IsOptional()
  fulfillmentMode?: OfferingFulfillmentMode

  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  deliveryDaysOfMonth?: number[]

  @IsNumber()
  @IsOptional()
  cutoffHoursBeforeDelivery?: number

  @IsString()
  @IsOptional()
  @MaxLength(255)
  deliveryScheduleNote?: string
}

