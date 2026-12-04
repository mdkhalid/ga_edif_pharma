import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import { ShipmentStatus } from '@medichain/shared-types';

export class ListShipmentsQuery {
  @ApiPropertyOptional({ type: String, enum: ShipmentStatus })
  @IsOptional()
  @IsIn(Object.values(ShipmentStatus))
  status?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  organisationId?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /** Case-insensitive substring of the tracking number. */
  @ApiPropertyOptional({ type: String, example: 'AWB123456' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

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

/**
 * Buyer-side query (Phase 3).
 *
 * Deliberately has no `organisationId`: the buyer route takes that from the
 * authenticated principal, so no query string can widen the scope. The shared
 * decorator/extension layers then filter the tenant as usual.
 */
export class ListMyShipmentsQuery {
  @ApiPropertyOptional({ type: String, enum: ShipmentStatus })
  @IsOptional()
  @IsIn(Object.values(ShipmentStatus))
  status?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /** Case-insensitive substring of the tracking number. */
  @ApiPropertyOptional({ type: String, example: 'AWB123456' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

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
