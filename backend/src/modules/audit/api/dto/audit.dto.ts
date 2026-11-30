import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { AuditOutcome } from '@medichain/shared-types';

/** Filters for the read-only audit viewer. Every optional field has a Swagger
 * type so the generated client receives a usable type rather than `Record<string, never>` (A12). */
export class ListAuditLogQuery {
  /** Case-insensitive substring of the stable machine-readable action. */
  @ApiPropertyOptional({ type: String, example: 'auth.login.failed' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  action?: string;

  @ApiPropertyOptional({ type: String, example: 'Order' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  entity?: string;

  @ApiPropertyOptional({ type: String, enum: AuditOutcome })
  @IsOptional()
  @IsIn(Object.values(AuditOutcome))
  outcome?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ type: String, maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  correlationId?: string;

  @ApiPropertyOptional({ type: Number, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ type: Number, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
