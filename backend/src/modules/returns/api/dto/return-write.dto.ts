import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Up to four decimal places, matching `numeric(18,4)`. Sent as a string. */
const QUANTITY = /^\d+(\.\d{1,4})?$/;

export class ApproveReturnDto {
  @ApiPropertyOptional({ type: String, example: 'Within the return window' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RejectReturnDto {
  @ApiProperty({ type: String, example: 'Outside the return window' })
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class RaiseReturnLineDto {
  @ApiProperty({ example: '3f3c8c4e-9f2a-4b6d-8e1f-2a3b4c5d6e7f' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: String, example: '2', description: 'Decimal string, > 0.' })
  @IsString()
  @Matches(QUANTITY, { message: 'quantity must be a decimal string with up to 4 places' })
  quantity!: string;
}

export class RaiseReturnDto {
  @ApiProperty({ example: '3f3c8c4e-9f2a-4b6d-8e1f-2a3b4c5d6e7f' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ type: String, example: 'DAMAGED', maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  reason!: string;

  @ApiPropertyOptional({ type: String, example: 'Two strips crushed in transit.', maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiProperty({ type: [RaiseReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RaiseReturnLineDto)
  lines!: RaiseReturnLineDto[];
}

export class ReceiveLineDto {
  @ApiProperty({ example: '3f3c8c4e-9f2a-4b6d-8e1f-2a3b4c5d6e7f' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: String, example: '3', description: 'Decimal string, >= 0 and <= requested quantity.' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/, { message: 'receive quantity must be a decimal string with up to 4 places' })
  receiveQuantity!: string;
}

export class ReceiveReturnDto {
  @ApiProperty({ example: 'WH-1', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  warehouseId!: string;

  @ApiPropertyOptional({ type: [ReceiveLineDto], description: 'Per-line receive quantities. If omitted, the full line quantity is received.' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  lines?: ReceiveLineDto[];
}

export class CreditNoteReturnDto {
  @ApiPropertyOptional({ example: true, description: 'Defaults to true when omitted.' })
  @IsOptional()
  @IsBoolean()
  roundToWholeRupee?: boolean;
}
