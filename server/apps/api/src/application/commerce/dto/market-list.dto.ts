import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator'

export class AddMarketListItemDto {
  @IsInt()
  @IsOptional()
  offeringId?: number

  @IsString()
  @IsOptional()
  offeringUuid?: string

  @IsInt()
  @Min(1)
  @IsOptional()
  quantity?: number

  @IsString()
  @IsOptional()
  @MaxLength(100)
  deliveryZoneTag?: string

  @IsString()
  @IsOptional()
  @MaxLength(20)
  preferredCycleKey?: string
}

export class UpdateMarketListScheduleDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  deliveryZoneTag?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  preferredCycleKey!: string
}

export class UpdateMarketListItemDto {
  @IsInt()
  @Min(0)
  quantity!: number
}

export class CheckoutMarketListDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  recipientName!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  recipientPhone!: string

  @IsString()
  @IsNotEmpty()
  deliveryAddress!: string

  @IsString()
  @IsOptional()
  @MaxLength(100)
  deliveryZoneTag?: string

  @IsString()
  @IsOptional()
  @MaxLength(20)
  preferredCycleKey?: string

  @IsString()
  @IsOptional()
  deliveryNotes?: string

  @IsBoolean()
  @IsOptional()
  applyVoucher?: boolean

  @IsBoolean()
  @IsOptional()
  applyOrderVoucher?: boolean

  @IsString()
  @IsOptional()
  @MaxLength(100)
  idempotencyKey?: string
}
