import { Module } from '@nestjs/common';

import { ShipmentsController } from './api/shipments.controller';
import { ShipmentAdminService } from './application/shipment-admin.service';
import { ShipmentQueryService } from './application/shipment-query.service';

/**
 * Logistics module (B2).
 *
 * The viewer is joined by shipment-lifecycle writes. Order-status and stock
 * propagation remain a separate slice.
 */
@Module({
  controllers: [ShipmentsController],
  providers: [ShipmentQueryService, ShipmentAdminService],
})
export class LogisticsModule {}
