import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class RequestJoinPrincipalDto {
  @IsString()
  @IsNotEmpty()
  principalSlug!: string;
}

export class ReviewSubAgentDto {
  @IsEnum(['APPROVED', 'REVOKED'] as const, {
    message: 'decision must be APPROVED or REVOKED',
  })
  @IsNotEmpty()
  decision!: 'APPROVED' | 'REVOKED';
}
