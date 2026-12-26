import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class ListStockQuery {
  @ApiPropertyOptional({ description: 'Only rows for this product' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Only rows in this warehouse' })
  @IsOptional()
  @IsString()
  warehouseId?: string;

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
}
export class UpsertStockDto {
  @ApiProperty({ description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ description: 'Warehouse identifier', example: 'WH-MUM-01' })
  @IsString()
  @MaxLength(100)
  warehouseId!: string;

  @ApiProperty({ description: 'Available quantity to set (decimal string or number)', example: '100' })
  @IsNumberString()
  quantity!: string;

  @ApiPropertyOptional({ description: 'Batch id' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  batchId?: string;

  @ApiPropertyOptional({ description: 'Expiry date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}
