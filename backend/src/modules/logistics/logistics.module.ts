import { Module } from '@nestjs/common';

import { ShipmentsController } from './api/shipments.controller';
import { ShipmentQueryService } from './application/shipment-query.service';

/**
 * Logistics module (B2).
 *
 * The directory was an empty placeholder until this slice. It now exposes a
 * read-only view of shipments against the new `shipment` table; creation,
 * dispatch and proof-of-delivery writes are a separate, audited slice and are
 * not wired here.
 */
@Module({
  controllers: [ShipmentsController],
  providers: [ShipmentQueryService],
})
export class LogisticsModule {}
