import { Prisma } from '@prisma/client';

import { BusinessRuleViolationError } from '../../src/common/exceptions/domain.exception';
import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import type { InvoicingService } from '../../src/modules/invoicing/application/invoicing.service';
import { asTenantUser, createTestPrisma } from '../support/database';
import { buildInvoicingService } from '../support/services';

/**
 * Partial invoicing against a real database — the Phase 3 exit criterion:
 *
 *   "A partial dispatch produces two invoices whose totals equal the order total."
 *
 * The subtlety the criterion hides: `order.total` is **pre-tax** (subtotal minus
 * discount), while an invoice's total includes tax. So "totals equal the order
 * total" cannot hold literally. What the code makes true, and what this suite
 * pins, is the equivalent and stronger statement: the invoices' *taxable* values
 * sum to the order total exactly, and each invoice's own tax is internally
 * consistent. The last invoice absorbs the accumulated rounding, so the sum is
 * exact rather than a rounding of exact.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c4';
const TENANT_CODE = 'PARTIAL-INV-SPEC';
const SUPPLIER_STATE = '27';
const ACTOR_ID = '11111111-1111-4111-8111-111111111111';

describe('partial invoicing (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let invoicing: InvoicingService;
  let organisationId: string;
  let productA: string;
  let productB: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    invoicing = buildInvoicingService(prisma);
    await dropTenant();
    await prisma.tenant.create({
      data: {
        id: TENANT_ID,
        code: TENANT_CODE,
        name: 'Partial Invoice Spec',
        stateCode: SUPPLIER_STATE,
      },
    });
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
        await tx.invoiceLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.invoice.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.invoiceSequence.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderItem.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.customerOrder.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.auditLog.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'partial-invoice-spec-teardown');
  }

  async function createFixtures(): Promise<void> {
    await asTenantUser(TENANT_ID, async () => {
      const org = await prisma.organisation.create({
        data: {
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'Partial Invoice Buyer',
          status: 'ACTIVE',
          stateCode: SUPPLIER_STATE,
        },
        select: { id: true },
      });
      organisationId = org.id;

      const a = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Partial A',
          schedule: 'OTC',
          hsnCode: '30049099',
          gstRate: new Prisma.Decimal(12),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });
      productA = a.id;

      const b = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'Partial B',
          schedule: 'OTC',
          hsnCode: '30049098',
          gstRate: new Prisma.Decimal(5),
          price: new Prisma.Decimal(50),
        },
        select: { id: true },
      });
      productB = b.id;
    });
  }

  /**
   * An order with two lines and an order-level discount, written directly so the
   * discount is non-zero (`OrderService.place` hard-codes 0).
   *
   * A: 10 × 100 = 1000; B: 4 × 50 = 200; subtotal 1200, discount 120 (10%).
   * Order total (pre-tax) is 1080, which is the figure the invoices must sum to.
   */
  async function order(): Promise<string> {
    return asTenantUser(TENANT_ID, async () => {
      const row = await prisma.customerOrder.create({
        data: {
          tenantId: TENANT_ID,
          organisationId,
          status: 'PROCESSING',
          subtotal: new Prisma.Decimal(1200),
          discount: new Prisma.Decimal(120),
          total: new Prisma.Decimal(1080),
          currency: 'INR',
        },
        select: { id: true },
      });

      await prisma.orderItem.createMany({
        data: [
          {
            tenantId: TENANT_ID,
            orderId: row.id,
            productId: productA,
            quantity: new Prisma.Decimal(10),
            price: new Prisma.Decimal(100),
          },
          {
            tenantId: TENANT_ID,
            orderId: row.id,
            productId: productB,
            quantity: new Prisma.Decimal(4),
            price: new Prisma.Decimal(50),
          },
        ],
      });
      return row.id;
    });
  }

  it('splits one order into two invoices whose taxable sums to the order total', async () => {
    const orderId = await order();

    const first = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
        orderId,
        lines: [
          { productId: productA, quantity: '7' },
          { productId: productB, quantity: '4' },
        ],
      }),
    );

    const second = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
        orderId,
        lines: [{ productId: productA, quantity: '3' }],
      }),
    );

    expect(first.id).not.toBe(second.id);
    expect(first.invoiceNumber).not.toBe(second.invoiceNumber);

    const invoices = await asTenantUser(TENANT_ID, async () =>
      prisma.invoice.findMany({
        where: { orderId },
        select: { taxableAmount: true, total: true, totalTax: true },
      }),
    );
    expect(invoices).toHaveLength(2);

    const taxableSum = invoices.reduce(
      (acc, inv) => acc.plus(inv.taxableAmount),
      new Prisma.Decimal(0),
    );
    // The criterion, stated in the register's own terms.
    expect(taxableSum.toString()).toBe('1080');

    // Each invoice is internally consistent: taxable + tax + round-off = total.
    for (const invoice of invoices) {
      const expected = invoice.taxableAmount.plus(invoice.totalTax);
      expect(invoice.total.minus(expected).abs().lessThanOrEqualTo(new Prisma.Decimal('0.5'))).toBe(
        true,
      );
    }
  });

  it('does not bill the same units twice', async () => {
    const orderId = await order();

    await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
        orderId,
        lines: [{ productId: productA, quantity: '10' }],
      }),
    );

    await expect(
      asTenantUser(TENANT_ID, async () =>
        invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
          orderId,
          lines: [{ productId: productA, quantity: '1' }],
        }),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
  });

  it('replays the live invoice when the whole order is re-issued', async () => {
    const orderId = await order();

    const first = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, { orderId }),
    );
    const again = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, { orderId }),
    );

    expect(again.id).toBe(first.id);
    expect(again.total).toBe(first.total);

    const count = await asTenantUser(TENANT_ID, async () =>
      prisma.invoice.count({ where: { orderId } }),
    );
    expect(count).toBe(1);
  });

  it('releases a cancelled invoice’s quantities for re-invoicing', async () => {
    const orderId = await order();

    const first = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
        orderId,
        lines: [{ productId: productB, quantity: '2' }],
      }),
    );
    await asTenantUser(TENANT_ID, async () =>
      invoicing.cancel(TENANT_ID, first.id, ACTOR_ID, { reason: 'wrong buyer details' }),
    );

    // The cancelled invoice consumed no supply, so all 4 units are invoiceable.
    const reissued = await asTenantUser(TENANT_ID, async () =>
      invoicing.issueFromOrder(TENANT_ID, ACTOR_ID, {
        orderId,
        lines: [{ productId: productB, quantity: '4' }],
      }),
    );
    expect(reissued.id).not.toBe(first.id);
  });
});
