import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

import { Capability } from '@medichain/shared-types';

/**
 * Body for granting a capability to a role.
 *
 * `IsIn` against the shared `Capability` map is the boundary check: an unknown
 * string is rejected as a 400 rather than inserted, where it would grant nothing
 * and fail silently at the next authorisation check.
 */
export class GrantCapabilityDto {
  @ApiProperty({ type: String, example: 'report:read' })
  @IsString()
  @IsIn(Object.values(Capability))
  capability!: string;
}
