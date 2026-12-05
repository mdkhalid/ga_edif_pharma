import { Prisma } from '@prisma/client';

import { requestContext } from '../../src/common/context/request-context';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { Gstr1Service } from '../../src/modules/reporting/application/gstr1.service';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * GSTR-1 against a real database — the Phase 3 exit criterion:
 *
 *   "GSTR-1 export matches the invoice register to the paisa."
 *
 * The unit spec pins the arithmetic on hand-written rows. This one proves the
 * query reads what the register actually stores: issued invoices in the window,
 * cancelled ones excluded, lines grouped by rate, and the reconciliation
 * balanced to `0.00`.
 */

const TENANT_ID = 'c0000000-0000-4000-8000-0000000000c3';
const TENANT_CODE = 'GSTR1-SPEC';
const ORG = 'c1000000-0000-4000-8000-000000000001';

describe('GSTR-1 (integration)', () => {
  let prisma: ExtendedPrismaClient;
  let gstr1: Gstr1Service;
  let productId: string;
  let secondProductId: string;

  beforeAll(async () => {
    prisma = createTestPrisma();
    gstr1 = new Gstr1Service(prisma);
    await dropTenant();
    await prisma.tenant.create({
      data: { id: TENANT_ID, code: TENANT_CODE, name: 'GSTR-1 Spec', stateCode: '27' },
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
        await tx.invoiceLine.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.invoice.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.product.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.organisation.deleteMany({ where: { tenantId: TENANT_ID } });
        await tx.tenant.deleteMany({ where: { id: TENANT_ID } });
      });
    }, 'gstr1-spec-teardown');
  }

  async function createFixtures(): Promise<void> {
    await asTenantUser(TENANT_ID, async () => {
      await prisma.organisation.create({
        data: {
          id: ORG,
          tenantId: TENANT_ID,
          type: 'PHARMACY',
          legalName: 'GSTR-1 Spec Buyer',
          status: 'ACTIVE',
          stateCode: '27',
          gstin: '27AAAAA0000A1Z5',
        },
      });

      const product = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'GSTR-1 Spec Product',
          schedule: 'OTC',
          hsnCode: '30049099',
          gstRate: new Prisma.Decimal(12),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });
      productId = product.id;

      // `invoice_line` is unique per (invoice, product), so the two-rate invoice
      // below needs a second product.
      const secondProduct = await prisma.product.create({
        data: {
          tenantId: TENANT_ID,
          name: 'GSTR-1 Spec Product 2',
          schedule: 'OTC',
          hsnCode: '30049098',
          gstRate: new Prisma.Decimal(5),
          price: new Prisma.Decimal(100),
        },
        select: { id: true },
      });
      secondProductId = secondProduct.id;

      // Invoice 1 — one 12% line, 100 taxable, CGST/SGST 6+6, total 112.
      const first = await prisma.invoice.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: ORG,
          invoiceNumber: 'INV/2026-27/000001',
          invoiceDate: new Date('2026-12-01T10:00:00.000Z'),
          fiscalYear: '2026-27',
          gstType: 'CGST_SGST',
          supplierStateCode: '27',
          customerStateCode: '27',
          taxableAmount: new Prisma.Decimal(100),
          cgst: new Prisma.Decimal(6),
          sgst: new Prisma.Decimal(6),
          igst: new Prisma.Decimal(0),
          totalTax: new Prisma.Decimal(12),
          roundOff: new Prisma.Decimal(0),
          total: new Prisma.Decimal(112),
          status: 'ISSUED',
        },
        select: { id: true },
      });
      await prisma.invoiceLine.create({
        data: {
          tenantId: TENANT_ID,
          invoiceId: first.id,
          productId,
          hsnCode: '30049099',
          taxRate: new Prisma.Decimal(12),
          quantity: new Prisma.Decimal(1),
          taxableValue: new Prisma.Decimal(100),
          cgst: new Prisma.Decimal(6),
          sgst: new Prisma.Decimal(6),
          igst: new Prisma.Decimal(0),
          lineTotal: new Prisma.Decimal(112),
          description: 'Dolo 650mg',
        },
      });

      // Invoice 2 — two rates (12% and 5%), IGST because the buyer is in another
      // state. 100×12% = 12 and 100×5% = 5, so taxable 200, tax 17, total 217.
      const second = await prisma.invoice.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: ORG,
          invoiceNumber: 'INV/2026-27/000002',
          invoiceDate: new Date('2026-12-02T10:00:00.000Z'),
          fiscalYear: '2026-27',
          gstType: 'IGST',
          supplierStateCode: '27',
          customerStateCode: '29',
          taxableAmount: new Prisma.Decimal(200),
          cgst: new Prisma.Decimal(0),
          sgst: new Prisma.Decimal(0),
          igst: new Prisma.Decimal(17),
          totalTax: new Prisma.Decimal(17),
          roundOff: new Prisma.Decimal(0),
          total: new Prisma.Decimal(217),
          status: 'ISSUED',
        },
        select: { id: true },
      });
      await prisma.invoiceLine.createMany({
        data: [
          {
            tenantId: TENANT_ID,
            invoiceId: second.id,
            productId,
            hsnCode: '30049099',
            taxRate: new Prisma.Decimal(12),
            quantity: new Prisma.Decimal(1),
            taxableValue: new Prisma.Decimal(100),
            cgst: new Prisma.Decimal(0),
            sgst: new Prisma.Decimal(0),
            igst: new Prisma.Decimal(12),
            lineTotal: new Prisma.Decimal(112),
            description: 'Dolo 650mg',
          },
          {
            tenantId: TENANT_ID,
            invoiceId: second.id,
            productId: secondProductId,
            hsnCode: '30049098',
            taxRate: new Prisma.Decimal(5),
            quantity: new Prisma.Decimal(1),
            taxableValue: new Prisma.Decimal(100),
            cgst: new Prisma.Decimal(0),
            sgst: new Prisma.Decimal(0),
            igst: new Prisma.Decimal(5),
            lineTotal: new Prisma.Decimal(105),
            description: 'Crocin',
          },
        ],
      });

      // A cancelled invoice is not a supply and must not appear in the section
      // or in the register comparison.
      await prisma.invoice.create({
        data: {
          tenantId: TENANT_ID,
          organisationId: ORG,
          invoiceNumber: 'INV/2026-27/000003',
          invoiceDate: new Date('2026-12-03T10:00:00.000Z'),
          fiscalYear: '2026-27',
          gstType: 'CGST_SGST',
          supplierStateCode: '27',
          customerStateCode: '27',
          taxableAmount: new Prisma.Decimal(999),
          cgst: new Prisma.Decimal(0),
          sgst: new Prisma.Decimal(0),
          igst: new Prisma.Decimal(0),
          totalTax: new Prisma.Decimal(0),
          roundOff: new Prisma.Decimal(0),
          total: new Prisma.Decimal(999),
          status: 'CANCELLED',
        },
      });
    });
  }

  it('produces one 4A row per invoice and rate, reconciled to the paisa', async () => {
    const report = await asTenantUser(TENANT_ID, async () => gstr1.build(TENANT_ID, {}));

    // Two issued invoices; the cancelled one is excluded.
    expect(report.reconciliation.invoiceCount).toBe(2);
    expect(report.rows).toHaveLength(3);
    expect(report.rows.map((row) => row.rate).sort()).toEqual(['12', '12', '5']);
    expect(report.rows.every((row) => row.recipientGstin === '27AAAAA0000A1Z5')).toBe(true);

    // Both directions of the reconciliation agree, to the paisa.
    expect(report.reconciliation).toMatchObject({
      missingGstinCount: 0,
      balanced: true,
      taxable: { gstr1: '300.00', register: '300.00', difference: '0.00', matches: true },
      totalTax: { gstr1: '29.00', register: '29.00', difference: '0.00', matches: true },
      invoiceValue: { gstr1: '329.00', register: '329.00', difference: '0.00', matches: true },
    });

    // The two-rate invoice split into exactly two rows, one per rate.
    const secondInvoice = report.rows.filter(
      (row) => row.invoiceNumber === 'INV/2026-27/000002',
    );
    expect(secondInvoice).toHaveLength(2);
    expect(secondInvoice.reduce((acc, row) => acc + Number(row.invoiceValue), 0)).toBe(217);
  });

  it('excludes a window that contains no invoices', async () => {
    const report = await asTenantUser(TENANT_ID, async () =>
      gstr1.build(TENANT_ID, {
        from: '2027-01-01T00:00:00.000Z',
        to: '2027-01-31T23:59:59.999Z',
      }),
    );

    expect(report.rows).toEqual([]);
    expect(report.reconciliation.invoiceCount).toBe(0);
    expect(report.reconciliation.balanced).toBe(true);
  });

  it('serves the same report through a second (replica-shaped) tenant-scoped client', async () => {
    const replica = createTestPrisma();
    try {
      const replicaService = new Gstr1Service(replica);
      const report = await asTenantUser(TENANT_ID, async () => replicaService.build(TENANT_ID, {}));
      expect(report.reconciliation.invoiceCount).toBe(2);
      expect(report.reconciliation.balanced).toBe(true);
      expect(report.reconciliation.invoiceValue.register).toBe('329.00');
    } finally {
      await replica.$disconnect();
    }
  });
});