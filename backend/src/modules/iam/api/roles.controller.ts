import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type RolePage, type RoleSummary } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { RoleAdminService } from '../application/role-admin.service';
import { RoleQueryService } from '../application/role-query.service';
import { GrantCapabilityDto } from './dto/grant-capability.dto';
import { ListRolesQuery } from './dto/users-roles.dto';

/**
 * Role directory and capability grants (B2).
 *
 * Reads need `role:read`; grant and revoke need `role:write`. System roles are
 * refused by the service — the seeded bundles are referenced by code and there
 * is no platform-level recovery UI in this slice.
 */
@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(
    private readonly roles: RoleQueryService,
    private readonly admin: RoleAdminService,
  ) {}

  @Get()
  @RequireCapability(Capability.ROLE_READ)
  @ApiOperation({ summary: 'List roles in the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListRolesQuery,
  ): Promise<RolePage> {
    return this.roles.list(tenantId, query);
  }

  @Post(':id/capabilities')
  @RequireCapability(Capability.ROLE_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Grant a capability to a role' })
  async grantCapability(
    @CurrentTenant() tenantId: string,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: GrantCapabilityDto,
  ): Promise<{ data: RoleSummary }> {
    return { data: await this.admin.grant(tenantId, id, dto.capability) };
  }

  @Delete(':id/capabilities/:capability')
  @RequireCapability(Capability.ROLE_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a capability from a role' })
  async revokeCapability(
    @CurrentTenant() tenantId: string,
    @Param('id', uuidParam('id')) id: string,
    @Param('capability') capability: string,
  ): Promise<{ data: RoleSummary }> {
    return { data: await this.admin.revoke(tenantId, id, capability) };
  }
}
