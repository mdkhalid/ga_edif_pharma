import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { ShipmentAdminService } from '../../src/modules/logistics/application/shipment-admin.service';
import { ShipmentQueryService } from '../../src/modules/logistics/application/shipment-query.service';
import { OrderFulfilmentService } from '../../src/modules/orders/application/order-fulfilment.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Dispatch against a real database.
 *
 * Pins what a mock cannot: the shipment lines, the stock row lock and the
 * `SALE` ledger row commit together with the order-status move, and a second
 * dispatch after a failed delivery does not decrement stock again. The
 * multi-shipment case is the one that needs a real row lock — two dispatches
 * must not both conclude "partially dispatched" or spend the same units.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c2';
const TENANT_CODE = 'SHIP-PROP-SPEC';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const ORDERED = 10;
const ON_HAND = 100;

describe('shipment dispatch: stock and order status (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let shipments: ShipmentAdminService;
  let organisationId: string;
  let productId: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    const uow = new UnitOfWork(prisma);
    const audit = new AuditService(prisma);
    shipments = new ShipmentAdminService(
      uow,
      audit,
      new ShipmentQueryService(prisma),
      new OrderFulfilmentService(uow, audit),
    );

    await dropTenant();
    await prisma.tenant.create({
      data: { id: TENANT_ID, code: TENANT_CODE, name: 'Shipment Dispatch Spec' },
    });
    await asTenantUser(TENANT_ID, async () => {
      const org = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'Shipment Dispatch Buyer',
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      organisationId = org.id;

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Shipment Dispatch Dolo',
          schedule: 'OTC',
          hsnCode: '30049099',
          gstRate: new Prisma.Decimal(12),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });
      productId = product.id;
    });
  });

  afterAll(async () => {
    if (prisma === undefined) return;

    await dropTenant();
    await prisma.$disconnect();
  });

  async function dropTenant(): Promise<void> {
    await requestContext.runUnscoped(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL medichain.allow_audit_mutation = 'on'`);
        await tx.stockLedgerEntry.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.shipmentLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.shipment.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderItem.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.customerOrder.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.warehouseStock.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'shipment-dispatch-spec-teardown');
  }

  /** An order, its one line, and a reservation in a warehouse unique to it. */
  async function order(
    status: string,
  ): Promise<{ orderId: string; warehouseId: string }> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.customerOrder.create({
        data: {
          tenantId: TENANT_ID,
          organisationId,
          status,
          subtotal: new Prisma.Decimal(1000),
          discount: new Prisma.Decimal(0),
          total: new Prisma.Decimal(1000),
          currency: 'INR',
        },
        select: { id: true },
      });

      await prisma.orderItem.create({
        data: {
          tenantId: TENANT_ID,
          orderId: row.id,
          productId,
          quantity: new Prisma.Decimal(ORDERED),
          price: new Prisma.Decimal(100),
        },
      });

      const warehouseId = `WH-${row.id.slice(0, 8)}`;
      await prisma.warehouseStock.create({
        data: {
          tenantId: TENANT_ID,
          productId,
          warehouseId,
          quantity: new Prisma.Decimal(ON_HAND),
          reserved: new Prisma.Decimal(ORDERED),
        },
      });

      return { orderId: row.id, warehouseId };
    });
  }

  async function statusOf(orderId: string): Promise<string> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.customerOrder.findFirstOrThrow({
        where: { id: orderId },
        select: { status: true },
      });
      return row.status;
    });
  }

  async function historyOf(orderId: string): Promise<readonly string[]> {
    return asTenantUser(TENANT_ID, async () => {
      const rows = await prisma.orderStatusHistory.findMany({
        where: { orderId },
        select: { toStatus: true },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((row) => row.toStatus);
    });
  }

  async function stockOf(warehouseId: string): Promise<{ quantity: string; reserved: string }> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.warehouseStock.findFirstOrThrow({
        where: { productId, warehouseId },
        select: { quantity: true, reserved: true },
      });
      return { quantity: row.quantity.toString(), reserved: row.reserved.toString() };
    });
  }

  it('walks a confirmed order to dispatched and delivered, consuming stock once', async () => {
    const { orderId, warehouseId } = await order('CONFIRMED');

    const created = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );
    expect(created.lines).toHaveLength(1);
    expect(created.lines[0]?.quantity).toBe('10');
    expect(await statusOf(orderId)).toBe('CONFIRMED');

    await asTenantUser(TENANT_ID, () =>
      shipments.dispatch(TENANT_ID, created.id, { warehouseId }, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DISPATCHED');
    expect(await historyOf(orderId)).toEqual(['PROCESSING', 'DISPATCHED']);
    expect(await stockOf(warehouseId)).toEqual({ quantity: '90', reserved: '0' });

    // Awaited *inside* the context: a Prisma promise is lazy and registers its
    // execution on `.then`, so returning it directly would run the query after
    // the async-storage scope had already exited.
    const ledger = await asTenantUser(TENANT_ID, async () =>
      prisma.stockLedgerEntry.findMany({
        where: { referenceId: created.id },
        select: { movementType: true, quantity: true, balanceAfter: true },
      }),
    );
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ movementType: 'SALE' });
    expect(ledger[0]?.quantity.toString()).toBe('10');
    expect(ledger[0]?.balanceAfter.toString()).toBe('90');

    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(TENANT_ID, created.id, 'DELIVERED', undefined, undefined, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DELIVERED');
    // Delivery moves no stock a second time.
    expect(await stockOf(warehouseId)).toEqual({ quantity: '90', reserved: '0' });
  });

  it('waits for every shipment before delivering, and only spends each line once', async () => {
    const { orderId, warehouseId } = await order('PROCESSING');

    const first = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, {
        orderId,
        lines: [{ productId, quantity: '4' }],
      }),
    );
    const second = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, {
        orderId,
        lines: [{ productId, quantity: '6' }],
      }),
    );

    await asTenantUser(TENANT_ID, () =>
      shipments.dispatch(TENANT_ID, first.id, { warehouseId }, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('PARTIALLY_DISPATCHED');
    expect(await stockOf(warehouseId)).toEqual({ quantity: '96', reserved: '6' });

    await asTenantUser(TENANT_ID, () =>
      shipments.dispatch(TENANT_ID, second.id, { warehouseId }, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DISPATCHED');
    expect(await stockOf(warehouseId)).toEqual({ quantity: '90', reserved: '0' });

    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(TENANT_ID, first.id, 'DELIVERED', undefined, undefined, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DISPATCHED');

    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(TENANT_ID, second.id, 'DELIVERED', undefined, undefined, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DELIVERED');
    expect(await historyOf(orderId)).toEqual([
      'PARTIALLY_DISPATCHED',
      'DISPATCHED',
      'DELIVERED',
    ]);
  });

  it('does not spend stock again when a failed delivery is re-dispatched', async () => {
    const { orderId, warehouseId } = await order('PROCESSING');

    const shipment = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );
    await asTenantUser(TENANT_ID, () =>
      shipments.dispatch(TENANT_ID, shipment.id, { warehouseId }, ACTOR_ID),
    );
    expect(await stockOf(warehouseId)).toEqual({ quantity: '90', reserved: '0' });

    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(
        TENANT_ID,
        shipment.id,
        'DELIVERY_FAILED',
        'buyer refused',
        undefined,
        ACTOR_ID,
      ),
    );
    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(TENANT_ID, shipment.id, 'DISPATCHED', undefined, undefined, ACTOR_ID),
    );

    expect(await stockOf(warehouseId)).toEqual({ quantity: '90', reserved: '0' });
    const ledger = await asTenantUser(TENANT_ID, async () =>
      prisma.stockLedgerEntry.count({ where: { referenceId: shipment.id } }),
    );
    expect(ledger).toBe(1);
  });
});
