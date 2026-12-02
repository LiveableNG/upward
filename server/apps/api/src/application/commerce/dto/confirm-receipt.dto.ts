import { Type } from 'class-transformer'
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { CustomerFulfilmentStatus } from '../../../domains/commerce/commerce-order.repository'

export class FlaggedOrderItemDto {
  @IsString()
  @IsNotEmpty()
  itemUuid!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reason!: string

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string
}

export class ConfirmSubOrderReceiptInputDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  feedback?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  confirmedItemUuids?: string[]

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FlaggedOrderItemDto)
  flaggedItems?: FlaggedOrderItemDto[]
}

export interface ConfirmSubOrderReceiptResultDto {
  success: boolean
  message: string
  subOrderUuid: string
  subOrderNumber: string
  customerStatus: CustomerFulfilmentStatus
  tenantConfirmedAt: Date | null
  orderStatus: string
  confirmedCount?: number
  flaggedCount?: number
  settledAmountKobo?: string
  heldInEscrowKobo?: string
}
