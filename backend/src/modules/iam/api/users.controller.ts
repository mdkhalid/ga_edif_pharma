import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type UserPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { UserQueryService } from '../application/user-query.service';
import { ListUsersQuery } from './dto/users-roles.dto';

/**
 * Read-only user directory (B2).
 *
 * There are no create, update or deactivate routes here. Those are a separate
 * slice: changing an account's status or role needs audit recording, session
 * revocation and a deliberate recovery story, and should not be smuggled in
 * behind a viewer.
 */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UserQueryService) {}

  @Get()
  @RequireCapability(Capability.USER_READ)
  @ApiOperation({ summary: 'List users in the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListUsersQuery,
  ): Promise<UserPage> {
    return this.users.list(tenantId, query);
  }
}
