import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { ReturnAdminService } from '../../src/modules/returns/application/return-admin.service';
import { ReturnQueryService } from '../../src/modules/returns/application/return-query.service';
import { ReturnWriteService } from '../../src/modules/returns/application/return-write.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Credit-note issuance under contention (money path).
 *
 * Two different returns for the same buyer can be credited concurrently. Each
 * credit note must decrement the organisation's currentExposure exactly once.
 * The exposure read-modify-write is protected by a row lock so a lost update
 * cannot under-decrement (which would overstate available credit).
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c2';
const TENANT_CODE = 'CN-RACE';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const WAREHOUSE = 'CN-RACE-WH';

describe('credit note exposure under contention (concurrency)', () => {
  let prisma: ExtendedPrismaClient;
  let writer: ReturnWriteService;
  let admin: ReturnAdminService;
  let returns: ReturnQueryService;
  let organisationId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    returns = new ReturnQueryService(prisma);
    writer = new ReturnWriteService(new UnitOfWork(prisma), new AuditService(prisma), returns);
    admin = new ReturnAdminService(new UnitOfWork(prisma), new AuditService(prisma), returns);

    await dropTenant();
    await createFixtures();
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
        await tx.creditNoteLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.creditNote.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.creditNoteSequence.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.stockLedgerEntry.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.returnRequestLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.returnRequest.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderItem.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.customerOrder.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.warehouseStock.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    });
  }

  async function createFixtures(): Promise<void> {
    await requestContext.runUnscoped(async () => {
      await prisma.tenant.create({
        data: {
          id: TENANT_ID,
          code: TENANT_CODE,
          name: 'Credit Note Race Tenant',
          legalName: 'Credit Note Race Pharma Pvt. Ltd.',
          stateCode: '27',
        },
      });
    });

    ({ organisationId, productId, orderId } = await asTenantUser(TENANT_ID, async () => {
      const organisation = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'CN Race Buyer',
          status: 'ACTIVE',
          stateCode: '27',
          approvedAt: new Date(),
          creditLimit: new Prisma.Decimal(5000),
          currentExposure: new Prisma.Decimal(1000),
        },
        select: { id: true },
      });

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'CN Race Product',
          schedule: 'OTC',
          hsnCode: '3004',
          gstRate: new Prisma.Decimal(18),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });

      const order = await prisma.customerOrder.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: organisation.id,
          status: 'DELIVERED',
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
          orderId: order.id,
          productId: product.id,
          quantity: new Prisma.Decimal(10),
          price: new Prisma.Decimal(100),
        },
      });

      return { organisationId: organisation.id, productId: product.id, orderId: order.id };
    }));
  }

  async function seedReceivedReturn(label: string): Promise<string> {
    const raised = await asTenantUser(TENANT_ID, () =>
      writer.raise(TENANT_ID, organisationId, ACTOR_ID, {
        orderId,
        reason: 'DAMAGED',
        notes: label,
        lines: [{ productId, quantity: '1' }],
      }),
    );
    await asTenantUser(TENANT_ID, () => admin.approve(TENANT_ID, raised.id, 'ok', ACTOR_ID));
    await asTenantUser(TENANT_ID, () =>
      admin.receive(TENANT_ID, raised.id, ACTOR_ID, { warehouseId: WAREHOUSE }),
    );
    return raised.id;
  }

  it('decrements exposure exactly once per credit note when two notes race', async () => {
    const [r1, r2] = await Promise.all([seedReceivedReturn('r1'), seedReceivedReturn('r2')]);

    const results = await Promise.allSettled([
      asTenantUser(TENANT_ID, () => admin.issueCreditNote(TENANT_ID, r1, ACTOR_ID, {})),
      asTenantUser(TENANT_ID, () => admin.issueCreditNote(TENANT_ID, r2, ACTOR_ID, {})),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    // Both credit notes are for different returns, so both must succeed.
    expect(rejected).toEqual([]);
    expect(fulfilled).toHaveLength(2);

    const org = await asTenantUser(TENANT_ID, async () =>
      prisma.organisation.findFirstOrThrow({
        where: { id: organisationId },
        select: { currentExposure: true },
      }),
    );
    // Each return line: qty 1 * 100 = 100 taxable, 18% GST => 118 total. Two notes => 236.
    expect(org.currentExposure.toString()).toBe('764');

    const notes = await asTenantUser(TENANT_ID, async () =>
      prisma.creditNote.findMany({
        where: { tenantId: TENANT_ID, organisationId },
        select: { id: true },
      }),
    );
    expect(notes).toHaveLength(2);
  });
});
