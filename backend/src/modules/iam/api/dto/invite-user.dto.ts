import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Invites a staff account.
 *
 * At least one of `email`/`phone` is enforced by the service: a class-validator
 * cross-field rule would still need the same check in the service, and the
 * service is the only place that can normalise the two values first.
 */
export class InviteUserDto {
  @ApiPropertyOptional({ type: String, example: 'asha@example.test' })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @ApiPropertyOptional({ type: String, example: '+919876543210' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({ type: String, example: 'Asha Rao' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  organisationId?: string;

  @ApiProperty({ type: [String], format: 'uuid', example: ['role-uuid'] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  roleIds!: string[];
}

/** Grants one tenant role to one user. */
export class GrantRoleDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  roleId!: string;
}
