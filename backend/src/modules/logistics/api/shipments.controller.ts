import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type ShipmentPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { ShipmentQueryService } from '../application/shipment-query.service';
import { ListShipmentsQuery } from './dto/shipment.dto';

/**
 * Read-only shipment viewer (B2), behind `logistics:read`.
 *
 * Creating a shipment, dispatching it and recording delivery change stock and
 * order status, so they are an audited write slice and are not exposed here.
 */
@ApiTags('logistics')
@ApiBearerAuth()
@Controller('logistics/shipments')
export class ShipmentsController {
  constructor(private readonly shipments: ShipmentQueryService) {}

  @Get()
  @RequireCapability(Capability.LOGISTICS_READ)
  @ApiOperation({ summary: 'List shipments for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListShipmentsQuery,
  ): Promise<ShipmentPage> {
    return this.shipments.list(tenantId, query);
  }
}
