import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type ShipmentPage,
  type ShipmentStatus,
  type ShipmentSummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { ShipmentAdminService } from '../application/shipment-admin.service';
import { ShipmentQueryService } from '../application/shipment-query.service';
import { ListMyShipmentsQuery, ListShipmentsQuery } from './dto/shipment.dto';
import {
  ChangeShipmentStatusDto,
  CreateShipmentDto,
  DispatchShipmentDto,
  RecordPodDto,
} from './dto/shipment-write.dto';

/**
 * Shipments, behind `logistics:read` for reads and `logistics:write` for writes.
 *
 * Dispatch and delivery propagate the order's status inside the same
 * transaction (see `OrderFulfilmentService`), and dispatch moves stock through
 * the shipment's lines. The e-way bill and proof-of-delivery routes record one
 * document each per consignment; both are idempotent.
 */
@ApiTags('logistics')
@ApiBearerAuth()
@Controller('logistics/shipments')
export class ShipmentsController {
  constructor(
    private readonly shipments: ShipmentQueryService,
    private readonly admin: ShipmentAdminService,
  ) {}

  @Get()
  @RequireCapability(Capability.LOGISTICS_READ)
  @ApiOperation({ summary: 'List shipments for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListShipmentsQuery,
  ): Promise<ShipmentPage> {
    return this.shipments.list(tenantId, query);
  }

  @Get('mine')
  @RequireCapability(Capability.LOGISTICS_READ)
  @ApiOperation({
    summary: 'List shipments for the caller’s own organisation',
    description:
      'The organisation comes from the authenticated principal; the query cannot widen it. ' +
      'Staff use the tenant-wide list instead.',
  })
  async mine(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListMyShipmentsQuery,
  ): Promise<ShipmentPage> {
    // Fail closed: a principal with no organisation gets an id that cannot
    // exist, so it sees an empty page rather than the whole tenant.
    const organisationId = principal.organisationId ?? '00000000-0000-0000-0000-000000000000';
    return this.shipments.listMine(tenantId, organisationId, query);
  }

  @Post()
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a shipment against a confirmed order' })
  async create(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateShipmentDto,
  ): Promise<{ data: ShipmentSummary }> {
    return { data: await this.admin.create(tenantId, dto) };
  }

  @Post(':id/dispatch')
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record dispatch details and mark the shipment dispatched' })
  async dispatch(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: DispatchShipmentDto,
  ): Promise<{ data: ShipmentSummary }> {
    return { data: await this.admin.dispatch(tenantId, id, dto, principal.userId) };
  }

  @Post(':id/status')
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move a shipment to another status' })
  async changeStatus(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: ChangeShipmentStatusDto,
  ): Promise<{ data: ShipmentSummary }> {
    return {
      data: await this.admin.changeStatus(
        tenantId,
        id,
        dto.status as ShipmentStatus,
        dto.failureReason,
        dto.note,
        principal.userId,
      ),
    };
  }

  @Post(':id/eway-bill')
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Generate the consignment's e-way bill number and validity window",
    description:
      'One document per shipment: a repeat call returns the first number ' +
      'instead of minting another. The window is one day from dispatch.',
  })
  async generateEwayBill(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: ShipmentSummary }> {
    return { data: await this.admin.generateEwayBill(tenantId, id, principal.userId) };
  }

  @Post(':id/pod')
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record proof of delivery on a delivered consignment',
    description:
      'Requires DELIVERED. The capture is idempotent: a repeat call returns ' +
      'the signed document rather than overwriting it.',
  })
  async recordPod(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: RecordPodDto,
  ): Promise<{ data: ShipmentSummary }> {
    return { data: await this.admin.recordPod(tenantId, id, dto, principal.userId) };
  }
}
