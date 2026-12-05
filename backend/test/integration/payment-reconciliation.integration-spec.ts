import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { PaymentReconciliationService } from '../../src/modules/reporting/application/payment-reconciliation.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Payment reconciliation against real tables.
 *
 * Mocks can assert the matcher's arithmetic; only Postgres can pin that the
 * event ledger, invoice register and credit notes are read through the tenant
 * scope, that a nightly pass writes one audit row per tenant, and that a
 * matched pair really does report zero unexplained differences.
 */

const MATCH_TENANT = 'c0000000-0000-4000-8000-0000000000f4';
const DIFF_TENANT = 'c0000000-0000-4000-8000-0000000000f5';
const TENANTS = [
  { id: MATCH_TENANT, code: 'PAY-RECON-MATCH', name: 'Reconciliation Matched Spec' },
  { id: DIFF_TENANT, code: 'PAY-RECON-DIFF', name: 'Reconciliation Differences Spec' },
] as const;

describe('payment reconciliation (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let service: PaymentReconciliationService;
  const orgs = new Map<string, string>();

  beforeAll(async () => {
    prisma = createTestPrisma();
    service = new PaymentReconciliationService(
      prisma,
      prisma,
      new UnitOfWork(prisma),
      new AuditService(prisma),
    );

    for (const tenant of TENANTS) await dropTenant(tenant.id);

    await requestContext.runUnscoped(async () => {
      for (const tenant of TENANTS) {
        await prisma.tenant.create({
          data: { id: tenant.id, code: tenant.code, name: tenant.name },
        });
      }
    }, 'payment-reconciliation-spec-setup');

    for (const tenant of TENANTS) {
      await asTenantUser(tenant.id, async () => {
        const org = await prisma.organisation.create({
          data: {
            tenantId: tenant.id,
            type: 'PHARMACY',
            legalName: `${tenant.name} Buyer`,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        orgs.set(tenant.id, org.id);
      });
    }
  });

  afterAll(async () => {
    if (prisma === undefined) return;
    for (const tenant of TENANTS) await dropTenant(tenant.id);
    await prisma.$disconnect();
  });

  async function dropTenant(tenantId: string): Promise<void> {
    await requestContext.runUnscoped(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL medichain.allow_audit_mutation = 'on'`);
        await tx.paymentEvent.deleteMany({ where: { tenantId } });
        await tx.payment.deleteMany({ where: { tenantId } });
        await tx.creditNote.deleteMany({ where: { tenantId } });
        await tx.invoice.deleteMany({ where: { tenantId } });
        await tx.returnRequest.deleteMany({ where: { tenantId } });
        await tx.orderStatusHistory.deleteMany({ where: { tenantId } });
        await tx.customerOrder.deleteMany({ where: { tenantId } });
        await tx.organisation.deleteMany({ where: { tenantId } });
        await tx.auditLog.deleteMany({ where: { tenantId } });
        await tx.tenant.deleteMany({ where: { id: tenantId } });
      });
    }, 'payment-reconciliation-spec-teardown');
  }

  async function order(tenantId: string, total: string): Promise<string> {
    return asTenantUser(tenantId, async () => {
      const row = await prisma.customerOrder.create({
        data: {
          tenantId,
          organisationId: orgs.get(tenantId) as string,
          status: 'CONFIRMED',
          subtotal: new Prisma.Decimal(total),
          discount: new Prisma.Decimal(0),
          total: new Prisma.Decimal(total),
          currency: 'INR',
        },
        select: { id: true },
      });
      return row.id;
    });
  }

  async function capture(tenantId: string, orderId: string, amount: string, refund = false) {
    return asTenantUser(tenantId, async () => {
      const payment = await prisma.payment.create({
        data: {
          tenantId,
          organisationId: orgs.get(tenantId) as string,
          orderId,
          status: refund ? 'REFUNDED' : 'CAPTURED',
          amount: new Prisma.Decimal(amount),
          currency: 'INR',
          provider: 'mock',
          idempotencyKey: `recon-${orderId}`,
        },
        select: { id: true },
      });
      await prisma.paymentEvent.create({
        data: {
          tenantId,
          paymentId: payment.id,
          type: 'GATEWAY_CAPTURED',
          status: 'CAPTURED',
          amount: new Prisma.Decimal(amount),
        },
      });
      if (refund) {
        await prisma.paymentEvent.create({
          data: {
            tenantId,
            paymentId: payment.id,
            type: 'REFUND_COMPLETED',
            status: 'REFUNDED',
            amount: new Prisma.Decimal(amount),
          },
        });
      }
      return payment.id;
    });
  }

  async function issueInvoice(
    tenantId: string,
    orderId: string,
    number: string,
    total: string,
  ): Promise<string> {
    return asTenantUser(tenantId, async () => {
      const invoice = await prisma.invoice.create({
        data: {
          tenantId,
          organisationId: orgs.get(tenantId) as string,
          orderId,
          invoiceNumber: number,
          invoiceDate: new Date('2026-12-03T09:00:00.000Z'),
          fiscalYear: '2026-27',
          gstType: 'CGST_SGST',
          supplierStateCode: '27',
          customerStateCode: '27',
          total: new Prisma.Decimal(total),
          status: 'ISSUED',
        },
        select: { id: true },
      });
      return invoice.id;
    });
  }

  async function credit(
    tenantId: string,
    organisationId: string,
    orderId: string,
    invoiceId: string,
    total: string,
  ): Promise<void> {
    await asTenantUser(tenantId, async () => {
      const request = await prisma.returnRequest.create({
        data: { tenantId, organisationId, orderId, reason: 'DAMAGED', status: 'CREDITED' },
        select: { id: true },
      });
      await prisma.creditNote.create({
        data: {
          tenantId,
          organisationId,
          invoiceId,
          returnRequestId: request.id,
          creditNoteNumber: `CN-RECON-${invoiceId.slice(0, 8)}`,
          noteDate: new Date('2026-12-04T09:00:00.000Z'),
          fiscalYear: '2026-27',
          gstType: 'CGST_SGST',
          supplierStateCode: '27',
          customerStateCode: '27',
          total: new Prisma.Decimal(total),
          status: 'ISSUED',
        },
      });
    });
  }

  async function auditActions(tenantId: string): Promise<readonly string[]> {
    return asTenantUser(tenantId, async () => {
      const rows = await prisma.auditLog.findMany({
        where: { tenantId, action: 'payment.reconciliation.run' },
        select: { action: true },
      });
      return rows.map((row) => row.action);
    });
  }

  it('reports zero differences for a captured payment and its invoice, and audits one night', async () => {
    const orderId = await order(MATCH_TENANT, '100.00');
    await capture(MATCH_TENANT, orderId, '100.00');
    await issueInvoice(MATCH_TENANT, orderId, 'INV-RECON-MATCH', '100.00');

    const report = await asTenantUser(MATCH_TENANT, () => service.build(MATCH_TENANT, {}));
    expect(report.rows).toEqual([]);
    expect(report.summary).toMatchObject({
      capturedTotal: '100.00',
      invoicedTotal: '100.00',
      netDifference: '0.00',
      matchedOrderCount: 1,
      differenceCount: 0,
      balanced: true,
    });

    expect(await auditActions(MATCH_TENANT)).toEqual([]);
    const run = await service.runNightly();
    expect(run.tenants).toBeGreaterThanOrEqual(TENANTS.length);
    expect(run.differences).toBeGreaterThanOrEqual(0);
    expect(await auditActions(MATCH_TENANT)).toHaveLength(1);
  });

  it('reports each difference class, and a refund offset by a credit note stays matched', async () => {
    const paidOnly = await order(DIFF_TENANT, '50.00');
    await capture(DIFF_TENANT, paidOnly, '50.00');

    const invoicedOnly = await order(DIFF_TENANT, '75.00');
    await issueInvoice(DIFF_TENANT, invoicedOnly, 'INV-RECON-DIFF-1', '75.00');

    const mismatched = await order(DIFF_TENANT, '100.00');
    await capture(DIFF_TENANT, mismatched, '100.00');
    await issueInvoice(DIFF_TENANT, mismatched, 'INV-RECON-DIFF-2', '99.99');

    const refunded = await order(DIFF_TENANT, '200.00');
    await capture(DIFF_TENANT, refunded, '200.00', true);
    const creditedInvoice = await issueInvoice(DIFF_TENANT, refunded, 'INV-RECON-DIFF-3', '200.00');
    await credit(
      DIFF_TENANT,
      orgs.get(DIFF_TENANT) as string,
      refunded,
      creditedInvoice,
      '200.00',
    );

    const report = await asTenantUser(DIFF_TENANT, () => service.build(DIFF_TENANT, {}));
    expect(report.summary.balanced).toBe(false);
    expect(report.summary.matchedOrderCount).toBe(1);
    expect(report.rows).toHaveLength(3);
    const types = Object.fromEntries(report.rows.map((row) => [row.orderId, row.type]));
    expect(types[mismatched]).toBe('AMOUNT_MISMATCH');
    expect(types[invoicedOnly]).toBe('INVOICE_WITHOUT_PAYMENT');
    expect(types[paidOnly]).toBe('PAYMENT_WITHOUT_INVOICE');
    expect(report.rows.find((row) => row.orderId === mismatched)?.difference).toBe('0.01');
    expect(report.summary.capturedTotal).toBe('150.00'); // 50 + 100, the refund nets to zero
    expect(report.summary.invoicedTotal).toBe('174.99'); // 75 + 99.99, the credited invoice nets to zero

    const run = await service.runNightly();
    expect(run.differences).toBeGreaterThanOrEqual(3);
  });

  it('keeps one tenant out of another tenant\'s report', async () => {
    const report = await asTenantUser(MATCH_TENANT, () => service.build(MATCH_TENANT, {}));
    expect(report.summary.orderCount).toBe(1);
    expect(report.rows).toEqual([]);
  });
});
