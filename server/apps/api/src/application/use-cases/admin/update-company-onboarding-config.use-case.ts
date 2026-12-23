import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Type } from 'class-transformer'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { CompanyConnectionCacheService } from '../company-connection/company-connection-cache.service'
import {
  CompanyOnboardingConfigDto,
  CompanyUnitFlatInputType,
  CompanyUnitInputMode,
  normalizeCompanyOnboardingConfig,
} from '../company-connection/onboarding-config.helper'

export class UpdateUnitInputConfigDto {
  @IsIn(['FREE_TEXT', 'BLOCK_DROPDOWN_AND_FLAT'])
  mode!: CompanyUnitInputMode

  @IsOptional()
  @IsString()
  @MaxLength(40)
  blockLabel?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  blockOptions?: string[]

  @IsOptional()
  @IsString()
  @MaxLength(40)
  blockPrefix?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  blockStart?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  blockCount?: number

  @IsOptional()
  @IsString()
  @MaxLength(40)
  flatLabel?: string

  @IsOptional()
  @IsString()
  @MaxLength(40)
  flatPrefix?: string

  @IsOptional()
  @IsString()
  @MaxLength(60)
  flatPlaceholder?: string

  @IsOptional()
  @IsIn(['ALPHANUMERIC', 'NUMERIC'])
  flatInputType?: CompanyUnitFlatInputType
}

export class UpdateCompanyOnboardingConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateUnitInputConfigDto)
  unitInput?: UpdateUnitInputConfigDto
}

@Injectable()
export class UpdateCompanyOnboardingConfigUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: CompanyConnectionCacheService,
  ) {}

  async execute(
    companyUuid: string,
    dto: UpdateCompanyOnboardingConfigDto,
  ): Promise<{
    companyUuid: string
    onboardingConfig: CompanyOnboardingConfigDto | null
  }> {
    const company = await this.prisma.upward_company.findUnique({
      where: { uuid: companyUuid },
      select: { id: true, uuid: true },
    })

    if (!company) {
      throw new NotFoundException(`Company '${companyUuid}' not found.`)
    }

    const mode = dto?.unitInput?.mode ?? 'FREE_TEXT'
    let nextConfig: CompanyOnboardingConfigDto | null = null

    if (mode === 'BLOCK_DROPDOWN_AND_FLAT') {
      const cleanedOptions = Array.isArray(dto.unitInput?.blockOptions)
        ? dto.unitInput!.blockOptions
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
        : []
      const blockCount = dto.unitInput?.blockCount

      if (
        cleanedOptions.length === 0 &&
        (blockCount === undefined ||
          !Number.isInteger(blockCount) ||
          blockCount < 1 ||
          blockCount > 500)
      ) {
        throw new BadRequestException(
          'BLOCK_DROPDOWN_AND_FLAT requires either non-empty blockOptions or a blockCount between 1 and 500.',
        )
      }

      nextConfig = normalizeCompanyOnboardingConfig({
        unitInput: {
          ...dto.unitInput,
          mode: 'BLOCK_DROPDOWN_AND_FLAT',
          ...(cleanedOptions.length > 0 ? { blockOptions: cleanedOptions } : {}),
        },
      })

      if (!nextConfig) {
        throw new BadRequestException('Invalid unit identification configuration.')
      }
    }

    await this.prisma.upward_company.update({
      where: { id: company.id },
      data: {
        onboardingConfig: nextConfig ? (nextConfig as any) : null,
      },
    })

    await this.cache?.invalidateAll()

    return {
      companyUuid: company.uuid,
      onboardingConfig: nextConfig,
    }
  }
}
