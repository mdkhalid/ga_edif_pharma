import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type UserPage,
  type UserSummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { UserAdminService } from '../application/user-admin.service';
import { UserQueryService } from '../application/user-query.service';
import { ListUsersQuery } from './dto/users-roles.dto';

/**
 * User directory and account lifecycle (B2).
 *
 * Reads need `user:read`. Deactivation needs `user:deactivate`; reactivation
 * needs `user:write`, because bringing an account back is an ordinary write
 * rather than a reverse of the deactivation permission. There is still no
 * create/invite route: issuing a credential to someone else is a separate,
 * reviewed flow.
 */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UserQueryService,
    private readonly admin: UserAdminService,
  ) {}

  @Get()
  @RequireCapability(Capability.USER_READ)
  @ApiOperation({ summary: 'List users in the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListUsersQuery,
  ): Promise<UserPage> {
    return this.users.list(tenantId, query);
  }

  @Post(':id/deactivate')
  @RequireCapability(Capability.USER_DEACTIVATE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate an account and revoke its sessions' })
  async deactivate(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: UserSummary }> {
    return { data: await this.admin.deactivate(tenantId, id, principal.userId) };
  }

  @Post(':id/reactivate')
  @RequireCapability(Capability.USER_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a deactivated or suspended account' })
  async reactivate(
    @CurrentTenant() tenantId: string,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: UserSummary }> {
    return { data: await this.admin.reactivate(tenantId, id) };
  }
}
