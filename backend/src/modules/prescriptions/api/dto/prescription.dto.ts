import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

import type { VerificationDecision } from '../../domain/prescription.types';
import { OCR_SUPPORTED_MIME_TYPES } from '../../domain/prescription-ocr.types';

export class CreatePrescriptionDto {
  @ApiProperty({ example: 'org-uuid' })
  @IsUUID()
  organisationId!: string;

  // Explicit `type` and `nullable` matter: an @ApiPropertyOptional with only an
  // example emits a schema with no type, and openapi-typescript turns that into
  // `Record<string, never>` — a typed client that cannot send a string here.
  @ApiPropertyOptional({ type: String, nullable: true, example: 'John Doe' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  patientRef?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Dr. Smith' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  doctorName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'RX-12345' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-01-01T00:00:00Z' })
  @IsOptional()
  @IsString()
  validFrom?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-12-31T23:59:59Z' })
  @IsOptional()
  @IsString()
  validTo?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 's3://bucket/key' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  attachmentKey?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'image/jpeg' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  attachmentMimeType?: string | null;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  maxDispensings?: number;
}

export class VerifyPrescriptionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsEnum(['APPROVE', 'REJECT'])
  decision!: VerificationDecision;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Illegible handwriting' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}

export class ExtractPrescriptionOcrDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Base64-encoded image bytes (a data: URL prefix is also accepted)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  documentBase64?: string;

  @ApiPropertyOptional({
    type: String,
    description: 'HTTPS URL the AI provider can fetch; use instead of documentBase64',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  documentUrl?: string;

  @ApiPropertyOptional({ enum: [...OCR_SUPPORTED_MIME_TYPES], example: 'image/jpeg' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mimeType?: string;
}

export class ListPrescriptionsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  organisationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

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
