import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class SimulatePriceLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ type: String, example: '10' })
  @IsString()
  quantity!: string;

  @ApiProperty({ type: String, example: '12.50' })
  @IsString()
  baseUnitPrice!: string;
}

export class SimulatePriceRequestDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  organisationId!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  asOf?: string;

  @ApiProperty({ type: [SimulatePriceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SimulatePriceLineDto)
  lines!: SimulatePriceLineDto[];
}
