import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AiFeatureFlagsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  prescriptionOcr?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  semanticSearch?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  demandForecast?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  descriptionEnrich?: boolean;
}

export class UpdateAiConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ example: 'openai' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{0,39}$/)
  defaultProvider?: string;

  @ApiPropertyOptional({ example: 'gpt-4o-mini' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultModel?: string;

  @ApiPropertyOptional({ example: 30000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1_000)
  @Max(120_000)
  timeoutMs?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetries?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyBudgetUsd?: number;

  @ApiPropertyOptional({ type: AiFeatureFlagsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiFeatureFlagsDto)
  features?: AiFeatureFlagsDto;
}

export class SetProviderKeyDto {
  @ApiPropertyOptional({
    description: 'Write-only. Never returned by any endpoint.',
    example: 'sk-...',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(4_096)
  apiKey!: string;

  @ApiPropertyOptional({
    description: 'Optional OpenAI-compatible endpoint for this provider.',
    example: 'https://api.openai.com/v1',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  baseUrl?: string;
}
