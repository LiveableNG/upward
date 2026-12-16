import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  AllianceShareAudience,
  AllianceShareEventType,
} from '../../../domains/alliance/alliance.entity';

export class CreateAllianceShareDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  listingUuids!: string[];

  @IsEnum(['PM', 'TENANT'] as const)
  @IsNotEmpty()
  audience!: AllianceShareAudience;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  note?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  recipientName?: string;

  @IsEmail()
  @IsOptional()
  recipientEmail?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  recipientPhone?: string;

  @IsBoolean()
  @IsOptional()
  allowOtherAgents?: boolean;
}

export class TrackAllianceShareEventDto {
  @IsEnum(['LINK_OPENED', 'LISTING_VIEWED', 'SAVED', 'REFERRED', 'INQUIRY_SUBMITTED'] as const)
  @IsNotEmpty()
  eventType!: AllianceShareEventType;

  @IsString()
  @IsOptional()
  listingUuid?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  viewerName?: string;

  @IsEmail()
  @IsOptional()
  viewerEmail?: string;
}
