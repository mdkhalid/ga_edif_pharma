import {
  ORDER_TRANSITIONS,
  type OrderStatus,
  type ShipmentStatus,
} from '@medichain/shared-types';

import type { TransactionClient } from '../../src/database/unit-of-work';
import {
  OrderFulfilmentService,
  fulfilmentTarget,
  transitionPath,
} from '../../src/modules/orders/application/order-fulfilment.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORDER = '44444444-4444-4444-4444-444444444444';
const ACTOR = '55555555-5555-5555-5555-555555555555';

describe('fulfilmentTarget', () => {
  it('does not move the order while nothing has shipped', () => {
    expect(fulfilmentTarget(['CREATED'])).toBeNull();
  });

  it('does not move the order for no shipments or an all-cancelled set', () => {
    expect(fulfilmentTarget([])).toBeNull();
    expect(fulfilmentTarget(['CANCELLED'])).toBeNull();
  });

  it('dispatches the order when every live shipment has left the warehouse', () => {
    expect(fulfilmentTarget(['DISPATCHED'])).toBe('DISPATCHED');
    expect(fulfilmentTarget(['DISPATCHED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'])).toBe(
      'DISPATCHED',
    );
  });

  it('reports a partly-shipped order as PARTIALLY_DISPATCHED', () => {
    expect(fulfilmentTarget(['DISPATCHED', 'CREATED'])).toBe('PARTIALLY_DISPATCHED');
    // A cancelled sibling is ignored, so one shipped + one cancelled is fully out.
    expect(fulfilmentTarget(['DISPATCHED', 'CANCELLED'])).toBe('DISPATCHED');
    // Every live shipment has left, even if one is still in transit.
    expect(fulfilmentTarget(['DELIVERED', 'IN_TRANSIT'])).toBe('DISPATCHED');
  });

  it('delivers the order only when every live shipment has arrived', () => {
    expect(fulfilmentTarget(['DELIVERED'])).toBe('DELIVERED');
    expect(fulfilmentTarget(['DELIVERED', 'CANCELLED'])).toBe('DELIVERED');
  });

  it('fails the order only when every live shipment failed', () => {
    expect(fulfilmentTarget(['DELIVERY_FAILED'])).toBe('DELIVERY_FAILED');
    expect(fulfilmentTarget(['DELIVERY_FAILED', 'CANCELLED'])).toBe('DELIVERY_FAILED');
    // One delivered and one failed is neither failed nor delivered.
    expect(fulfilmentTarget(['DELIVERED', 'DELIVERY_FAILED'])).toBeNull();
  });
});

describe('transitionPath', () => {
  it('returns no hops when the order is already in the target state', () => {
    expect(transitionPath('DISPATCHED', 'DISPATCHED')).toEqual([]);
  });

  it('walks only declared edges of ORDER_TRANSITIONS', () => {
    const path = transitionPath('CONFIRMED', 'DISPATCHED');
    expect(path).toEqual([
      { from: 'CONFIRMED', to: 'PROCESSING' },
      { from: 'PROCESSING', to: 'DISPATCHED' },
    ]);

    for (const hop of path ?? []) {
      expect(ORDER_TRANSITIONS[hop.from]).toContain(hop.to);
    }
  });

  it('returns null when the machine has no path', () => {
    expect(transitionPath('CANCELLED', 'DELIVERED')).toBeNull();
    expect(transitionPath('RETURNED', 'DISPATCHED')).toBeNull();
  });

  it('chooses a shortest path through PARTIALLY_DISPATCHED when that is fewer hops', () => {
    // DELIVERED is reachable from DISPATCHED; PARTIALLY_DISPATCHED only reaches DISPATCHED.
    expect(transitionPath('DISPATCHED', 'DELIVERED')).toEqual([
      { from: 'DISPATCHED', to: 'DELIVERED' },
    ]);
  });
});

describe('OrderFulfilmentService.propagateFromShipments', () => {
  function makeService(options: {
    orderStatus?: string | null;
    shipments?: readonly ShipmentStatus[];
  } = {}) {
    const { orderStatus = 'CONFIRMED', shipments = ['DISPATCHED'] } = options;

    const updateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));
    const createHistory = jest.fn(async (_args: Record<string, unknown>) => ({}));
    const tx = {
      customerOrder: { updateMany },
      orderStatusHistory: { create: createHistory },
      shipment: { findMany: jest.fn(async () => shipments.map((status) => ({ status }))) },
    } as unknown as TransactionClient;

    const lockById = jest.fn(async () =>
      orderStatus === null ? null : { status: orderStatus },
    );
    const recordInTransaction = jest.fn(async () => undefined);

    const uow = { lockById } as unknown as ConstructorParameters<
      typeof OrderFulfilmentService
    >[0];
    const audit = { recordInTransaction } as unknown as ConstructorParameters<
      typeof OrderFulfilmentService
    >[1];

    return {
      service: new OrderFulfilmentService(uow, audit),
      tx,
      updateMany,
      createHistory,
      recordInTransaction,
    };
  }

  it('does nothing when the order is outside the tenant', async () => {
    const { service, tx, updateMany } = makeService({ orderStatus: null });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'dispatched');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('never moves a terminal order', async () => {
    const { service, tx, updateMany } = makeService({
      orderStatus: 'CANCELLED',
      shipments: ['DELIVERED'],
    });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'delivered');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('records one history row and audit row per legal hop', async () => {
    const { service, tx, updateMany, createHistory, recordInTransaction } = makeService({
      orderStatus: 'CONFIRMED',
      shipments: ['DISPATCHED'],
    });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'Shipment dispatched.');

    expect(updateMany.mock.calls.map((call) => (call[0] as { data: { status: string } }).data.status)).toEqual([
      'PROCESSING',
      'DISPATCHED',
    ]);
    const rows = createHistory.mock.calls.map(
      (call) => (call[0] as { data: Record<string, unknown> }).data,
    );
    expect(rows.map((row) => [row['fromStatus'], row['toStatus']])).toEqual([
      ['CONFIRMED', 'PROCESSING'],
      ['PROCESSING', 'DISPATCHED'],
    ]);
    expect(
      rows.every(
        (row) =>
          row['tenantId'] === TENANT &&
          row['orderId'] === ORDER &&
          row['actorId'] === ACTOR &&
          row['reason'] === 'Shipment dispatched.',
      ),
    ).toBe(true);
    // The hops are stamped in order so the trail reads back unambiguously.
    const times = rows.map((row) => (row['createdAt'] as Date).getTime());
    expect(times[1]).toBeGreaterThan(times[0] as number);
    expect(recordInTransaction).toHaveBeenCalledTimes(2);
  });

  it('moves a processing order straight to dispatched in one hop', async () => {
    const { service, tx, updateMany } = makeService({
      orderStatus: 'PROCESSING',
      shipments: ['DISPATCHED'],
    });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'Shipment dispatched.');
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany.mock.calls[0]?.[0]).toEqual({
      where: { id: ORDER },
      data: { status: 'DISPATCHED' },
    });
  });

  it('takes a dispatched order to DELIVERED when its shipments arrive', async () => {
    const { service, tx, updateMany } = makeService({
      orderStatus: 'DISPATCHED',
      shipments: ['DELIVERED'],
    });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'Shipment moved to DELIVERED.');
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: ORDER },
      data: { status: 'DELIVERED' },
    });
  });

  it('does nothing when the shipment set implies no change', async () => {
    const { service, tx, updateMany } = makeService({
      orderStatus: 'PROCESSING',
      shipments: ['CREATED'],
    });

    await service.propagateFromShipments(tx, TENANT, ORDER, ACTOR, 'created');
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('order status propagation keeps a fulfilled order consistent', () => {
  it('never targets a status the machine forbids from the current one', () => {
    for (const from of Object.keys(ORDER_TRANSITIONS) as OrderStatus[]) {
      for (const target of ['PARTIALLY_DISPATCHED', 'DISPATCHED', 'DELIVERED', 'DELIVERY_FAILED'] as const) {
        const path = transitionPath(from, target);
        if (path === null) continue;
        let current: OrderStatus = from;
        for (const hop of path) {
          expect(ORDER_TRANSITIONS[current]).toContain(hop.to);
          current = hop.to;
        }
        expect(current).toBe(target);
      }
    }
  });
});
