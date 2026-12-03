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
 * Shipment → order status propagation against a real database.
 *
 * The unit spec pins the pure rule and the pure path walk. This one pins the
 * parts only Postgres can show: the order row lock, the history rows committed
 * in the same transaction as the shipment write, and the multi-shipment rule
 * ("partially dispatched" until every shipment is out, "delivered" only when
 * every shipment has arrived).
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c2';
const TENANT_CODE = 'SHIP-PROP-SPEC';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';

describe('shipment to order propagation (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let shipments: ShipmentAdminService;
  let organisationId: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    const uow = new UnitOfWork(prisma);
    const audit = new AuditService(prisma);
    const query = new ShipmentQueryService(prisma);
    shipments = new ShipmentAdminService(
      uow,
      audit,
      query,
      new OrderFulfilmentService(uow, audit),
    );

    await dropTenant();
    await prisma.tenant.create({
      data: { id: TENANT_ID, code: TENANT_CODE, name: 'Shipment Propagation Spec' },
    });
    organisationId = await asTenantUser(TENANT_ID, async () => {
      const org = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'Shipment Propagation Buyer',
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      return org.id;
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
        await tx.shipment.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderItem.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.customerOrder.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'shipment-propagation-spec-teardown');
  }

  async function order(status: string): Promise<string> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.customerOrder.create({
        data: {
          tenantId: TENANT_ID,
          organisationId,
          status,
          subtotal: new Prisma.Decimal(500),
          discount: new Prisma.Decimal(0),
          total: new Prisma.Decimal(500),
          currency: 'INR',
        },
        select: { id: true },
      });
      return row.id;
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

  it('walks a confirmed order through processing to dispatched and delivered', async () => {
    const orderId = await order('CONFIRMED');

    const created = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );
    expect(await statusOf(orderId)).toBe('CONFIRMED');

    await asTenantUser(TENANT_ID, () => shipments.dispatch(TENANT_ID, created.id, {}, ACTOR_ID));
    expect(await statusOf(orderId)).toBe('DISPATCHED');
    expect(await historyOf(orderId)).toEqual(['PROCESSING', 'DISPATCHED']);

    await asTenantUser(TENANT_ID, () =>
      shipments.changeStatus(TENANT_ID, created.id, 'DELIVERED', undefined, undefined, ACTOR_ID),
    );
    expect(await statusOf(orderId)).toBe('DELIVERED');
    expect(await historyOf(orderId)).toEqual(['PROCESSING', 'DISPATCHED', 'DELIVERED']);
  });

  it('waits for every shipment before calling a multi-shipment order delivered', async () => {
    const orderId = await order('PROCESSING');

    const first = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );
    const second = await asTenantUser(TENANT_ID, () =>
      shipments.create(TENANT_ID, { orderId }),
    );

    await asTenantUser(TENANT_ID, () => shipments.dispatch(TENANT_ID, first.id, {}, ACTOR_ID));
    expect(await statusOf(orderId)).toBe('PARTIALLY_DISPATCHED');

    await asTenantUser(TENANT_ID, () => shipments.dispatch(TENANT_ID, second.id, {}, ACTOR_ID));
    expect(await statusOf(orderId)).toBe('DISPATCHED');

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
});
