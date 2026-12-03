import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../database/database.module';
import { AuditModule } from '../audit';
import { NotificationsModule } from '../notifications';
import { OutboxModule } from '../outbox';
import { PrescriptionsModule } from '../prescriptions';
import { OrderController } from './api/order.controller';
import { OrderFulfilmentService } from './application/order-fulfilment.service';
import { OrderService } from './application/order.service';

/**
 * Orders bounded context. Reached through `./index`, never by deep import.
 *
 * `OrderFulfilmentService` is exported so logistics can move the order status
 * from a shipment write inside its own transaction.
 */
@Module({
  imports: [DatabaseModule, AuditModule, NotificationsModule, OutboxModule, PrescriptionsModule],
  controllers: [OrderController],
  providers: [OrderService, OrderFulfilmentService],
  exports: [OrderService, OrderFulfilmentService],
})
export class OrdersModule {}
