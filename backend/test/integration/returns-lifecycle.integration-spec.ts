import { Prisma } from '@prisma/client';

import { ConflictError, ValidationFailedError } from '../../src/common/exceptions/domain.exception';
import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { fiscalYearFor } from '../../src/modules/invoicing';
import { ReturnAdminService } from '../../src/modules/returns/application/return-admin.service';
import { ReturnQueryService } from '../../src/modules/returns/application/return-query.service';
import { ReturnWriteService } from '../../src/modules/returns/application/return-write.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Returns receive/credit against a real database.
 *
 * This is the first slice where a return moves *both* stock and money, so the
 * parts worth proving are the ones a mock cannot reach:
 *
 *   - the goods receipt increments `warehouse_stock` under a row lock and writes
 *     a matching `RETURN` ledger entry in the same transaction;
 *   - the credit note is numbered from `credit_note_sequence` and its totals
 *     reconcile to the paisa;
 *   - the unique `credit_note.return_request_id` and the status guard together
 *     make a second credit impossible;
 *   - the raise cap counts earlier returns, so the same units cannot be
 *     credited twice.
 *
 * The suite owns a dedicated tenant so its `CN` sequence starts at zero and the
 * first note's number is exact. It is torn down in `afterAll`, including the
 * append-only audit rows, using the documented escape hatch.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c1';
const TENANT_CODE = 'RETURN-SPEC';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const WAREHOUSE = 'RETURN-SPEC-WH';

describe('return receipt and credit (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let writer: ReturnWriteService;
  let admin: ReturnAdminService;
  let returns: ReturnQueryService;
  let organisationId: string;
  let productId: string;
  let orderId: string;
  let fiscalYear: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    returns = new ReturnQueryService(prisma);
    writer = new ReturnWriteService(new UnitOfWork(prisma), new AuditService(prisma), returns);
    admin = new ReturnAdminService(new UnitOfWork(prisma), new AuditService(prisma), returns);
    fiscalYear = fiscalYearFor(new Date());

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
        await tx.invoiceLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.invoice.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.invoiceSequence.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderItem.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.customerOrder.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.warehouseStock.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'returns-spec-teardown');
  }

  async function createFixtures(): Promise<void> {
    await prisma.tenant.create({
      data: {
        id: TENANT_ID,
        code: TENANT_CODE,
        name: 'Returns Spec Tenant',
        stateCode: '27',
      },
    });

    ({ organisationId, productId, orderId } = await asTenantUser(TENANT_ID, async () => {
      const organisation = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'Returns Spec Buyer',
          status: 'ACTIVE',
          stateCode: '27',
          approvedAt: new Date(),
        },
        select: { id: true },
      });

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Returns Spec Dolo 650mg',
          schedule: 'OTC',
          hsnCode: '30049099',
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

  it('raises, approves, receives into stock and issues one credit note', async () => {
    const raised = await asTenantUser(TENANT_ID, () =>
      writer.raise(TENANT_ID, organisationId, ACTOR_ID, {
        orderId,
        reason: 'DAMAGED',
        lines: [{ productId, quantity: '4' }],
      }),
    );

    expect(raised.status).toBe('REQUESTED');
    expect(raised.lines).toHaveLength(1);
    expect(raised.lines[0]?.quantity).toBe('4');
    expect(raised.lines[0]?.taxableValue).toBe('400.00');

    const approved = await asTenantUser(TENANT_ID, () =>
      admin.approve(TENANT_ID, raised.id, 'within window', ACTOR_ID),
    );
    expect(approved.status).toBe('APPROVED');

    const received = await asTenantUser(TENANT_ID, () =>
      admin.receive(TENANT_ID, raised.id, ACTOR_ID, { warehouseId: WAREHOUSE }),
    );
    expect(received.status).toBe('RECEIVED');
    expect(received.receivedWarehouseId).toBe(WAREHOUSE);

    const stock = await asTenantUser(TENANT_ID, async () =>
      prisma.warehouseStock.findFirst({
        where: { productId, warehouseId: WAREHOUSE },
        select: { quantity: true, reserved: true },
      }),
    );
    expect(stock?.quantity.toString()).toBe('4');
    expect(stock?.reserved.toString()).toBe('0');

    const entries = await asTenantUser(TENANT_ID, async () =>
      prisma.stockLedgerEntry.findMany({
        where: { referenceId: raised.id },
        select: { movementType: true, quantity: true, balanceAfter: true },
      }),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]?.movementType).toBe('RETURN');
    expect(entries[0]?.quantity.toString()).toBe('4');
    expect(entries[0]?.balanceAfter.toString()).toBe('4');

    const credited = await asTenantUser(TENANT_ID, () =>
      admin.issueCreditNote(TENANT_ID, raised.id, ACTOR_ID, {}),
    );
    expect(credited.status).toBe('CREDITED');
    expect(credited.creditNote).toMatchObject({
      creditNoteNumber: `CN/${fiscalYear}/000001`,
      status: 'ISSUED',
      taxableAmount: '400.00',
      totalTax: '72.00',
      total: '472.00',
    });

    const note = await asTenantUser(TENANT_ID, async () =>
      prisma.creditNote.findFirstOrThrow({
        where: { returnRequestId: raised.id },
        select: { cgst: true, sgst: true, igst: true, invoiceId: true },
      }),
    );
    expect(note.cgst.toString()).toBe('36');
    expect(note.sgst.toString()).toBe('36');
    expect(note.igst.toString()).toBe('0');
    expect(note.invoiceId).toBeNull();

    await expect(
      asTenantUser(TENANT_ID, () =>
        admin.issueCreditNote(TENANT_ID, raised.id, ACTOR_ID, {}),
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('counts earlier returns so the same units cannot be raised twice', async () => {
    const raised = await asTenantUser(TENANT_ID, () =>
      writer.raise(TENANT_ID, organisationId, ACTOR_ID, {
        orderId,
        reason: 'SHORT',
        lines: [{ productId, quantity: '6' }],
      }),
    );
    expect(raised.lines[0]?.quantity).toBe('6');

    // Ten ordered, four already on the first (credited) return and six on this
    // one: nothing remains.
    await expect(
      asTenantUser(TENANT_ID, () =>
        writer.raise(TENANT_ID, organisationId, ACTOR_ID, {
          orderId,
          reason: 'SHORT',
          lines: [{ productId, quantity: '1' }],
        }),
      ),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });
});
