import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'
import { CoResidentAccessPreset } from '../../../domains/co-residents/co-resident.entity'

export class InviteCoResidentDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  firstName?: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string

  @IsOptional()
  @IsEmail()
  email?: string

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string

  @IsOptional()
  @IsString()
  @MaxLength(60)
  relationship?: string

  @IsIn(['FULL', 'CUSTOM'])
  accessPreset!: CoResidentAccessPreset

  @IsOptional()
  @IsBoolean()
  canPayRent?: boolean

  @IsOptional()
  @IsBoolean()
  canSaveRent?: boolean

  @IsOptional()
  @IsBoolean()
  canAccessComplaintsAndVisitors?: boolean

  @IsOptional()
  @IsBoolean()
  canAccessBillsAndDocuments?: boolean
}

export class UpdateCoResidentPermissionsDto {
  @IsIn(['FULL', 'CUSTOM'])
  accessPreset!: CoResidentAccessPreset

  @IsOptional()
  @IsBoolean()
  canPayRent?: boolean

  @IsOptional()
  @IsBoolean()
  canSaveRent?: boolean

  @IsOptional()
  @IsBoolean()
  canAccessComplaintsAndVisitors?: boolean

  @IsOptional()
  @IsBoolean()
  canAccessBillsAndDocuments?: boolean
}
