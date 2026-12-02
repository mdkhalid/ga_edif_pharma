import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * CSV text rather than multipart.
 *
 * Multipart would mean enabling the upload parser this platform has carefully
 * not needed yet, for a body that is a few hundred kilobytes of text. JSON also
 * keeps the idempotency and validation pipeline identical to every other write.
 */
export class ImportProductsDto {
  @ApiProperty({
    description:
      'CSV text. Required columns: name, schedule, price. Optional: strength, ' +
      'packSize, packUnit, hsnCode, gstRate, compositionKey, saltAliases (pipe-separated).',
  })
  @IsString()
  @MaxLength(300_000)
  csv!: string;

  /** Validate only; write nothing. */
  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
