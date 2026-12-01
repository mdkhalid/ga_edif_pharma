import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type ReturnRequestPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { ReturnQueryService } from '../application/return-query.service';
import { ListReturnsQuery } from './dto/return.dto';

/**
 * Read-only return-request viewer (B2), behind `return:read`.
 *
 * Approving, receiving and crediting a return change stock and money, so they
 * are an audited write slice and are not exposed here.
 */
@ApiTags('returns')
@ApiBearerAuth()
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnQueryService) {}

  @Get()
  @RequireCapability(Capability.RETURN_READ)
  @ApiOperation({ summary: 'List return requests for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListReturnsQuery,
  ): Promise<ReturnRequestPage> {
    return this.returns.list(tenantId, query);
  }
}
