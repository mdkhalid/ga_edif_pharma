import { Injectable } from '@nestjs/common';

import {
  ORDER_TRANSITIONS,
  TERMINAL_ORDER_STATUSES,
  type OrderStatus,
  type ShipmentStatus,
} from '@medichain/shared-types';

import { TransactionClient, UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';

/**
 * Order status implied by the state of an order's shipments (B2).
 *
 * ## The rule, stated once
 *
 * The shipment table carries no line quantities, so it cannot say *what* left
 * the warehouse — only that a shipment exists and where it is. The rule below is
 * therefore shipment-count based and deliberately conservative:
 *
 *   - every live shipment delivered          → the order is `DELIVERED`
 *   - every live shipment failed             → `DELIVERY_FAILED`
 *   - every live shipment has left           → `DISPATCHED`
 *   - some live shipments left, some `CREATED` → `PARTIALLY_DISPATCHED`
 *   - nothing dispatched yet, or a mixed
 *     delivered/failed set                   → no change
 *
 * It never moves an order backwards, never touches a cancelled/rejected/returned
 * order, and never invents an edge the canonical machine does not have: the move
 * is made by walking `ORDER_TRANSITIONS`, one legal hop at a time, and each hop
 * writes its own `order_status_history` row with the acting user. A dispatch
 * from `CONFIRMED` therefore records `CONFIRMED → PROCESSING → DISPATCHED`,
 * because that is what actually happened.
 *
 * ## Why this lives in `orders`
 *
 * The state machine and its history table belong to the orders context. Logistics
 * calls this inside its own transaction, so the shipment write and the order
 * status it implies commit or roll back together — an order cannot be
 * `DISPATCHED` because of a shipment that was then rolled back.
 */
@Injectable()
export class OrderFulfilmentService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
  ) {}

  /**
   * Recomputes the order's fulfilment status from its shipments.
   *
   * Must be called with the caller's transaction client, after the shipment row
   * it is reacting to has been written.
   */
  async propagateFromShipments(
    tx: TransactionClient,
    tenantId: string,
    orderId: string,
    actorId: string,
    reason: string,
  ): Promise<void> {
    // Lock the order before reading its shipments. Two dispatches on two
    // shipments of the same order would otherwise each read the other's
    // shipment pre-commit and both conclude "partially dispatched", leaving a
    // fully-dispatched order stuck in the wrong state.
    const locked = await this.uow.lockById<{ status: string }>(
      tx,
      'customer_order',
      orderId,
      tenantId,
    );
    if (locked === null) return;

    const from = locked.status as OrderStatus;
    if (TERMINAL_ORDER_STATUSES.includes(from)) return;

    const shipments = await tx.shipment.findMany({
      where: { orderId },
      select: { status: true },
    });
    if (shipments.length === 0) return;

    const target = fulfilmentTarget(
      shipments.map((shipment) => shipment.status as ShipmentStatus),
    );
    if (target === null) return;

    const path = transitionPath(from, target);
    if (path === null) return;

    // Postgres `now()` is the transaction start, so every row written here would
    // share a timestamp and the trail's order would be ambiguous. The hops are
    // sequential, so stamp them a millisecond apart and the history reads back in
    // the order they actually happened.
    const base = Date.now();
    for (const [index, hop] of path.entries()) {
      await this.hop(
        tx,
        tenantId,
        orderId,
        hop.from,
        hop.to,
        actorId,
        reason,
        new Date(base + index),
      );
    }
  }

  private async hop(
    tx: TransactionClient,
    tenantId: string,
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    actorId: string,
    reason: string,
    createdAt: Date,
  ): Promise<void> {
    await tx.customerOrder.updateMany({ where: { id: orderId }, data: { status: to } });

    await tx.orderStatusHistory.create({
      data: { tenantId, orderId, fromStatus: from, toStatus: to, actorId, reason, createdAt },
    });

    await this.audit.recordInTransaction(tx, {
      tenantId,
      action: `order.${to.toLowerCase()}`,
      entity: 'CustomerOrder',
      entityId: orderId,
      actorId,
      changes: { status: { from, to } },
      metadata: { source: 'shipment', reason },
    });
  }
}

/**
 * The status the shipment set implies, or `null` for "no change".
 *
 * A cancelled shipment is ignored rather than treated as outstanding: it will
 * never be delivered, and holding the order out of `DISPATCHED` because of it
 * would leave a live order permanently stuck.
 */
export function fulfilmentTarget(statuses: readonly ShipmentStatus[]): OrderStatus | null {
  const live = statuses.filter((status) => status !== 'CANCELLED');
  if (live.length === 0) return null;

  if (live.every((status) => status === 'DELIVERED')) return 'DELIVERED';

  // Every live shipment failed: the order's fulfilment failed too. A mixed set
  // (some delivered, some failed) is not `DELIVERY_FAILED`, because that would
  // understate the part that did arrive; it stays `DISPATCHED` for re-attempt.
  if (live.every((status) => status === 'DELIVERY_FAILED')) return 'DELIVERY_FAILED';
  if (live.some((status) => status === 'DELIVERY_FAILED')) return null;

  const dispatchedLike = (status: ShipmentStatus): boolean =>
    status === 'DISPATCHED' ||
    status === 'IN_TRANSIT' ||
    status === 'OUT_FOR_DELIVERY' ||
    status === 'DELIVERED';

  if (live.every(dispatchedLike)) return 'DISPATCHED';
  if (live.some(dispatchedLike)) return 'PARTIALLY_DISPATCHED';
  return null;
}

/**
 * The shortest legal sequence of hops from `from` to `to`, or `null` if the
 * machine has no path. Breadth-first over `ORDER_TRANSITIONS` so the path is
 * minimal and only ever contains declared edges.
 */
export function transitionPath(
  from: OrderStatus,
  to: OrderStatus,
): readonly { readonly from: OrderStatus; readonly to: OrderStatus }[] | null {
  if (from === to) return [];

  const queue: OrderStatus[] = [from];
  const previous = new Map<OrderStatus, OrderStatus | null>([[from, null]]);

  while (queue.length > 0) {
    const current = queue.shift() as OrderStatus;
    for (const next of ORDER_TRANSITIONS[current] ?? []) {
      if (previous.has(next)) continue;
      previous.set(next, current);
      if (next === to) return reconstruct(previous, to);
      queue.push(next);
    }
  }

  return null;
}

function reconstruct(
  previous: ReadonlyMap<OrderStatus, OrderStatus | null>,
  to: OrderStatus,
): readonly { readonly from: OrderStatus; readonly to: OrderStatus }[] {
  const hops: { readonly from: OrderStatus; readonly to: OrderStatus }[] = [];

  let node: OrderStatus | null = to;
  while (node !== null) {
    const parent: OrderStatus | null | undefined = previous.get(node);
    if (parent === null || parent === undefined) break;
    hops.unshift({ from: parent, to: node });
    node = parent;
  }

  return hops;
}
