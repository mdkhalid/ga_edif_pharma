import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@medichain/shared-types';

export class AssignSupportTicketDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  assigneeId!: string;
}

export class CreateSupportTicketDto {
  @ApiProperty({ type: String, example: 'Short delivery on order #1234' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  subject!: string;

  @ApiPropertyOptional({ type: String, enum: SupportTicketCategory })
  @IsOptional()
  @IsIn(Object.values(SupportTicketCategory))
  category?: string;

  @ApiPropertyOptional({ type: String, enum: SupportTicketPriority })
  @IsOptional()
  @IsIn(Object.values(SupportTicketPriority))
  priority?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ type: String, example: 'Two strips were missing from the box.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}

export class PostSupportMessageDto {
  @ApiProperty({ type: String, example: 'The batch number is on the outer box.' })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;

  /** Staff-only note. Ignored on the buyer routes. */
  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @IsBoolean()
  internal?: boolean;
}

export class ListMySupportTicketsQuery {
  @ApiPropertyOptional({ type: String, enum: SupportTicketStatus })
  @IsOptional()
  @IsIn(Object.values(SupportTicketStatus))
  status?: string;

  /**
   * Query params arrive as strings. Without `@Type(() => Number)` the value
   * reaches `@IsInt()` as `"100"` and every request that paginates is rejected
   * with a 400 — which is how the buyer support screen came to show "Could not
   * load your tickets". The staff query DTO already coerces; this one did not.
   */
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

export class ChangeSupportTicketStatusDto {
  @ApiProperty({ type: String, enum: SupportTicketStatus })
  @IsIn(Object.values(SupportTicketStatus))
  status!: string;

  /** Optional free-text reason stored on the audit row. */
  @ApiPropertyOptional({ type: String, example: 'Waiting on the buyer to confirm the batch' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
