import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { ShipmentStatus } from '@medichain/shared-types';

export class CreateShipmentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional({ type: String, example: 'BlueDart' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  transporterName?: string;

  @ApiPropertyOptional({ type: String, example: 'AWB123456' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  expectedDeliveryAt?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class DispatchShipmentDto {
  @ApiPropertyOptional({ type: String, example: 'BlueDart' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  transporterName?: string;

  @ApiPropertyOptional({ type: String, example: 'AWB123456' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  expectedDeliveryAt?: string;
}

export class ChangeShipmentStatusDto {
  @ApiProperty({ type: String, enum: ShipmentStatus })
  @IsIn(Object.values(ShipmentStatus))
  status!: string;

  /** Required when moving to DELIVERY_FAILED. */
  @ApiPropertyOptional({ type: String, example: 'Buyer refused the delivery' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  failureReason?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
