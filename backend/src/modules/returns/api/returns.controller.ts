import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type ReturnRequestPage,
  type ReturnRequestSummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { ReturnAdminService } from '../application/return-admin.service';
import { ReturnQueryService } from '../application/return-query.service';
import { ListReturnsQuery } from './dto/return.dto';
import { ApproveReturnDto, RejectReturnDto } from './dto/return-write.dto';

/**
 * Return requests, behind `return:read` for reads and `return:approve` for
 * decisions.
 *
 * Receiving the goods and crediting the buyer are not exposed: they change stock
 * and money and need a line-level return model that this table does not carry.
 */
@ApiTags('returns')
@ApiBearerAuth()
@Controller('returns')
export class ReturnsController {
  constructor(
    private readonly returns: ReturnQueryService,
    private readonly admin: ReturnAdminService,
  ) {}

  @Get()
  @RequireCapability(Capability.RETURN_READ)
  @ApiOperation({ summary: 'List return requests for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListReturnsQuery,
  ): Promise<ReturnRequestPage> {
    return this.returns.list(tenantId, query);
  }

  @Post(':id/approve')
  @RequireCapability(Capability.RETURN_APPROVE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending return request' })
  async approve(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: ApproveReturnDto,
  ): Promise<{ data: ReturnRequestSummary }> {
    return { data: await this.admin.approve(tenantId, id, dto.reason, principal.userId) };
  }

  @Post(':id/reject')
  @RequireCapability(Capability.RETURN_APPROVE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending return request with a reason' })
  async reject(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: RejectReturnDto,
  ): Promise<{ data: ReturnRequestSummary }> {
    return { data: await this.admin.reject(tenantId, id, dto.reason, principal.userId) };
  }
}
