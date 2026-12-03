import { Module } from '@nestjs/common';

import { OrdersModule } from '../orders';
import { ShipmentsController } from './api/shipments.controller';
import { ShipmentAdminService } from './application/shipment-admin.service';
import { ShipmentQueryService } from './application/shipment-query.service';

/**
 * Logistics module (B2).
 *
 * The viewer is joined by shipment-lifecycle writes, which propagate the
 * order's status through `OrdersModule` in the same transaction. Stock movement
 * remains a separate slice: a shipment carries no line quantities.
 */
@Module({
  imports: [OrdersModule],
  controllers: [ShipmentsController],
  providers: [ShipmentQueryService, ShipmentAdminService],
})
export class LogisticsModule {}
