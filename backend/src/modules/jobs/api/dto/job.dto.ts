import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { OutboxStatus } from '@medichain/shared-types';

/** Filters for the read-only outbox/job viewer. Every optional field has a
 * Swagger type so the generated client can actually send the filter (A12). */
export class ListJobsQuery {
  @ApiPropertyOptional({ type: String, enum: OutboxStatus })
  @IsOptional()
  @IsIn(Object.values(OutboxStatus))
  status?: string;

  /** Case-insensitive substring of the dotted event name. */
  @ApiPropertyOptional({ type: String, example: 'order.placed' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  eventType?: string;

  @ApiPropertyOptional({ type: String, example: 'CustomerOrder' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  aggregateType?: string;

  @ApiPropertyOptional({ type: Number, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ type: Number, example: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
