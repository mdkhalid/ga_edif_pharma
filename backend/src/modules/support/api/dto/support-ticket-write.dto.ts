import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { SupportTicketStatus } from '@medichain/shared-types';

export class AssignSupportTicketDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  assigneeId!: string;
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
