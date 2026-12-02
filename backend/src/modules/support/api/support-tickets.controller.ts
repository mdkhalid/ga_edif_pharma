import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type SupportTicketPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { SupportTicketQueryService } from '../application/support-ticket-query.service';
import { ListSupportTicketsQuery } from './dto/support-ticket.dto';

/**
 * Read-only support-ticket viewer (B2), behind `support:manage`.
 *
 * Raising, assigning, replying and resolving notify a counterparty and are
 * audited writes, so they are not exposed here.
 */
@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
export class SupportTicketsController {
  constructor(private readonly tickets: SupportTicketQueryService) {}

  @Get()
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'List support tickets for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListSupportTicketsQuery,
  ): Promise<SupportTicketPage> {
    return this.tickets.list(tenantId, query);
  }
}
