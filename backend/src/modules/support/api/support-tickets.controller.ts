import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type SupportTicketStatus,
  type SupportTicketPage,
  type SupportTicketSummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { SupportTicketAdminService } from '../application/support-ticket-admin.service';
import { SupportTicketQueryService } from '../application/support-ticket-query.service';
import { ListSupportTicketsQuery } from './dto/support-ticket.dto';
import {
  AssignSupportTicketDto,
  ChangeSupportTicketStatusDto,
} from './dto/support-ticket-write.dto';

/**
 * Support tickets, behind `support:manage`.
 *
 * The reads are the B2 viewer. The writes are assignment and status movement,
 * both audited. Raising a ticket from the buyer side and replying in a thread
 * are a separate, buyer-facing surface and are not exposed here.
 */
@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
export class SupportTicketsController {
  constructor(
    private readonly tickets: SupportTicketQueryService,
    private readonly admin: SupportTicketAdminService,
  ) {}

  @Get()
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'List support tickets for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListSupportTicketsQuery,
  ): Promise<SupportTicketPage> {
    return this.tickets.list(tenantId, query);
  }

  @Post(':id/assign')
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign a ticket to an active staff user' })
  async assign(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: AssignSupportTicketDto,
  ): Promise<{ data: SupportTicketSummary }> {
    return { data: await this.admin.assign(tenantId, id, dto.assigneeId, principal.userId) };
  }

  @Post(':id/status')
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move a ticket to another status' })
  async changeStatus(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: ChangeSupportTicketStatusDto,
  ): Promise<{ data: SupportTicketSummary }> {
    return {
      data: await this.admin.changeStatus(
        tenantId,
        id,
        dto.status as SupportTicketStatus,
        dto.note,
        principal.userId,
      ),
    };
  }
}
