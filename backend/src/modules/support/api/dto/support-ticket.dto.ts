import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@medichain/shared-types';

export class ListSupportTicketsQuery {
  @ApiPropertyOptional({ type: String, enum: SupportTicketStatus })
  @IsOptional()
  @IsIn(Object.values(SupportTicketStatus))
  status?: string;

  @ApiPropertyOptional({ type: String, enum: SupportTicketPriority })
  @IsOptional()
  @IsIn(Object.values(SupportTicketPriority))
  priority?: string;

  @ApiPropertyOptional({ type: String, enum: SupportTicketCategory })
  @IsOptional()
  @IsIn(Object.values(SupportTicketCategory))
  category?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  organisationId?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  /** Case-insensitive substring of the subject. */
  @ApiPropertyOptional({ type: String, example: 'short delivery' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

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
