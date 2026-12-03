import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type ReturnRequestDetail,
  type ReturnRequestPage,
  type ReturnRequestSummary,
} from '@medichain/shared-types';

import {
  CurrentTenant,
  CurrentUser,
  Idempotent,
  RequireCapability,
} from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { ReturnAdminService } from '../application/return-admin.service';
import { ReturnQueryService, type ReturnReadScope } from '../application/return-query.service';
import { ReturnWriteService } from '../application/return-write.service';
import { ListReturnsQuery } from './dto/return.dto';
import {
  ApproveReturnDto,
  CreditNoteReturnDto,
  RaiseReturnDto,
  ReceiveReturnDto,
  RejectReturnDto,
} from './dto/return-write.dto';

/**
 * Return requests.
 *
 * Reads are behind `return:read`; raising is `return:write` (the buyer), the
 * decision is `return:approve`, receipt is `return:receive` and the credit note
 * is `credit-note:write`. Staff see the whole tenant; a buyer sees only their
 * own organisation, enforced here rather than by trusting a query parameter.
 *
 * Receipt and crediting are the two writes that change stock and money. Both
 * re-lock the return row and validate the predecessor status, and both are
 * idempotent at the HTTP layer as well.
 */
@ApiTags('returns')
@ApiBearerAuth()
@Controller('returns')
export class ReturnsController {
  constructor(
    private readonly returns: ReturnQueryService,
    private readonly admin: ReturnAdminService,
    private readonly writer: ReturnWriteService,
  ) {}

  @Get()
  @RequireCapability(Capability.RETURN_READ)
  @ApiOperation({ summary: 'List return requests for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListReturnsQuery,
  ): Promise<ReturnRequestPage> {
    return this.returns.list(tenantId, query, this.readScope(principal));
  }

  @Get(':id')
  @RequireCapability(Capability.RETURN_READ)
  @ApiOperation({ summary: 'Get a return request with its lines and credit note' })
  async getById(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: ReturnRequestDetail }> {
    return { data: await this.returns.getDetail(tenantId, id, this.readScope(principal)) };
  }

  @Post()
  @RequireCapability(Capability.RETURN_WRITE)
  @Idempotent()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Raise a return against a delivered order' })
  async raise(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: RaiseReturnDto,
  ): Promise<{ data: ReturnRequestDetail }> {
    return {
      data: await this.writer.raise(
        tenantId,
        principal.organisationId,
        principal.userId,
        dto,
      ),
    };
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

  @Post(':id/receive')
  @RequireCapability(Capability.RETURN_RECEIVE)
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive the approved goods into a warehouse' })
  async receive(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: ReceiveReturnDto,
  ): Promise<{ data: ReturnRequestDetail }> {
    return {
      data: await this.admin.receive(tenantId, id, principal.userId, dto),
    };
  }

  @Post(':id/credit-note')
  @RequireCapability(Capability.CREDIT_NOTE_WRITE)
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue the GST credit note for a received return' })
  async issueCreditNote(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: CreditNoteReturnDto,
  ): Promise<{ data: ReturnRequestDetail }> {
    return {
      data: await this.admin.issueCreditNote(tenantId, id, principal.userId, dto),
    };
  }

  /**
   * Staff read the whole tenant; a buyer reads their own organisation only.
   *
   * Staff is "no organisation, or any capability that acts on another party's
   * return". Crediting counts: finance must read the return before it can issue
   * the note. A principal that is neither scoped by capability nor by an
   * organisation is given an id that cannot exist rather than being left
   * unscoped, so a malformed principal fails closed.
   */
  private readScope(principal: AuthenticatedPrincipal): ReturnReadScope | undefined {
    const staff =
      principal.organisationId === null ||
      principal.capabilities.includes(Capability.RETURN_APPROVE) ||
      principal.capabilities.includes(Capability.RETURN_RECEIVE) ||
      principal.capabilities.includes(Capability.CREDIT_NOTE_WRITE);
    if (staff) return undefined;
    return {
      organisationId: principal.organisationId ?? '00000000-0000-0000-0000-000000000000',
    };
  }
}
