import { Prisma } from '@prisma/client';

import { BusinessRuleViolationError, NotFoundError } from '../../src/common/exceptions/domain.exception';
import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { ShipmentAdminService } from '../../src/modules/logistics/application/shipment-admin.service';
import { ShipmentQueryService } from '../../src/modules/logistics/application/shipment-query.service';
import { OrderFulfilmentService } from '../../src/modules/orders/application/order-fulfilment.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * E-way bill and ePOD against a real database.
 *
 * Mocks can pin the shape of a write; only Postgres can pin that the two
 * documents are one-per-shipment under concurrent calls, that the validity
 * window is committed from the dispatch time, and that the POD replay does not
 * overwrite the evidence. This suite drives the whole lifecycle —
 * dispatch → e-way bill → in transit → delivered → POD — in one tenant.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000e3';
const TENANT_CODE = 'SHIP-DOCS-SPEC';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const ORDERED = 10;

describe('shipment documents: e-way bill and ePOD (integration)', () => {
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
      data: { id: TENANT_ID, code: TENANT_CODE, name: 'Shipment Documents Spec' },
    });
    await asTenantUser(TENANT_ID, async () => {
      const org = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'Shipment Documents Buyer',
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      organisationId = org.id;

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Shipment Documents Dolo',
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
    }, 'shipment-documents-spec-teardown');
  }

  /** An order, its one line, and a stock row in a warehouse unique to it. */
  async function order(): Promise<{ orderId: string; warehouseId: string }> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.customerOrder.create({
        data: {
          tenantId: TENANT_ID,
          organisationId,
          status: 'CONFIRMED',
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
          quantity: new Prisma.Decimal(100),
          reserved: new Prisma.Decimal(ORDERED),
        },
      });

      return { orderId: row.id, warehouseId };
    });
  }

  async function documentOf(shipmentId: string) {
    return asTenantUser(TENANT_ID, async () =>
      prisma.shipment.findFirstOrThrow({
        where: { id: shipmentId },
        select: {
          status: true,
          dispatchedAt: true,
          ewbNumber: true,
          ewbGeneratedAt: true,
          ewbValidUntil: true,
          podReceivedBy: true,
          podSignedAt: true,
          podNotes: true,
        },
      }),
    );
  }

  async function auditRows(shipmentId: string) {
    return asTenantUser(TENANT_ID, async () => {
      const rows = await prisma.auditLog.findMany({
        where: { entityId: shipmentId },
        select: { action: true, metadata: true },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((row) => ({ action: row.action, metadata: row.metadata }));
    });
  }

  it('drives dispatch → e-way bill → delivery → POD with one document each', async () => {
    const { orderId, warehouseId } = await order();
    const created = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );

    // Before dispatch there is no consignment to carry a document.
    await expect(
      asTenantUser(TENANT_ID, () => shipments.generateEwayBill(TENANT_ID, created.id, ACTOR_ID)),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
    await expect(
      asTenantUser(TENANT_ID, () =>
        shipments.recordPod(TENANT_ID, created.id, { receivedBy: 'R. Sharma' }, ACTOR_ID),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);

    const dispatched = await asTenantUser(TENANT_ID, () =>
      shipments.dispatch(TENANT_ID, created.id, { warehouseId }, ACTOR_ID),
    );
    expect(dispatched.status).toBe('DISPATCHED');
    expect(dispatched.dispatchedAt).not.toBeNull();

    const bill = await asTenantUser(TENANT_ID, () =>
      shipments.generateEwayBill(TENANT_ID, created.id, ACTOR_ID),
    );
    expect(bill.ewbNumber).toMatch(/^[1-9]\d{11}$/);
    expect(bill.ewbGeneratedAt).not.toBeNull();

    const stored = await documentOf(created.id);
    expect(stored.ewbNumber).toBe(bill.ewbNumber);
    const expectedUntil = Date.parse(dispatched.dispatchedAt as string) + 86_400_000;
    expect(Date.parse(stored.ewbValidUntil!.toISOString())).toBe(expectedUntil);

    // Two callers racing for the e-way bill must get the same document: the
    // row lock serialises them and the second replays the first number.
    const race = await Promise.all([
      asTenantUser(TENANT_ID, () => shipments.generateEwayBill(TENANT_ID, created.id, ACTOR_ID)),
      asTenantUser(TENANT_ID, () => shipments.generateEwayBill(TENANT_ID, created.id, ACTOR_ID)),
    ]);
    expect(race[0]?.ewbNumber).toBe(bill.ewbNumber);
    expect(race[1]?.ewbNumber).toBe(bill.ewbNumber);
    const ewbAudit = (await auditRows(created.id)).filter(
      (row) => row.action === 'shipment.eway_bill_generated',
    );
    expect(ewbAudit).toHaveLength(1);
    expect(ewbAudit[0]?.metadata).toMatchObject({ ewbNumber: bill.ewbNumber });

    for (const next of ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const) {
      await asTenantUser(TENANT_ID, () =>
        shipments.changeStatus(TENANT_ID, created.id, next, undefined, undefined, ACTOR_ID),
      );
    }

    const pod = await asTenantUser(TENANT_ID, () =>
      shipments.recordPod(
        TENANT_ID,
        created.id,
        { receivedBy: ' R. Sharma ', notes: 'Two cartons, seal intact.' },
        ACTOR_ID,
      ),
    );
    expect(pod.podReceivedBy).toBe('R. Sharma');
    expect(pod.podSignedAt).not.toBeNull();
    expect(pod.podNotes).toBe('Two cartons, seal intact.');

    // A retry with different details returns the signed original unchanged.
    const replay = await asTenantUser(TENANT_ID, () =>
      shipments.recordPod(TENANT_ID, created.id, { receivedBy: 'Someone Else' }, ACTOR_ID),
    );
    const afterReplay = await documentOf(created.id);
    expect(replay.podReceivedBy).toBe('R. Sharma');
    expect(afterReplay.podReceivedBy).toBe('R. Sharma');
    expect(afterReplay.podNotes).toBe('Two cartons, seal intact.');
    expect(
      (await auditRows(created.id)).filter((row) => row.action === 'shipment.pod_recorded'),
    ).toHaveLength(1);
  });

  it('never finds a shipment outside its tenant', async () => {
    await expect(
      asTenantUser(TENANT_ID, () =>
        shipments.generateEwayBill(
          TENANT_ID,
          '99999999-9999-4999-8999-999999999999',
          ACTOR_ID,
        ),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
