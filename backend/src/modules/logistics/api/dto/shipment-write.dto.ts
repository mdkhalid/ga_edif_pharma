import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ShipmentStatus } from '@medichain/shared-types';

/** Up to four decimal places, matching `numeric(18,4)`. Sent as a string. */
const QUANTITY = /^\d+(\.\d{1,4})?$/;

export class ShipmentLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: String, example: '2', description: 'Decimal string, > 0.' })
  @IsString()
  @Matches(QUANTITY, { message: 'quantity must be a decimal string with up to 4 places' })
  quantity!: string;
}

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

  /**
   * What is in this consignment.
   *
   * Required for a shipment that will move stock: without lines a dispatch has
   * nothing to decrement, so it would silently leave the ledger untouched. An
   * empty shipment is still allowed for a header-only record, but dispatching it
   * moves no stock.
   */
  @ApiPropertyOptional({ type: [ShipmentLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ShipmentLineDto)
  lines?: ShipmentLineDto[];
}

export class DispatchShipmentDto {
  /** Required when the shipment has lines: stock leaves this warehouse. */
  @ApiPropertyOptional({ type: String, example: 'WH-1', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  warehouseId?: string;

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

export class RecordPodDto {
  @ApiProperty({ type: String, example: 'R. Sharma', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  receivedBy!: string;

  @ApiPropertyOptional({ type: String, example: 'Two cartons, seal intact.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
