import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { ShipmentQueryService } from '../../src/modules/logistics/application/shipment-query.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Buyer shipment read against real tables.
 *
 * The important claim is not the query shape (a unit test pins that) but that
 * two organisations' consignments really stay apart when the same reader is
 * called with each organisation id, while the admin list still sees both.
 * The e-way bill and POD fields are asserted on the buyer projection so they
 * cannot silently disappear from the storefront.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000f6';
const TENANT_CODE = 'SHIP-BUYER-SPEC';

describe('buyer shipment read (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let query: ShipmentQueryService;
  let buyerA: string;
  let buyerB: string;
  let productId: string;
  let shipmentA: string;
  let shipmentB: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    query = new ShipmentQueryService(prisma);

    await dropTenant();
    await prisma.tenant.create({
      data: { id: TENANT_ID, code: TENANT_CODE, name: 'Buyer Shipment Read Spec' },
    });

    await asTenantUser(TENANT_ID, async () => {
      const a = await prisma.organisation.create({
        data: { tenantId: TENANT_ID, type: 'PHARMACY', legalName: 'Buyer A', status: 'ACTIVE' },
        select: { id: true },
      });
      const b = await prisma.organisation.create({
        data: { tenantId: TENANT_ID, type: 'PHARMACY', legalName: 'Buyer B', status: 'ACTIVE' },
        select: { id: true },
      });
      buyerA = a.id;
      buyerB = b.id;

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Buyer Read Dolo',
          schedule: 'OTC',
          hsnCode: '30049099',
          gstRate: new Prisma.Decimal(12),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });
      productId = product.id;

      const first = await prisma.shipment.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: buyerA,
          shipmentNo: 'SHP-BUYER-A',
          trackingNumber: 'AWB-BUYER-A',
          status: 'DISPATCHED',
          dispatchedAt: new Date('2026-12-04T09:00:00.000Z'),
          ewbNumber: '123456789012',
          ewbGeneratedAt: new Date('2026-12-04T09:05:00.000Z'),
          ewbValidUntil: new Date('2026-12-05T09:00:00.000Z'),
          lines: {
            create: { tenantId: TENANT_ID, productId: productId, lineNo: 1, quantity: new Prisma.Decimal(2) },
          },
        },
        select: { id: true },
      });
      const second = await prisma.shipment.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: buyerB,
          shipmentNo: 'SHP-BUYER-B',
          status: 'DELIVERED',
          dispatchedAt: new Date('2026-12-03T09:00:00.000Z'),
          deliveredAt: new Date('2026-12-04T12:00:00.000Z'),
          podReceivedBy: 'R. Sharma',
          podSignedAt: new Date('2026-12-04T12:05:00.000Z'),
          podNotes: 'Seal intact',
        },
        select: { id: true },
      });
      shipmentA = first.id;
      shipmentB = second.id;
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
        await tx.shipmentLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.shipment.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'buyer-shipment-read-spec-teardown');
  }

  it('shows each buyer only their own consignment, with documents intact', async () => {
    const a = await asTenantUser(TENANT_ID, () => query.listMine(TENANT_ID, buyerA, {}));
    const b = await asTenantUser(TENANT_ID, () => query.listMine(TENANT_ID, buyerB, {}));

    expect(a.data.map((row) => row.id)).toEqual([shipmentA]);
    expect(b.data.map((row) => row.id)).toEqual([shipmentB]);
    expect(a.data[0]).toMatchObject({
      status: 'DISPATCHED',
      ewbNumber: '123456789012',
      ewbGeneratedAt: '2026-12-04T09:05:00.000Z',
      ewbValidUntil: '2026-12-05T09:00:00.000Z',
      podSignedAt: null,
    });
    expect(a.data[0]?.lines).toEqual([
      expect.objectContaining({ productName: 'Buyer Read Dolo', quantity: '2' }),
    ]);
    expect(b.data[0]).toMatchObject({
      status: 'DELIVERED',
      podReceivedBy: 'R. Sharma',
      podSignedAt: '2026-12-04T12:05:00.000Z',
      podNotes: 'Seal intact',
      ewbNumber: null,
    });
  });

  it('applies the buyer filters inside the organisation scope', async () => {
    const none = await asTenantUser(TENANT_ID, () =>
      query.listMine(TENANT_ID, buyerA, { status: 'DELIVERED' }),
    );
    const some = await asTenantUser(TENANT_ID, () =>
      query.listMine(TENANT_ID, buyerA, { trackingNumber: 'AWB-BUYER', page: 1, pageSize: 1 }),
    );

    expect(none.data).toEqual([]);
    expect(none.meta.total).toBe(0);
    expect(some.data.map((row) => row.id)).toEqual([shipmentA]);
  });

  it('leaves the admin list tenant-wide while the buyer list is scoped', async () => {
    const admin = await asTenantUser(TENANT_ID, () => query.list(TENANT_ID, {}));
    expect(admin.meta.total).toBe(2);
    expect(admin.data.map((row) => row.id).sort()).toEqual([shipmentA, shipmentB].sort());

    // The extension rewrites `where.tenantId` to the ambient tenant, so a
    // bogus tenant id in the service argument cannot widen the read — nor can
    // it pull another tenant's rows. The buyer's own shipment still comes back.
    const wrongTenant = await asTenantUser(TENANT_ID, () =>
      query.listMine('99999999-9999-4999-8999-999999999999', buyerA, {}),
    );
    expect(wrongTenant.data.map((row) => row.id)).toEqual([shipmentA]);
    expect(wrongTenant.data.every((row) => row.tenantId === TENANT_ID)).toBe(true);
  });
});
