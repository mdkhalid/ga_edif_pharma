import { Module } from '@nestjs/common';

import { OrdersModule } from '../orders';
import { ShipmentsController } from './api/shipments.controller';
import { ShipmentAdminService } from './application/shipment-admin.service';
import { ShipmentQueryService } from './application/shipment-query.service';

/**
 * Logistics module (B2).
 *
 * Shipment lifecycle writes, which propagate the order's status through
 * `OrdersModule` in the same transaction. Dispatch moves stock from the
 * shipment's lines; e-way bill and POD capture the consignment's paperwork.
 */
@Module({
  imports: [OrdersModule],
  controllers: [ShipmentsController],
  providers: [ShipmentQueryService, ShipmentAdminService],
})
export class LogisticsModule {}
