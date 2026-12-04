import { Prisma } from '@prisma/client';

import type { ShipmentSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';
import { ShipmentAdminService } from '../../src/modules/logistics/application/shipment-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const SHIPMENT = '33333333-3333-3333-3333-333333333333';
const ORDER = '44444444-4444-4444-4444-444444444444';
const ORG = '55555555-5555-5555-5555-555555555555';
const ACTOR = '66666666-6666-6666-6666-666666666666';
const PRODUCT = '77777777-7777-7777-7777-777777777777';
const WAREHOUSE = 'WH-1';

const SUMMARY: ShipmentSummary = {
  id: SHIPMENT,
  tenantId: TENANT,
  organisationId: ORG,
  orderId: ORDER,
  shipmentNo: 'SHP-ABCD1234',
  transporterName: 'BlueDart',
  trackingNumber: 'AWB1',
  status: 'CREATED',
  warehouseId: null,
  failureReason: null,
  expectedDeliveryAt: null,
  dispatchedAt: null,
  deliveredAt: null,
  ewbNumber: null,
  ewbGeneratedAt: null,
  ewbValidUntil: null,
  podReceivedBy: null,
  podSignedAt: null,
  podNotes: null,
  notes: null,
  lines: [],
  createdAt: '2026-12-02T09:00:00.000Z',
};

function makeService(options: {
  order?: {
    id: string;
    organisationId: string;
    status: string;
    orderItems?: readonly { productId: string; quantity: { toString(): string } }[];
  } | null;
  locked?: {
    status: string;
    order_id?: string | null;
    dispatched_at?: Date | null;
    ewb_number?: string | null;
    ewb_generated_at?: Date | null;
    ewb_valid_until?: Date | null;
    pod_received_by?: string | null;
    pod_signed_at?: Date | null;
  } | null;
  shipmentLines?: readonly { productId: string; quantity: unknown }[];
  priorShipments?: readonly unknown[];
  stock?: { id: string } | null;
  stockLocked?: { quantity: string; reserved: string } | null;
} = {}) {
  const {
    order = {
      id: ORDER,
      organisationId: ORG,
      status: 'CONFIRMED',
      orderItems: [{ productId: PRODUCT, quantity: new Prisma.Decimal(10) }],
    },
    locked = { status: 'CREATED', order_id: ORDER },
    shipmentLines = [{ productId: PRODUCT, quantity: new Prisma.Decimal(2) }],
    priorShipments = [],
    stock = { id: 'stock-1' },
    stockLocked = { quantity: '20', reserved: '4' },
  } = options;

  const create = jest.fn(async (_args: Record<string, unknown>) => ({
    id: SHIPMENT,
    shipmentNo: 'SHP-ABCD1234',
  }));
  const update = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const findOrder = jest.fn(async () => order);
  const shipmentFindMany = jest.fn(async () => priorShipments);
  const shipmentLineFindMany = jest.fn(async () => shipmentLines);
  const warehouseStockFindFirst = jest.fn(async () => stock);
  const warehouseStockUpdateMany = jest.fn(async (_args: Record<string, unknown>) => ({
    count: 1,
  }));
  const ledgerCreate = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const tx = {
    customerOrder: { findFirst: findOrder },
    shipment: { create, update, findMany: shipmentFindMany },
    shipmentLine: { findMany: shipmentLineFindMany },
    warehouseStock: { findFirst: warehouseStockFindFirst, updateMany: warehouseStockUpdateMany },
    stockLedgerEntry: { create: ledgerCreate },
  };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const resolvedLocked =
    locked === null
      ? null
      : {
          order_id: ORDER,
          dispatched_at: null,
          ewb_number: null,
          ewb_generated_at: null,
          ewb_valid_until: null,
          pod_received_by: null,
          pod_signed_at: null,
          ...locked,
        };
  const lockById = jest.fn(async (_tx: unknown, table: string) =>
    table === 'warehouse_stock' ? stockLocked : resolvedLocked,
  );
  const recordInTransaction = jest.fn(async () => undefined);
  const getById = jest.fn(async () => SUMMARY);

  const propagateFromShipments = jest.fn(async () => undefined);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof ShipmentAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof ShipmentAdminService
  >[1];
  const shipments = { getById } as unknown as ConstructorParameters<
    typeof ShipmentAdminService
  >[2];
  const fulfilment = { propagateFromShipments } as unknown as ConstructorParameters<
    typeof ShipmentAdminService
  >[3];

  return {
    service: new ShipmentAdminService(uow, audit, shipments, fulfilment),
    transaction,
    create,
    update,
    shipmentLineFindMany,
    warehouseStockUpdateMany,
    ledgerCreate,
    recordInTransaction,
    getById,
    propagateFromShipments,
  };
}

describe('ShipmentAdminService — create', () => {
  it('returns not-found for an order outside the tenant', async () => {
    const { service } = makeService({ order: null });

    await expect(service.create(TENANT, { orderId: ORDER })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses an order that is not confirmed or processing', async () => {
    const { service, create } = makeService({
      order: { id: ORDER, organisationId: ORG, status: 'PLACED' },
    });

    await expect(service.create(TENANT, { orderId: ORDER })).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a shipment with a generated number and audits it', async () => {
    const { service, create, recordInTransaction, getById } = makeService();

    const result = await service.create(TENANT, {
      orderId: ORDER,
      transporterName: ' BlueDart ',
      trackingNumber: 'AWB1',
    });

    const data = (create.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      tenantId: TENANT,
      organisationId: ORG,
      orderId: ORDER,
      transporterName: 'BlueDart',
      trackingNumber: 'AWB1',
      status: 'CREATED',
    });
    expect(data.shipmentNo).toMatch(/^SHP-[0-9A-F]{8}$/);
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'shipment.created', entityId: SHIPMENT }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, SHIPMENT);
    expect(result).toBe(SUMMARY);
  });

  it('defaults lines to what remains after earlier live shipments', async () => {
    const { service, create } = makeService({
      priorShipments: [
        { lines: [{ productId: PRODUCT, quantity: new Prisma.Decimal(4) }] },
      ],
    });

    await service.create(TENANT, { orderId: ORDER });

    const lines = (create.mock.calls[0]?.[0] as {
      data: { lines: { create: readonly { tenantId: string; productId: string; quantity: Prisma.Decimal }[] } };
    }).data.lines.create;
    expect(lines).toHaveLength(1);
    expect(lines[0]?.tenantId).toBe(TENANT);
    expect(lines[0]?.productId).toBe(PRODUCT);
    expect(lines[0]?.quantity.toString()).toBe('6');
  });

  it('drops a zero remaining quantity instead of creating an empty line', async () => {
    const { service, create } = makeService({
      order: {
        id: ORDER,
        organisationId: ORG,
        status: 'CONFIRMED',
        orderItems: [
          { productId: PRODUCT, quantity: new Prisma.Decimal(4) },
        ],
      },
      priorShipments: [
        { lines: [{ productId: PRODUCT, quantity: new Prisma.Decimal(4) }] },
      ],
    });

    await expect(service.create(TENANT, { orderId: ORDER })).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses an explicit line above what remains', async () => {
    const { service, create } = makeService();

    await expect(
      service.create(TENANT, {
        orderId: ORDER,
        lines: [{ productId: PRODUCT, quantity: '11' }],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a duplicate product in the lines', async () => {
    const { service } = makeService();

    await expect(
      service.create(TENANT, {
        orderId: ORDER,
        lines: [
          { productId: PRODUCT, quantity: '1' },
          { productId: PRODUCT, quantity: '1' },
        ],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });
});

describe('ShipmentAdminService — dispatch', () => {
  it('returns not-found for a shipment outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.dispatch(TENANT, SHIPMENT, {}, ACTOR)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('refuses to dispatch a shipment that is not CREATED', async () => {
    const { service, update } = makeService({ locked: { status: 'DELIVERED' } });

    await expect(service.dispatch(TENANT, SHIPMENT, {}, ACTOR)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a shipment with lines and no warehouse', async () => {
    const { service, update, warehouseStockUpdateMany } = makeService();

    await expect(service.dispatch(TENANT, SHIPMENT, {}, ACTOR)).rejects.toBeInstanceOf(
      ValidationFailedError,
    );
    expect(update).not.toHaveBeenCalled();
    expect(warehouseStockUpdateMany).not.toHaveBeenCalled();
  });

  it('consumes stock and writes a SALE ledger row per line', async () => {
    const { service, warehouseStockUpdateMany, ledgerCreate } = makeService();

    await service.dispatch(
      TENANT,
      SHIPMENT,
      { warehouseId: WAREHOUSE },
      ACTOR,
    );

    // 20 on hand, 4 reserved, 2 dispatched: quantity 18, reserved 2.
    const stockData = (warehouseStockUpdateMany.mock.calls[0]?.[0] as {
      data: { quantity: Prisma.Decimal; reserved: Prisma.Decimal };
    }).data;
    expect(stockData.quantity.toString()).toBe('18');
    expect(stockData.reserved.toString()).toBe('2');

    expect(ledgerCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: TENANT,
        productId: PRODUCT,
        warehouseId: WAREHOUSE,
        movementType: 'SALE',
        referenceType: 'SHIPMENT',
        referenceId: SHIPMENT,
        actorId: ACTOR,
      }),
    });
    const ledgerData = (ledgerCreate.mock.calls[0]?.[0] as {
      data: { quantity: Prisma.Decimal; balanceAfter: Prisma.Decimal };
    }).data;
    expect(ledgerData.quantity.toString()).toBe('2');
    expect(ledgerData.balanceAfter.toString()).toBe('18');
  });

  it('refuses to dispatch more than the on-hand stock', async () => {
    const { service, warehouseStockUpdateMany } = makeService({
      shipmentLines: [{ productId: PRODUCT, quantity: new Prisma.Decimal(50) }],
    });

    await expect(
      service.dispatch(TENANT, SHIPMENT, { warehouseId: WAREHOUSE }, ACTOR),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
    expect(warehouseStockUpdateMany).not.toHaveBeenCalled();
  });

  it('clamps reserved at zero for a row that was never reserved', async () => {
    const { service, warehouseStockUpdateMany } = makeService({
      stockLocked: { quantity: '20', reserved: '0' },
    });

    await service.dispatch(TENANT, SHIPMENT, { warehouseId: WAREHOUSE }, ACTOR);

    const stockData = (warehouseStockUpdateMany.mock.calls[0]?.[0] as {
      data: { reserved: Prisma.Decimal };
    }).data;
    expect(stockData.reserved.toString()).toBe('0');
  });

  it('dispatches, records tracking details, audits and propagates the order', async () => {
    const { service, update, recordInTransaction, propagateFromShipments } = makeService();

    await service.dispatch(TENANT, SHIPMENT, {
      warehouseId: WAREHOUSE,
      transporterName: 'BlueDart',
      trackingNumber: 'AWB9',
    }, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: SHIPMENT },
      data: {
        status: 'DISPATCHED',
        dispatchedAt: expect.any(Date),
        warehouseId: WAREHOUSE,
        transporterName: 'BlueDart',
        trackingNumber: 'AWB9',
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'shipment.dispatched' }),
    );
    expect(propagateFromShipments).toHaveBeenCalledWith(
      expect.anything(),
      TENANT,
      ORDER,
      ACTOR,
      'Shipment dispatched.',
    );
  });
});

describe('ShipmentAdminService — status', () => {
  it('refuses to dispatch a CREATED shipment through the generic status route', async () => {
    const { service, update } = makeService({ locked: { status: 'CREATED' } });

    await expect(
      service.changeStatus(TENANT, SHIPMENT, 'DISPATCHED', undefined, undefined, ACTOR),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a transition the state machine does not allow', async () => {
    const { service, update } = makeService({ locked: { status: 'CREATED' } });

    await expect(
      service.changeStatus(TENANT, SHIPMENT, 'DELIVERED', undefined, undefined, ACTOR),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
    expect(update).not.toHaveBeenCalled();
  });

  it('requires a reason for a failed delivery', async () => {
    const { service, update } = makeService({ locked: { status: 'DISPATCHED' } });

    await expect(
      service.changeStatus(TENANT, SHIPMENT, 'DELIVERY_FAILED', '  ', undefined, ACTOR),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    expect(update).not.toHaveBeenCalled();
  });

  it('sets deliveredAt, clears any failure reason and propagates the order', async () => {
    const { service, update, recordInTransaction, propagateFromShipments } = makeService({
      locked: { status: 'OUT_FOR_DELIVERY' },
    });

    await service.changeStatus(
      TENANT,
      SHIPMENT,
      'DELIVERED',
      undefined,
      'signed by buyer',
      ACTOR,
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: SHIPMENT },
      data: { status: 'DELIVERED', deliveredAt: expect.any(Date), failureReason: null },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'shipment.status_changed',
        changes: { status: { from: 'OUT_FOR_DELIVERY', to: 'DELIVERED' } },
        metadata: { note: 'signed by buyer' },
      }),
    );
    expect(propagateFromShipments).toHaveBeenCalledWith(
      expect.anything(),
      TENANT,
      ORDER,
      ACTOR,
      'Shipment moved to DELIVERED.',
    );
  });

  it('records the failure reason on a failed delivery', async () => {
    const { service, update, recordInTransaction } = makeService({
      locked: { status: 'DISPATCHED' },
    });

    await service.changeStatus(
      TENANT,
      SHIPMENT,
      'DELIVERY_FAILED',
      'buyer refused',
      undefined,
      ACTOR,
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: SHIPMENT },
      data: { status: 'DELIVERY_FAILED', failureReason: 'buyer refused' },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        metadata: { failureReason: 'buyer refused' },
      }),
    );
  });
});

describe('ShipmentAdminService — e-way bill', () => {
  const DISPATCHED_AT = new Date('2026-12-03T09:00:00.000Z');

  it('returns not-found for a shipment outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.generateEwayBill(TENANT, SHIPMENT, ACTOR)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it.each(['CREATED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED'])(
    'refuses a %s consignment',
    async (status) => {
      const { service, update, recordInTransaction } = makeService({
        locked: { status, dispatched_at: DISPATCHED_AT },
      });

      await expect(service.generateEwayBill(TENANT, SHIPMENT, ACTOR)).rejects.toBeInstanceOf(
        BusinessRuleViolationError,
      );
      expect(update).not.toHaveBeenCalled();
      expect(recordInTransaction).not.toHaveBeenCalled();
    },
  );

  it('refuses a dispatched consignment with no dispatch time', async () => {
    const { service, update } = makeService({ locked: { status: 'DISPATCHED' } });

    await expect(service.generateEwayBill(TENANT, SHIPMENT, ACTOR)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('generates a 12-digit document with a one-day window and audits it', async () => {
    const { service, update, recordInTransaction, getById } = makeService({
      locked: { status: 'DISPATCHED', dispatched_at: DISPATCHED_AT },
    });

    const result = await service.generateEwayBill(TENANT, SHIPMENT, ACTOR);

    const data = (update.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
    expect(data.ewbNumber).toMatch(/^[1-9]\d{11}$/);
    expect(data.ewbGeneratedAt).toBeInstanceOf(Date);
    expect(data.ewbValidUntil).toEqual(new Date('2026-12-04T09:00:00.000Z'));
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'shipment.eway_bill_generated',
        entityId: SHIPMENT,
        metadata: {
          ewbNumber: data.ewbNumber,
          ewbValidUntil: '2026-12-04T09:00:00.000Z',
        },
      }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, SHIPMENT);
    expect(result).toBe(SUMMARY);
  });

  it('replays the first document rather than minting a second', async () => {
    const { service, update, recordInTransaction } = makeService({
      locked: {
        status: 'IN_TRANSIT',
        dispatched_at: DISPATCHED_AT,
        ewb_number: '123456789012',
        ewb_generated_at: DISPATCHED_AT,
        ewb_valid_until: new Date('2026-12-04T09:00:00.000Z'),
      },
    });

    await expect(service.generateEwayBill(TENANT, SHIPMENT, ACTOR)).resolves.toBe(SUMMARY);
    expect(update).not.toHaveBeenCalled();
    expect(recordInTransaction).not.toHaveBeenCalled();
  });
});

describe('ShipmentAdminService — proof of delivery', () => {
  it('returns not-found for a shipment outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(
      service.recordPod(TENANT, SHIPMENT, { receivedBy: 'R. Sharma' }, ACTOR),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each(['CREATED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERY_FAILED'])(
    'refuses a %s consignment',
    async (status) => {
      const { service, update, recordInTransaction } = makeService({ locked: { status } });

      await expect(
        service.recordPod(TENANT, SHIPMENT, { receivedBy: 'R. Sharma' }, ACTOR),
      ).rejects.toBeInstanceOf(BusinessRuleViolationError);
      expect(update).not.toHaveBeenCalled();
      expect(recordInTransaction).not.toHaveBeenCalled();
    },
  );

  it('records the receiver, signature time and notes, and audits the capture', async () => {
    const { service, update, recordInTransaction, getById } = makeService({
      locked: { status: 'DELIVERED' },
    });

    const result = await service.recordPod(
      TENANT,
      SHIPMENT,
      { receivedBy: '  R. Sharma  ', notes: '  Seal intact.  ' },
      ACTOR,
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: SHIPMENT },
      data: {
        podReceivedBy: 'R. Sharma',
        podSignedAt: expect.any(Date),
        podNotes: 'Seal intact.',
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'shipment.pod_recorded',
        entityId: SHIPMENT,
        metadata: { receivedBy: 'R. Sharma', notes: 'Seal intact.' },
      }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, SHIPMENT);
    expect(result).toBe(SUMMARY);
  });

  it('replays the signed POD rather than overwriting it', async () => {
    const { service, update, recordInTransaction } = makeService({
      locked: {
        status: 'DELIVERED',
        pod_received_by: 'R. Sharma',
        pod_signed_at: new Date('2026-12-04T12:00:00.000Z'),
      },
    });

    await expect(
      service.recordPod(TENANT, SHIPMENT, { receivedBy: 'Someone Else' }, ACTOR),
    ).resolves.toBe(SUMMARY);
    expect(update).not.toHaveBeenCalled();
    expect(recordInTransaction).not.toHaveBeenCalled();
  });
});
