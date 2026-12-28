import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator'

import {
  CompanyOnboardingConfigDto,
  CompanyUnitInputConfigDto,
} from './onboarding-config.helper'

export type { CompanyOnboardingConfigDto, CompanyUnitInputConfigDto }

export type CompanyConnectionEntryMethod = 'CODE' | 'LINK' | 'SEARCH'

export type ResidentType = 'TENANT' | 'LANDLORD'

export class ValidateCompanyCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string
}

export class CreateCompanyConnectionRequestDto {
  @IsUUID()
  @IsNotEmpty()
  companyUuid!: string

  @IsOptional()
  @IsUUID()
  companyPropertyUuid?: string

  @IsOptional()
  @IsString()
  @MaxLength(120)
  blockName?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  unitName!: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  unitBlock?: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  unitFlat?: string

  @IsIn(['CODE', 'LINK', 'SEARCH'])
  entryMethod!: CompanyConnectionEntryMethod

  @IsOptional()
  @IsUUID()
  connectCodeUuid?: string

  @IsOptional()
  @IsNumber()
  @Min(0)
  rentAmount?: number

  @IsOptional()
  @IsIn(['TENANT', 'LANDLORD'])
  residentType?: ResidentType
}

export class RejectExternalPropertyDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string
}

export interface ConnectableManagerDto {
  uuid: string
  name: string
  email: string | null
}

export interface ConnectableCompanyPropertyDto {
  uuid: string
  externalPropertyId: string
  label: string
  address: string | null
}

export interface ConnectableCompanyDto {
  uuid: string
  name: string
  address: string | null
  logoUrl: string | null
  manager?: ConnectableManagerDto | null
  properties?: ConnectableCompanyPropertyDto[]
  onboardingConfig?: CompanyOnboardingConfigDto | null
}

export interface ResolvedCompanyConnectionDto {
  connectCodeUuid: string
  code: string
  company: ConnectableCompanyDto
}

export type NormalizedConnectionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'FAILED'

export interface CompanyConnectionRecordDto {
  propertyUuid: string
  companyPropertyUuid?: string | null
  status: NormalizedConnectionStatus
  company: ConnectableCompanyDto
  blockName: string | null
  unitName: string | null
  residentType: ResidentType
  entryMethod: CompanyConnectionEntryMethod | null
  rentAmount: number
  rejectionReason: string | null
  failureReason?: string | null
  createdAt: string
  updatedAt: string
}
