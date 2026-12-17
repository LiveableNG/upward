import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RequestAllianceOtpDto {
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  phone?: string;
}

export class VerifyAllianceOtpDto {
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  code!: string;
}

export class CreateAllianceCompanyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  rcNumber?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  website?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  address?: string;
}

export class SubmitAllianceVerificationDto {
  @IsEnum(['NIESV', 'COMPANY_DIRECTORY'] as const)
  @IsNotEmpty()
  method!: 'NIESV' | 'COMPANY_DIRECTORY';

  @IsString()
  @IsOptional()
  @MaxLength(100)
  niesvNumber?: string;

  @IsString()
  @IsOptional()
  verificationDocUrl?: string;

  @IsString()
  @IsOptional()
  companyUuid?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  newCompanyName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  newCompanyRcNumber?: string;
}

export class ReviewCompanyMemberDto {
  @IsEnum(['APPROVED', 'REJECTED'] as const)
  @IsNotEmpty()
  decision!: 'APPROVED' | 'REJECTED';
}

export class ReviewAdminAllianceVerificationDto {
  @IsEnum(['VERIFIED', 'REJECTED'] as const)
  @IsNotEmpty()
  decision!: 'VERIFIED' | 'REJECTED';
}

export class UpgradeAllianceAgentToPmDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password!: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  businessName?: string;
}

export class CompleteAllianceProfileDto {
  @IsString()
  @IsNotEmpty({ message: 'Full name is required' })
  @MaxLength(150)
  fullName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  @MaxLength(40)
  phone!: string;
}
