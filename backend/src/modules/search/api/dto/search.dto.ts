import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Salt search query. `q` accepts `Paracetamol + Cetirizine` or
 * `paracetamol,cetirizine`; parsing lives in the salt engine.
 */
export class SearchProductsQuery {
  @ApiProperty({ example: 'Paracetamol + Cetirizine' })
  @IsString()
  @MaxLength(300)
  q!: string;

  @ApiPropertyOptional({ enum: ['OTC', 'H', 'H1', 'X', 'NARCOTIC'] })
  @IsOptional()
  @IsIn(['OTC', 'H', 'H1', 'X', 'NARCOTIC'])
  schedule?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

/**
 * Semantic search body.
 *
 * `q` is free text rather than a salt expression: "something for fever and body
 * ache" is the whole point of the embedding path. `limit` caps the number of
 * hits; `minScore` lets a caller trade recall for precision.
 *
 * This is a request body rather than a query string so the typed api-client can
 * send it as `POST /search/semantic` — free text does not belong in a URL, and
 * the generated client declares the route as POST.
 */
export class SemanticSearchDto {
  @ApiProperty({ example: 'fever and body ache after vaccination' })
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  q!: string;

  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({ example: 0.2, minimum: -1, maximum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-1)
  @Max(1)
  minScore?: number;
}

/** Bounded reindex request. Run it again while `remaining` is non-zero. */
export class ReindexEmbeddingsDto {
  @ApiPropertyOptional({ example: 100, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
