import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

/**
 * Optional inclusive date window for the summary report (B2).
 *
 * Both bounds are ISO 8601 so they mean the same thing in every timezone; a
 * naive `YYYY-MM-DD` would be read as midnight UTC or local time depending on
 * the caller. An unbounded window is the default and is stated in the response
 * so a chart never implies "all time" when it was filtered.
 */
export class SummaryReportQuery {
  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
