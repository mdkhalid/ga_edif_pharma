import { Prisma } from '@prisma/client';

import {
  buildGstr1,
  gstr1ToCsv,
  type Gstr1InvoiceInput,
  type Gstr1RegisterTotals,
} from '../../src/modules/reporting/domain/gstr1';

const PERIOD = { from: null, to: null };

function d(value: string | number): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

function line(rate: string, taxable: string, ratePercent: string) {
  // Split the tax the way the invoice builder does, so the fixture is realistic.
  const tax = d(taxable).times(ratePercent).div(100).toDecimalPlaces(2);
  const half = tax.div(2).toDecimalPlaces(2);
  return {
    taxRate: d(rate),
    taxableValue: d(taxable),
    cgst: half,
    sgst: half,
    igst: d(0),
  };
}

function invoice(overrides: Partial<Gstr1InvoiceInput> = {}): Gstr1InvoiceInput {
  return {
    invoiceNumber: 'INV/2026-27/000001',
    invoiceDate: new Date('2026-12-01T10:00:00.000Z'),
    total: d('112.00'),
    customerStateCode: '27',
    organisation: { legalName: 'Asha Pharmacy', gstin: '27AAAAA0000A1Z5' },
    lines: [line('12', '100', '12')],
    ...overrides,
  };
}

/** Totals the way the invoice register would report them for these invoices. */
function registerOf(invoices: readonly Gstr1InvoiceInput[]): Gstr1RegisterTotals {
  let taxable = d(0);
  let tax = d(0);
  let total = d(0);
  for (const inv of invoices) {
    for (const l of inv.lines) {
      taxable = taxable.plus(new Prisma.Decimal(l.taxableValue.toString()));
      tax = tax
        .plus(new Prisma.Decimal(l.cgst.toString()))
        .plus(new Prisma.Decimal(l.sgst.toString()))
        .plus(new Prisma.Decimal(l.igst.toString()));
    }
    total = total.plus(new Prisma.Decimal(inv.total.toString()));
  }
  return {
    invoiceCount: invoices.length,
    taxableAmount: taxable,
    totalTax: tax,
    total,
  };
}

describe('buildGstr1 — the 4A rows', () => {
  it('emits one row per invoice and rate with the recipient and place of supply', () => {
    const inv = invoice();
    const report = buildGstr1(PERIOD, [inv], registerOf([inv]));

    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toEqual({
      recipientGstin: '27AAAAA0000A1Z5',
      recipientName: 'Asha Pharmacy',
      invoiceNumber: 'INV/2026-27/000001',
      invoiceDate: '2026-12-01T10:00:00.000Z',
      invoiceValue: '112.00',
      placeOfSupply: '27',
      reverseCharge: 'N',
      rate: '12',
      taxableValue: '100.00',
      cgst: '6.00',
      sgst: '6.00',
      igst: '0.00',
    });
  });

  it('splits an invoice that mixes rates into one row per rate', () => {
    const inv = invoice({
      total: d('236.00'),
      lines: [line('12', '100', '12'), line('5', '100', '5')],
    });
    const report = buildGstr1(PERIOD, [inv], registerOf([inv]));

    expect(report.rows.map((row) => row.rate)).toEqual(['12', '5']);
    // 12% → 112.00, 5% → 105.00, and the header is 236.00: the last row takes
    // the 19.00 remainder from the header total rather than inventing it.
    expect(report.rows[0]?.invoiceValue).toBe('112.00');
    expect(report.rows[1]?.invoiceValue).toBe('124.00');
    const value = report.rows.reduce((acc, row) => acc.plus(row.invoiceValue), d(0));
    expect(value.toString()).toBe('236');
  });

  it('flags an invoice whose buyer has no GSTIN instead of emitting a blank silently', () => {
    const inv = invoice({ organisation: { legalName: 'Walk-in Buyer', gstin: null } });
    const report = buildGstr1(PERIOD, [inv], registerOf([inv]));

    expect(report.rows[0]?.recipientGstin).toBeNull();
    expect(report.reconciliation.missingGstinCount).toBe(1);
    expect(report.reconciliation.balanced).toBe(false);
  });
});

describe('buildGstr1 — the reconciliation is a real check', () => {
  it('balances when the rows and the register agree, to the paisa', () => {
    const invoices = [invoice(), invoice({ invoiceNumber: 'INV/2026-27/000002' })];
    const report = buildGstr1(PERIOD, invoices, registerOf(invoices));

    expect(report.reconciliation.taxable).toEqual({
      gstr1: '200.00',
      register: '200.00',
      difference: '0.00',
      matches: true,
    });
    expect(report.reconciliation.totalTax).toEqual({
      gstr1: '24.00',
      register: '24.00',
      difference: '0.00',
      matches: true,
    });
    expect(report.reconciliation.invoiceValue.difference).toBe('0.00');
    expect(report.reconciliation.balanced).toBe(true);
  });

  it('reports a one-paisa difference from the register rather than hiding it', () => {
    const inv = invoice();
    const register = registerOf([inv]);
    const report = buildGstr1(
      PERIOD,
      [inv],
      // A register whose total tax is a paisa higher: a real filing defect.
      { ...register, totalTax: new Prisma.Decimal(register.totalTax?.toString() ?? 0).plus('0.01') },
    );

    expect(report.reconciliation.totalTax.difference).toBe('-0.01');
    expect(report.reconciliation.totalTax.matches).toBe(false);
    expect(report.reconciliation.balanced).toBe(false);
    // The other two comparisons still balance, so the report points at the one
    // figure that is wrong rather than failing wholesale.
    expect(report.reconciliation.taxable.matches).toBe(true);
  });

  it('detects a register invoice the rows did not produce', () => {
    const inv = invoice();
    const register = { ...registerOf([inv]), invoiceCount: 2 };
    const report = buildGstr1(PERIOD, [inv], register);

    expect(report.reconciliation.invoiceCount).toBe(2);
    expect(report.reconciliation.rowCount).toBe(1);
  });

  it('handles an empty register without dividing by anything', () => {
    const report = buildGstr1(PERIOD, [], {
      invoiceCount: 0,
      taxableAmount: null,
      totalTax: null,
      total: null,
    });

    expect(report.rows).toEqual([]);
    expect(report.reconciliation).toMatchObject({
      invoiceCount: 0,
      rowCount: 0,
      missingGstinCount: 0,
      balanced: true,
    });
    expect(report.reconciliation.taxable.difference).toBe('0.00');
  });
});

describe('gstr1ToCsv', () => {
  it('writes a header and one line per row, every cell quoted', () => {
    const inv = invoice();
    const csv = gstr1ToCsv(buildGstr1(PERIOD, [inv], registerOf([inv])));
    const [header, row] = csv.split('\n');

    expect(header).toBe(
      [
        'recipient_gstin',
        'recipient_name',
        'invoice_number',
        'invoice_date',
        'invoice_value',
        'place_of_supply',
        'reverse_charge',
        'rate',
        'taxable_value',
        'cgst',
        'sgst',
        'igst',
      ]
        .map((cell) => `"${cell}"`)
        .join(','),
    );
    expect(row).toContain('"27AAAAA0000A1Z5"');
    expect(row).toContain('"112.00"');
  });

  it('escapes a recipient name containing a comma and a quote', () => {
    const inv = invoice({
      organisation: { legalName: 'Asha, "The" Pharmacy', gstin: '27AAAAA0000A1Z5' },
    });
    const csv = gstr1ToCsv(buildGstr1(PERIOD, [inv], registerOf([inv])));

    expect(csv).toContain('"Asha, ""The"" Pharmacy"');
  });
});
