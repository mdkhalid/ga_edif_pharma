import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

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
