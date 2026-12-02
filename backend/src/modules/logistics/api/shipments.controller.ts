import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type ShipmentPage,
  type ShipmentStatus,
  type ShipmentSummary,
} from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { ShipmentAdminService } from '../application/shipment-admin.service';
import { ShipmentQueryService } from '../application/shipment-query.service';
import { ListShipmentsQuery } from './dto/shipment.dto';
import {
  ChangeShipmentStatusDto,
  CreateShipmentDto,
  DispatchShipmentDto,
} from './dto/shipment-write.dto';

/**
 * Shipments, behind `logistics:read` for reads and `logistics:write` for writes.
 *
 * Writes record the shipment lifecycle only; they do not change the order's
 * status or stock. That propagation needs line-level dispatch quantities and is
 * a separate slice.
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
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: DispatchShipmentDto,
  ): Promise<{ data: ShipmentSummary }> {
    return { data: await this.admin.dispatch(tenantId, id, dto) };
  }

  @Post(':id/status')
  @RequireCapability(Capability.LOGISTICS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move a shipment to another status' })
  async changeStatus(
    @CurrentTenant() tenantId: string,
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
      ),
    };
  }
}
