import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/** Up to four decimal places, matching `numeric(18,4)`. Sent as a string. */
const QUANTITY = /^\d+(\.\d{1,4})?$/;

export class PartialInvoiceLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: String, example: '3', description: 'Decimal string, > 0.' })
  @IsString()
  @Matches(QUANTITY, { message: 'quantity must be a decimal string with up to 4 places' })
  quantity!: string;
}

/**
 * Invoice DTOs. An invoice is always issued against an order — the lines,
 * prices and discounts come from the order, never from the request — so the
 * issue DTO carries only the order and the rounding policy.
 */
export class IssueInvoiceDto {
  @ApiProperty({ example: '3f3c8c4e-9f2a-4b6d-8e1f-2a3b4c5d6e7f' })
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  roundToWholeRupee?: boolean;

  /**
   * Invoice only these quantities, instead of the whole order.
   *
   * Omitted, the invoice covers the whole order (the original behaviour).
   * Supplied, it is a partial invoice: the lines must be on the order, the
   * quantities may not exceed what earlier live invoices left uninvoiced, and
   * the invoice's taxable total is allocated so that the order's invoices
   * always sum to the order's taxable value.
   */
  @ApiPropertyOptional({ type: [PartialInvoiceLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PartialInvoiceLineDto)
  lines?: PartialInvoiceLineDto[];

  /** Links a partial invoice to the consignment it bills, when there is one. */
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  shipmentId?: string;
}

export class CancelInvoiceDto {
  @ApiPropertyOptional({ example: 'Billed to the wrong GSTIN; re-issuing.', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class ListInvoicesQuery {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({ example: 'ISSUED' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  status?: string;

  @ApiPropertyOptional({ example: '3f3c8c4e-9f2a-4b6d-8e1f-2a3b4c5d6e7f' })
  @IsOptional()
  @IsUUID()
  orderId?: string;
}
