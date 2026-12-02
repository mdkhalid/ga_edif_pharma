import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type SupportThread,
  type SupportTicketPage,
  type SupportTicketStatus,
  type SupportTicketSummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { ForbiddenError } from '../../../common/exceptions/domain.exception';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { SupportConversationService } from '../application/support-conversation.service';
import { SupportTicketAdminService } from '../application/support-ticket-admin.service';
import { SupportTicketQueryService } from '../application/support-ticket-query.service';
import { ListSupportTicketsQuery } from './dto/support-ticket.dto';
import {
  AssignSupportTicketDto,
  ChangeSupportTicketStatusDto,
  CreateSupportTicketDto,
  ListMySupportTicketsQuery,
  PostSupportMessageDto,
} from './dto/support-ticket-write.dto';

/**
 * Support tickets.
 *
 * Three surfaces share one resource:
 *
 *   - `/mine*` is the buyer: any authenticated user with an organisation raises
 *     and reads their own organisation's tickets. Internal notes never appear.
 *   - `/support/tickets` (GET) and the status/assign routes are staff, behind
 *     `support:manage`.
 *   - `/:id` and `/:id/messages` are the staff thread.
 *
 * The buyer routes are authenticated but not capability-gated on purpose: raising
 * a support ticket is not a back-office permission, and the organisation on every
 * query comes from the principal, never from the request body.
 */
@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
export class SupportTicketsController {
  constructor(
    private readonly tickets: SupportTicketQueryService,
    private readonly admin: SupportTicketAdminService,
    private readonly conversation: SupportConversationService,
  ) {}

  @Get()
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'List support tickets for the current tenant (staff)' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListSupportTicketsQuery,
  ): Promise<SupportTicketPage> {
    return this.tickets.list(tenantId, query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Raise a support ticket as the caller organisation' })
  async raise(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: CreateSupportTicketDto,
  ): Promise<{ data: SupportTicketSummary }> {
    return {
      data: await this.conversation.raise(
        tenantId,
        this.requireOrganisation(principal),
        principal.userId,
        dto,
      ),
    };
  }

  @Get('mine')
  @ApiOperation({ summary: 'List the caller organisation tickets' })
  async listMine(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListMySupportTicketsQuery,
  ): Promise<SupportTicketPage> {
    return this.conversation.listMine(
      tenantId,
      this.requireOrganisation(principal),
      query,
    );
  }

  @Get('mine/:id')
  @ApiOperation({ summary: 'Read a ticket thread as the buyer (no internal notes)' })
  async buyerThread(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: SupportThread }> {
    return {
      data: await this.conversation.buyerThread(
        tenantId,
        this.requireOrganisation(principal),
        id,
      ),
    };
  }

  @Post('mine/:id/messages')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply to a ticket as the buyer' })
  async buyerReply(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: PostSupportMessageDto,
  ): Promise<{ data: SupportThread }> {
    return {
      data: await this.conversation.addBuyerMessage(
        tenantId,
        this.requireOrganisation(principal),
        id,
        principal.userId,
        dto,
      ),
    };
  }

  @Get(':id')
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'Read a ticket thread including internal notes (staff)' })
  async staffThread(
    @CurrentTenant() tenantId: string,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: SupportThread }> {
    return { data: await this.conversation.staffThread(tenantId, id) };
  }

  @Post(':id/messages')
  @RequireCapability(Capability.SUPPORT_MANAGE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply to a ticket as staff, optionally as an internal note' })
  async staffReply(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: PostSupportMessageDto,
  ): Promise<{ data: SupportThread }> {
    return {
      data: await this.conversation.addStaffMessage(tenantId, id, principal.userId, dto),
    };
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

  private requireOrganisation(principal: AuthenticatedPrincipal): string {
    if (!principal.organisationId) {
      throw new ForbiddenError('Support tickets are raised by a buying organisation.');
    }
    return principal.organisationId;
  }
}
