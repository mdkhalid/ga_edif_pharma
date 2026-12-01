import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type RolePage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { RoleQueryService } from '../application/role-query.service';
import { ListRolesQuery } from './dto/users-roles.dto';

/**
 * Read-only role directory (B2), including each role's capabilities.
 *
 * No route grants or revokes a capability: that is a write with an immediate
 * authorisation blast radius, and it stays out of this viewer. The API is the
 * authority — the portal hides the tab without the capability, but the guard
 * here refuses the request regardless of what the browser renders.
 */
@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RoleQueryService) {}

  @Get()
  @RequireCapability(Capability.ROLE_READ)
  @ApiOperation({ summary: 'List roles in the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListRolesQuery,
  ): Promise<RolePage> {
    return this.roles.list(tenantId, query);
  }
}
