import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { UserStatus } from '@medichain/shared-types';

/**
 * Filters for the read-only users/roles viewer (B2).
 *
 * Every optional field declares a Swagger type. Without it the generated
 * client receives `Record<string, never>` for the query (A12) and no viewer can
 * pass a filter. Note that no secret or lockout field is filterable: the reader
 * exposes identity and status only.
 */
export class ListUsersQuery {
  /** Case-insensitive substring of name, email or phone. */
  @ApiPropertyOptional({ type: String, example: 'Asha' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ type: String, enum: UserStatus })
  @IsOptional()
  @IsIn(Object.values(UserStatus))
  status?: string;

  /** Exact role code, e.g. `PHARMACIST`. */
  @ApiPropertyOptional({ type: String, example: 'PHARMACIST' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  role?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  organisationId?: string;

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

export class ListRolesQuery {
  /** Case-insensitive substring of the role code or display name. */
  @ApiPropertyOptional({ type: String, example: 'manager' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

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
