import { Prisma } from '@prisma/client';

import type {
  DecimalString,
  Gstr1Comparison,
  Gstr1Report,
  Gstr1Row,
} from '@medichain/shared-types';

import { paisa } from '../../pricing';

/** Anything that renders itself as an exact decimal — Prisma's `Decimal` does. */
export interface DecimalLike {
  toString(): string;
}

export interface Gstr1InvoiceLineInput {
  readonly taxRate: DecimalLike;
  readonly taxableValue: DecimalLike;
  readonly cgst: DecimalLike;
  readonly sgst: DecimalLike;
  readonly igst: DecimalLike;
}

export interface Gstr1InvoiceInput {
  readonly invoiceNumber: string;
  readonly invoiceDate: Date;
  readonly total: DecimalLike;
  readonly customerStateCode: string | null;
  readonly organisation: {
    readonly legalName: string;
    readonly gstin: string | null;
  };
  readonly lines: readonly Gstr1InvoiceLineInput[];
}

/** The same window summed from the invoice header columns. */
export interface Gstr1RegisterTotals {
  readonly invoiceCount: number;
  readonly taxableAmount: DecimalLike | null;
  readonly totalTax: DecimalLike | null;
  readonly total: DecimalLike | null;
}

/**
 * Builds GSTR-1 section 4A from invoice rows.
 *
 * Pure: given the same register rows it always produces the same sheet, which
 * is what makes the reconciliation meaningful. The rows are grouped per
 * `invoice × rate` (how a GSTR-1 is filed), and the invoice's own total is
 * split across its rate rows so the rows sum back to the header exactly —
 * round-off lands on the last row.
 *
 * The reconciliation is computed from two different sources: the rows (from
 * `invoice_line`) and the register (from the invoice header). Computing both
 * from the same columns would always balance and prove nothing.
 */
export function buildGstr1(
  period: { readonly from: string | null; readonly to: string | null },
  invoices: readonly Gstr1InvoiceInput[],
  register: Gstr1RegisterTotals,
): Gstr1Report {
  const rows: Gstr1Row[] = [];
  let missingGstinCount = 0;

  for (const invoice of invoices) {
    if (invoice.organisation.gstin === null) missingGstinCount += 1;

    const byRate = new Map<
      string,
      { taxable: Prisma.Decimal; cgst: Prisma.Decimal; sgst: Prisma.Decimal; igst: Prisma.Decimal }
    >();

    for (const line of invoice.lines) {
      const rate = line.taxRate.toString();
      const acc =
        byRate.get(rate) ??
        {
          taxable: new Prisma.Decimal(0),
          cgst: new Prisma.Decimal(0),
          sgst: new Prisma.Decimal(0),
          igst: new Prisma.Decimal(0),
        };
      acc.taxable = acc.taxable.plus(new Prisma.Decimal(line.taxableValue.toString()));
      acc.cgst = acc.cgst.plus(new Prisma.Decimal(line.cgst.toString()));
      acc.sgst = acc.sgst.plus(new Prisma.Decimal(line.sgst.toString()));
      acc.igst = acc.igst.plus(new Prisma.Decimal(line.igst.toString()));
      byRate.set(rate, acc);
    }

    const entries = [...byRate.entries()];
    const total = new Prisma.Decimal(invoice.total.toString());
    let allocated = new Prisma.Decimal(0);

    for (const [index, [rate, sums]] of entries.entries()) {
      const isLast = index === entries.length - 1;
      const base = sums.taxable.plus(sums.cgst).plus(sums.sgst).plus(sums.igst);
      const value = isLast ? total.minus(allocated) : base;
      allocated = allocated.plus(value);

      rows.push({
        recipientGstin: invoice.organisation.gstin,
        recipientName: invoice.organisation.legalName,
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate.toISOString(),
        invoiceValue: paisa(value),
        placeOfSupply: invoice.customerStateCode,
        reverseCharge: 'N',
        rate,
        taxableValue: paisa(sums.taxable),
        cgst: paisa(sums.cgst),
        sgst: paisa(sums.sgst),
        igst: paisa(sums.igst),
      });
    }
  }

  const taxable = compare(
    sum(rows, (row) => row.taxableValue),
    paisa(register.taxableAmount?.toString() ?? 0),
  );
  const totalTax = compare(
    sum(rows, (row) => sumTax(row)),
    paisa(register.totalTax?.toString() ?? 0),
  );
  const invoiceValue = compare(
    sum(rows, (row) => row.invoiceValue),
    paisa(register.total?.toString() ?? 0),
  );

  return {
    period,
    rows,
    reconciliation: {
      invoiceCount: register.invoiceCount,
      rowCount: rows.length,
      taxable,
      totalTax,
      invoiceValue,
      missingGstinCount,
      balanced:
        taxable.matches && totalTax.matches && invoiceValue.matches && missingGstinCount === 0,
    },
  };
}

/** RFC 4180 CSV of the 4A rows. Every cell is quoted, including numbers. */
export function gstr1ToCsv(report: Gstr1Report): string {
  const header = [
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
  ];

  const lines = report.rows.map((row) =>
    [
      row.recipientGstin ?? '',
      row.recipientName,
      row.invoiceNumber,
      row.invoiceDate,
      row.invoiceValue,
      row.placeOfSupply ?? '',
      row.reverseCharge,
      row.rate,
      row.taxableValue,
      row.cgst,
      row.sgst,
      row.igst,
    ]
      .map(cell)
      .join(','),
  );

  return [header.map(cell).join(','), ...lines].join('\n');
}

function cell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function sum(rows: readonly Gstr1Row[], pick: (row: Gstr1Row) => DecimalString): DecimalString {
  return paisa(rows.reduce((acc, row) => acc.plus(new Prisma.Decimal(pick(row))), new Prisma.Decimal(0)));
}

function sumTax(row: Gstr1Row): DecimalString {
  return paisa(new Prisma.Decimal(row.cgst).plus(row.sgst).plus(row.igst));
}

function compare(left: DecimalString, right: DecimalString): Gstr1Comparison {
  const difference = new Prisma.Decimal(left).minus(right);
  return {
    gstr1: left,
    register: right,
    difference: paisa(difference),
    matches: difference.isZero(),
  };
}
