import { randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import {
  OrderStatus,
  canTransitionShipment,
  type ShipmentStatus,
  type ShipmentSummary,
} from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { TransactionClient, UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import { OrderFulfilmentService } from '../../orders';
import type { CreateShipmentDto, DispatchShipmentDto } from '../api/dto/shipment-write.dto';
import { ShipmentQueryService } from './shipment-query.service';

/**
 * Shipment writes for the back office (B2).
 *
 * ## What this slice does and does not touch
 *
 * It records the shipment lifecycle: create against a confirmed order, dispatch
 * it, then move it through tracking to delivered/failed. Dispatch and delivery
 * propagate the order's status (see `OrderFulfilmentService`) inside the same
 * transaction, because an order that says `DISPATCHED` while the shipment that
 * caused it rolled back would be a lie. Stock is still **not** moved here:
 * `shipment` carries no line quantities, so it cannot say *how much* left the
 * warehouse; that is the stock ledger's job in a later slice.
 *
 * ## Why the row is locked
 *
 * Dispatch and a status change racing on one shipment would otherwise both read
 * `CREATED`, and the later write would silently undo the earlier one. The lock
 * serialises them; the loser then fails the transition check or proceeds from
 * the winning state.
 */
@Injectable()
export class ShipmentAdminService {
  /** Order states from which a shipment may be created. */
  private static readonly SHIPPABLE: readonly string[] = [
    OrderStatus.CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.PARTIALLY_DISPATCHED,
  ];

  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly shipments: ShipmentQueryService,
    private readonly fulfilment: OrderFulfilmentService,
  ) {}

  async create(tenantId: string, dto: CreateShipmentDto): Promise<ShipmentSummary> {
    const expectedDeliveryAt =
      dto.expectedDeliveryAt === undefined ? null : new Date(dto.expectedDeliveryAt);

    const shipmentId = await this.uow.transaction(async (tx) => {
      const order = await tx.customerOrder.findFirst({
        where: { id: dto.orderId, tenantId },
        select: { id: true, organisationId: true, status: true },
      });
      if (order === null) throw new NotFoundError('Order not found.');

      if (!ShipmentAdminService.SHIPPABLE.includes(order.status)) {
        throw new BusinessRuleViolationError(
          `A shipment cannot be created from an order in ${order.status}. ` +
            'The order must be confirmed or in processing.',
        );
      }

      const created = await tx.shipment.create({
        data: {
          tenantId,
          organisationId: order.organisationId,
          orderId: order.id,
          shipmentNo: shipmentNumber(),
          transporterName: dto.transporterName?.trim() ?? null,
          trackingNumber: dto.trackingNumber?.trim() ?? null,
          expectedDeliveryAt,
          notes: dto.notes?.trim() ?? null,
          status: 'CREATED',
        },
        select: { id: true, shipmentNo: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'shipment.created',
        entity: 'Shipment',
        entityId: created.id,
        metadata: { orderId: order.id, shipmentNo: created.shipmentNo },
      });

      return created.id;
    });

    return this.shipments.getById(tenantId, shipmentId);
  }

  async dispatch(
    tenantId: string,
    shipmentId: string,
    dto: DispatchShipmentDto,
    actorId: string,
  ): Promise<ShipmentSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: ShipmentStatus; order_id: string | null }>(
        tx,
        'shipment',
        shipmentId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Shipment not found.');
      if (locked.status !== 'CREATED') {
        throw new ConflictError(`A shipment in ${locked.status} cannot be dispatched.`);
      }

      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
          ...(dto.transporterName === undefined
            ? {}
            : { transporterName: dto.transporterName.trim() }),
          ...(dto.trackingNumber === undefined
            ? {}
            : { trackingNumber: dto.trackingNumber.trim() }),
          ...(dto.expectedDeliveryAt === undefined
            ? {}
            : { expectedDeliveryAt: new Date(dto.expectedDeliveryAt) }),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'shipment.dispatched',
        entity: 'Shipment',
        entityId: shipmentId,
        changes: { status: { from: locked.status, to: 'DISPATCHED' } },
      });

      await this.propagate(tx, tenantId, locked.order_id, actorId, 'Shipment dispatched.');
    });

    return this.shipments.getById(tenantId, shipmentId);
  }

  async changeStatus(
    tenantId: string,
    shipmentId: string,
    status: ShipmentStatus,
    failureReason: string | undefined,
    note: string | undefined,
    actorId: string,
  ): Promise<ShipmentSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: ShipmentStatus; order_id: string | null }>(
        tx,
        'shipment',
        shipmentId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Shipment not found.');

      if (!canTransitionShipment(locked.status, status)) {
        throw new BusinessRuleViolationError(
          `A shipment cannot move from ${locked.status} to ${status}.`,
        );
      }

      const reason = failureReason?.trim() ?? '';
      if (status === 'DELIVERY_FAILED' && reason === '') {
        throw new ValidationFailedError('A delivery failure requires a reason.');
      }

      const now = new Date();
      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          status,
          ...(status === 'DISPATCHED' ? { dispatchedAt: now } : {}),
          ...(status === 'DELIVERED'
            ? { deliveredAt: now, failureReason: null }
            : {}),
          ...(status === 'DELIVERY_FAILED' ? { failureReason: reason } : {}),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'shipment.status_changed',
        entity: 'Shipment',
        entityId: shipmentId,
        changes: { status: { from: locked.status, to: status } },
        metadata: {
          ...(note === undefined ? {} : { note }),
          ...(status === 'DELIVERY_FAILED' ? { failureReason: reason } : {}),
        },
      });

      await this.propagate(
        tx,
        tenantId,
        locked.order_id,
        actorId,
        `Shipment moved to ${status}.`,
      );
    });

    return this.shipments.getById(tenantId, shipmentId);
  }

  /**
   * Lets the orders context decide the order status from its shipments.
   *
   * Runs inside the shipment transaction: if the order move fails, the shipment
   * write rolls back with it, so the two can never disagree.
   */
  private async propagate(
    tx: TransactionClient,
    tenantId: string,
    orderId: string | null,
    actorId: string,
    reason: string,
  ): Promise<void> {
    if (orderId === null) return;
    await this.fulfilment.propagateFromShipments(tx, tenantId, orderId, actorId, reason);
  }
}

/** `SHP-` plus 8 hex characters. The unique index catches the rare collision. */
function shipmentNumber(): string {
  return `SHP-${randomBytes(4).toString('hex').toUpperCase()}`;
}
