import { randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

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
import { canGenerateEwayBill, ewayBillValidUntil, generateEwayBillNumber } from '../domain/eway-bill';
import type {
  CreateShipmentDto,
  DispatchShipmentDto,
  RecordPodDto,
} from '../api/dto/shipment-write.dto';
import { ShipmentQueryService } from './shipment-query.service';

/**
 * Shipment writes for the back office (B2).
 *
 * ## Stock moves on dispatch, and only once
 *
 * A shipment carries lines (`shipment_line`) because the header cannot say what
 * left the warehouse. Moving a shipment out of `CREATED` into `DISPATCHED`
 * decrements `warehouse_stock` for each line under a row lock and appends a
 * `SALE` entry to `stock_ledger_entry` in the same transaction. Consuming stock
 * is keyed on that transition, so a re-dispatch after `DELIVERY_FAILED` cannot
 * decrement a second time.
 *
 * ## Why `changeStatus` refuses CREATED → DISPATCHED
 *
 * The dispatch route is the one that carries the warehouse the goods left from.
 * Allowing the generic status route to make that move would leave the warehouse
 * unset and the stock untouched, which is exactly the silent divergence this
 * slice exists to prevent.
 *
 * ## Why the line cap counts previous shipments
 *
 * Partial dispatch is allowed, so the sum of a product's lines across the
 * order's live (non-cancelled) shipments may never exceed the ordered quantity.
 * The check runs inside the transaction that writes the new lines.
 *
 * ## Order status
 *
 * Dispatch and delivery propagate the order status through
 * `OrderFulfilmentService`, in this transaction, under an order row lock.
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
        select: {
          id: true,
          organisationId: true,
          status: true,
          orderItems: { select: { productId: true, quantity: true } },
        },
      });
      if (order === null) throw new NotFoundError('Order not found.');

      if (!ShipmentAdminService.SHIPPABLE.includes(order.status)) {
        throw new BusinessRuleViolationError(
          `A shipment cannot be created from an order in ${order.status}. ` +
            'The order must be confirmed or in processing.',
        );
      }

      const lines = await resolveLines(tx, tenantId, order.id, order.orderItems, dto.lines);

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
          lines: { create: lines.map(({ productId, lineNo, quantity }) => ({ tenantId, productId, lineNo, quantity })) },
        },
        select: { id: true, shipmentNo: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'shipment.created',
        entity: 'Shipment',
        entityId: created.id,
        metadata: {
          orderId: order.id,
          shipmentNo: created.shipmentNo,
          lineCount: lines.length,
        },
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

      const warehouseId = dto.warehouseId?.trim() ?? '';
      const lines = await tx.shipmentLine.findMany({
        where: { shipmentId },
        select: { productId: true, quantity: true },
        orderBy: { lineNo: 'asc' },
      });

      if (lines.length > 0) {
        if (warehouseId === '') {
          throw new ValidationFailedError(
            'A shipment with lines needs the warehouse it is dispatched from.',
          );
        }
        if (locked.order_id !== null) {
          const order = await tx.customerOrder.findFirst({
            where: { id: locked.order_id },
            select: { status: true },
          });
          if (order?.status === 'CANCELLED') {
            throw new BusinessRuleViolationError(
              'A cancelled order cannot have its goods dispatched.',
            );
          }
        }

        for (const line of lines) {
          await consumeLine(tx, this.uow, tenantId, shipmentId, warehouseId, line, actorId);
        }
      }

      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
          ...(warehouseId === '' ? {} : { warehouseId }),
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
        metadata: {
          lineCount: lines.length,
          ...(warehouseId === '' ? {} : { warehouseId }),
        },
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

      // The dispatch route is the only path out of CREATED: it carries the
      // warehouse and consumes stock. Re-dispatch after a failed delivery is
      // fine — that stock left long ago and must not move again.
      if (locked.status === 'CREATED' && status === 'DISPATCHED') {
        throw new BusinessRuleViolationError(
          'Use POST /logistics/shipments/:id/dispatch to dispatch a created shipment.',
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
          ...(status === 'DELIVERED' ? { deliveredAt: now, failureReason: null } : {}),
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

  /**
   * Generates the consignment's e-way bill (Phase 3, criterion 1).
   *
   * ## Why idempotent
   *
   * An EWB number is a legal identity for the movement of goods: two numbers
   * for one consignment is exactly the paperwork divergence this phase exists
   * to prevent. So a second call does not mint a second number — it returns the
   * first document, the way an invoice re-issue does.
   *
   * ## Why the validity window is one flat day
   *
   * The NIC portal computes validity from the goods' distance (one day per
   * 200 km). Nothing on a shipment measures distance, so the rule's floor —
   * one day — is what is recorded, in `domain/eway-bill.ts`, rather than a
   * window invented from nothing.
   */
  async generateEwayBill(tenantId: string, shipmentId: string, actorId: string): Promise<ShipmentSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{
        status: ShipmentStatus;
        dispatched_at: Date | null;
        ewb_number: string | null;
        ewb_generated_at: Date | null;
        ewb_valid_until: Date | null;
      }>(
        tx,
        'shipment',
        shipmentId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Shipment not found.');

      // Replay: the document already exists, so the answer is it.
      if (
        locked.ewb_number !== null &&
        locked.ewb_generated_at !== null &&
        locked.ewb_valid_until !== null
      ) {
        return;
      }

      if (!canGenerateEwayBill(locked.status)) {
        throw new BusinessRuleViolationError(
          `An e-way bill cannot be generated for a shipment in ${locked.status}. ` +
            'The consignment must have been dispatched.',
        );
      }
      if (locked.dispatched_at === null) {
        // Defensive: the status machine cannot reach DISPATCHED without a
        // dispatch timestamp, but the validity window is computed from it, so
        // a null here must fail loudly rather than write a bogus date.
        throw new ConflictError('A dispatched shipment must carry its dispatch time.');
      }

      const now = new Date();
      const ewbNumber = generateEwayBillNumber();
      const validUntil = ewayBillValidUntil(locked.dispatched_at);
      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          ewbNumber,
          ewbGeneratedAt: now,
          ewbValidUntil: validUntil,
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        actorId,
        action: 'shipment.eway_bill_generated',
        entity: 'Shipment',
        entityId: shipmentId,
        metadata: {
          ewbNumber,
          ewbValidUntil: validUntil.toISOString(),
        },
      });
    });

    return this.shipments.getById(tenantId, shipmentId);
  }

  /**
   * Records proof of delivery on a consignment already DELIVERED.
   *
   * Idempotent like the e-way bill: the signed POD is evidence, and evidence is
   * not overwritten by a retry. A second call returns the recorded document.
   */
  async recordPod(
    tenantId: string,
    shipmentId: string,
    dto: RecordPodDto,
    actorId: string,
  ): Promise<ShipmentSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{
        status: ShipmentStatus;
        pod_received_by: string | null;
        pod_signed_at: Date | null;
      }>(
        tx,
        'shipment',
        shipmentId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Shipment not found.');

      // Replay: the POD is already signed, so the answer is it.
      if (locked.pod_received_by !== null && locked.pod_signed_at !== null) {
        return;
      }

      if (locked.status !== 'DELIVERED') {
        throw new BusinessRuleViolationError(
          `Proof of delivery cannot be recorded for a shipment in ${locked.status}. ` +
            'The consignment must be delivered first.',
        );
      }

      const receivedBy = dto.receivedBy.trim();
      const now = new Date();
      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          podReceivedBy: receivedBy,
          podSignedAt: now,
          ...(dto.notes === undefined ? {} : { podNotes: dto.notes.trim() }),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        actorId,
        action: 'shipment.pod_recorded',
        entity: 'Shipment',
        entityId: shipmentId,
        metadata: {
          receivedBy,
          ...(dto.notes === undefined ? {} : { notes: dto.notes.trim() }),
        },
      });

      // The transition itself was already audited by `changeStatus`; this row
      // records the capture, so the audit trail reads dispatch → delivery →
      // POD without a duplicate status hop.
    });

    return this.shipments.getById(tenantId, shipmentId);
  }
}

interface OrderItemRow {
  readonly productId: string;
  readonly quantity: { toString(): string };
}

/**
 * Resolves the consignment's lines.
 *
 * With `requested`, each line is validated against the order and against what
 * earlier live shipments already carry. Without it, the shipment takes the whole
 * remaining quantity of every order line — the common "dispatch everything left"
 * case — so an existing caller that sends no lines still creates a shippable
 * record. A zero remaining quantity is dropped in that case; an explicit zero is
 * a validation error.
 */
async function resolveLines(
  tx: TransactionClient,
  tenantId: string,
  orderId: string,
  orderItems: readonly OrderItemRow[],
  requested: readonly { productId: string; quantity: string }[] | undefined,
): Promise<
  { tenantId: string; productId: string; lineNo: number; quantity: Prisma.Decimal }[]
> {
  const prior = await tx.shipment.findMany({
    where: { orderId, status: { not: 'CANCELLED' } },
    select: { lines: { select: { productId: true, quantity: true } } },
  });

  const shipped = new Map<string, Prisma.Decimal>();
  for (const shipment of prior) {
    for (const line of shipment.lines) {
      shipped.set(
        line.productId,
        (shipped.get(line.productId) ?? new Prisma.Decimal(0)).plus(line.quantity),
      );
    }
  }

  const byProduct = new Map(orderItems.map((item) => [item.productId, item]));
  const remaining = (productId: string): Prisma.Decimal => {
    const item = byProduct.get(productId);
    if (item === undefined) {
      throw new ValidationFailedError('A shipment line refers to a product not on this order.');
    }
    return new Prisma.Decimal(item.quantity.toString()).minus(
      shipped.get(productId) ?? new Prisma.Decimal(0),
    );
  };

  let candidate: { productId: string; quantity: Prisma.Decimal }[];
  if (requested === undefined) {
    candidate = orderItems
      .map((item) => ({ productId: item.productId, quantity: remaining(item.productId) }))
      .filter((line) => line.quantity.greaterThan(0));
    if (candidate.length === 0) {
      throw new BusinessRuleViolationError('Nothing remains to ship for this order.');
    }
  } else {
    candidate = requested.map((line) => ({
      productId: line.productId,
      quantity: new Prisma.Decimal(line.quantity),
    }));
  }

  const seen = new Set<string>();
  return candidate.map((line, index) => {
    if (seen.has(line.productId)) {
      throw new ValidationFailedError('A product may appear only once in a shipment.');
    }
    seen.add(line.productId);

    if (line.quantity.lessThanOrEqualTo(0)) {
      throw new ValidationFailedError('A shipment quantity must be greater than zero.');
    }
    const left = remaining(line.productId);
    if (line.quantity.greaterThan(left)) {
      throw new ValidationFailedError(
        `Only ${left.toString()} of that product can still be shipped on this order.`,
      );
    }

    return {
      tenantId,
      productId: line.productId,
      lineNo: index + 1,
      quantity: line.quantity,
    };
  });
}

/** Decrements one stock row, releases its reservation and appends the ledger row. */
async function consumeLine(
  tx: TransactionClient,
  uow: UnitOfWork,
  tenantId: string,
  shipmentId: string,
  warehouseId: string,
  line: { readonly productId: string; readonly quantity: Prisma.Decimal },
  actorId: string,
): Promise<void> {
  const stock = await tx.warehouseStock.findFirst({
    where: { productId: line.productId, warehouseId },
    select: { id: true },
  });
  if (stock === null) {
    throw new BusinessRuleViolationError(
      `There is no stock of that product in warehouse ${warehouseId}.`,
    );
  }

  const locked = await uow.lockById<{ quantity: string; reserved: string }>(
    tx,
    'warehouse_stock',
    stock.id,
    tenantId,
  );
  if (locked === null) throw new NotFoundError('Warehouse stock row not found.');

  const onHand = new Prisma.Decimal(locked.quantity);
  if (onHand.lessThan(line.quantity)) {
    throw new BusinessRuleViolationError(
      `Only ${onHand.toString()} units are on hand; cannot dispatch ${line.quantity.toString()}.`,
    );
  }

  const reserved = new Prisma.Decimal(locked.reserved);
  const balanceAfter = onHand.minus(line.quantity);
  // The order reserved this quantity at placement, so dispatch consumes both
  // the physical stock and the hold. The clamp keeps a legacy row that was
  // never reserved from going negative.
  const reservedAfter = reserved.minus(line.quantity);
  const nextReserved = reservedAfter.isNegative() ? new Prisma.Decimal(0) : reservedAfter;

  await tx.warehouseStock.updateMany({
    where: { id: stock.id },
    data: { quantity: balanceAfter, reserved: nextReserved },
  });

  await tx.stockLedgerEntry.create({
    data: {
      tenantId,
      productId: line.productId,
      warehouseId,
      movementType: 'SALE',
      quantity: line.quantity,
      balanceAfter,
      referenceType: 'SHIPMENT',
      referenceId: shipmentId,
      actorId,
    },
  });
}

/** `SHP-` plus 8 hex characters. The unique index catches the rare collision. */
function shipmentNumber(): string {
  return `SHP-${randomBytes(4).toString('hex').toUpperCase()}`;
}
