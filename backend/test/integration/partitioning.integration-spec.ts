import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Monthly partitioning against a real PostgreSQL.
 *
 * A unit test cannot prove any of this: the partition bounds, the `tableoid`
 * routing of a row, the append-only trigger surviving a table rebuild and the
 * maintenance function are all database behaviour. This suite pins them on the
 * same migrated database the other integration suites use.
 */

const TENANT_ID = 'd0000000-0000-4000-8000-0000000000f7';
const PRODUCT_ID = 'd0000000-0000-4000-8000-0000000000f8';
const LEDGER_ID = 'd0000000-0000-4000-8000-0000000000f9';
const AUDIT_ID = 'd0000000-0000-4000-8000-0000000000fa';
const MONTH = '2026-12-15T09:00:00.000Z';
const MAINTENANCE_MONTH = '2030-01-01';
const MAINTENANCE_PARTITION = 'stock_ledger_entry_2030_01';

describe('monthly partitioning (integration)', () => {
  let prisma: ExtendedPrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await dropFixtures();

    await requestContext.runUnscoped(async () => {
      await prisma.tenant.create({
        data: { id: TENANT_ID, code: 'PARTITION-SPEC', name: 'Partitioning Spec' },
      });
    });

    await asTenantUser(TENANT_ID, async () => {
      await prisma.product.create({
        data: {
          id: PRODUCT_ID,
          tenantId: TENANT_ID,
          name: 'Partition Spec Product',
          schedule: 'OTC',
          hsnCode: '30049099',
          gstRate: new Prisma.Decimal(12),
          price: new Prisma.Decimal(100),
        },
      });
      await prisma.stockLedgerEntry.create({
        data: {
          id: LEDGER_ID,
          tenantId: TENANT_ID,
          productId: PRODUCT_ID,
          warehouseId: 'MAIN',
          movementType: 'RECEIPT',
          quantity: new Prisma.Decimal(1),
          balanceAfter: new Prisma.Decimal(1),
          occurredAt: new Date(MONTH),
        },
      });
      await prisma.auditLog.create({
        data: {
          id: AUDIT_ID,
          tenantId: TENANT_ID,
          action: 'partition.spec',
          actorType: 'SYSTEM',
          createdAt: new Date(MONTH),
        },
      });
    });
  });

  afterAll(async () => {
    if (prisma === undefined) return;
    await requestContext.runUnscoped(async () => {
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "${MAINTENANCE_PARTITION}"`);
    });
    await dropFixtures();
    await prisma.$disconnect();
  });

  async function dropFixtures(): Promise<void> {
    await requestContext.runUnscoped(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL medichain.allow_audit_mutation = 'on'`);
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.stockLedgerEntry.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    });
  }

  it('routes a ledger row into its occurred_at month partition', async () => {
    const rows = await requestContext.runUnscoped(() =>
      prisma.$queryRaw<Array<{ partition: string }>>`
        SELECT tableoid::regclass::text AS partition
        FROM stock_ledger_entry WHERE id = ${LEDGER_ID}::uuid
      `,
    );

    expect(rows).toEqual([{ partition: 'stock_ledger_entry_2026_12' }]);
  });

  it('routes an audit row into its created_at month partition', async () => {
    const rows = await requestContext.runUnscoped(() =>
      prisma.$queryRaw<Array<{ partition: string }>>`
        SELECT tableoid::regclass::text AS partition
        FROM audit_log WHERE id = ${AUDIT_ID}::uuid
      `,
    );

    expect(rows).toEqual([{ partition: 'audit_log_2026_12' }]);
  });

  it('keeps audit_log append-only after the table rebuild', async () => {
    await expect(
      requestContext.runUnscoped(() =>
        prisma.$executeRawUnsafe(
          `UPDATE audit_log SET action = 'rewritten' WHERE id = '${AUDIT_ID}'`,
        ),
      ),
    ).rejects.toThrow(/append-only/);
  });

  it('creates a future partition through the maintenance function', async () => {
    const created = await requestContext.runUnscoped(() =>
      prisma.$queryRaw<Array<{ name: string }>>`
        SELECT medichain_ensure_monthly_partition(
          'stock_ledger_entry', ${MAINTENANCE_MONTH}::date
        ) AS name
      `,
    );

    expect(created).toEqual([{ name: MAINTENANCE_PARTITION }]);
    const exists = await requestContext.runUnscoped(() =>
      prisma.$queryRaw<Array<{ present: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM pg_class WHERE relname = ${MAINTENANCE_PARTITION}
        ) AS present
      `,
    );
    expect(exists).toEqual([{ present: true }]);
  });
});
