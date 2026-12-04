import { Prisma } from '@prisma/client';

import type {
  PaymentReconciliationReport,
  ReconciliationRow,
} from '@medichain/shared-types';

import { paisa } from '../../pricing';

/** Anything that renders itself as an exact decimal — Prisma's `Decimal` does. */
export interface DecimalLike {
  toString(): string;
}

export interface ReconciliationEventInput {
  readonly type: string;
  readonly amount: DecimalLike;
  /** The service supplies events chronologically; the last event wins. */
  readonly createdAt: Date;
}

export interface ReconciliationPaymentInput {
  readonly orderId: string;
  readonly events: readonly ReconciliationEventInput[];
}

export interface ReconciliationInvoiceInput {
  readonly id: string;
  readonly orderId: string | null;
  readonly invoiceNumber: string;
  readonly total: DecimalLike;
}

export interface ReconciliationCreditNoteInput {
  /** Null when the original invoice was removed; such a note cannot be netted. */
  readonly invoiceId: string | null;
  readonly total: DecimalLike;
}

/**
 * Reconciles the payment ledger to the invoice register (Phase 3).
 *
 * Pure: the same rows always produce the same report, so a difference is a
 * property of the data and not of the order in which queries happened to land.
 *
 * ## The two sides
 *
 * - **Paid**: the *last* `GATEWAY_CAPTURED` event less the *last*
 *   `REFUND_COMPLETED` event per payment. The ledger is the source of truth;
 *   `payment.status` is only its projection. A payment with no capture never
 *   brought money in, so it is not a reconciliation item at all.
 * - **Billed**: issued invoice totals less issued credit notes, grouped by
 *   order. Partial invoices sum; a cancelled invoice is not a supply.
 *
 * Only orders present on one or both sides are reported. A matched order is
 * counted but produces no row — a nightly report that lists every order would
 * bury the handful that need attention.
 */
export function buildPaymentReconciliation(
  period: { readonly from: string | null; readonly to: string | null },
  payments: readonly ReconciliationPaymentInput[],
  invoices: readonly ReconciliationInvoiceInput[],
  creditNotes: readonly ReconciliationCreditNoteInput[],
): PaymentReconciliationReport {
  const credits = new Map<string, Prisma.Decimal>();
  for (const note of creditNotes) {
    if (note.invoiceId === null) continue;
    credits.set(
      note.invoiceId,
      (credits.get(note.invoiceId) ?? new Prisma.Decimal(0)).plus(decimal(note.total)),
    );
  }

  interface Side {
    readonly total: Prisma.Decimal;
    readonly count: number;
  }
  const paid = new Map<string, Side>();
  const billed = new Map<string, Side>();

  for (const payment of payments) {
    let captured: Prisma.Decimal | null = null;
    let refunded: Prisma.Decimal | null = null;
    for (const event of payment.events) {
      if (event.type === 'GATEWAY_CAPTURED') captured = decimal(event.amount);
      if (event.type === 'REFUND_COMPLETED') refunded = decimal(event.amount);
    }
    if (captured === null) continue; // No money ever came in.

    const net = captured.minus(refunded ?? new Prisma.Decimal(0));
    const previous = paid.get(payment.orderId);
    paid.set(payment.orderId, {
      total: (previous?.total ?? new Prisma.Decimal(0)).plus(net),
      count: (previous?.count ?? 0) + 1,
    });
  }

  for (const invoice of invoices) {
    if (invoice.orderId === null) continue;
    const net = decimal(invoice.total).minus(credits.get(invoice.id) ?? new Prisma.Decimal(0));
    const previous = billed.get(invoice.orderId);
    billed.set(invoice.orderId, {
      total: (previous?.total ?? new Prisma.Decimal(0)).plus(net),
      count: (previous?.count ?? 0) + 1,
    });
  }

  const orderIds = [...new Set([...paid.keys(), ...billed.keys()])].sort();
  const rows: ReconciliationRow[] = [];
  let matchedOrderCount = 0;
  let capturedTotal = new Prisma.Decimal(0);
  let invoicedTotal = new Prisma.Decimal(0);

  for (const orderId of orderIds) {
    const paidSide = paid.get(orderId);
    const billedSide = billed.get(orderId);
    const paidValue = paidSide?.total ?? new Prisma.Decimal(0);
    const billedValue = billedSide?.total ?? new Prisma.Decimal(0);
    const paymentCount = paidSide?.count ?? 0;
    const invoiceCount = billedSide?.count ?? 0;
    const difference = paidValue.minus(billedValue);

    capturedTotal = capturedTotal.plus(paidValue);
    invoicedTotal = invoicedTotal.plus(billedValue);

    const type = classify(paymentCount, invoiceCount, difference);
    if (type === null) {
      matchedOrderCount += 1;
      continue;
    }
    rows.push({
      orderId,
      type,
      paid: paisa(paidValue),
      invoiced: paisa(billedValue),
      difference: paisa(difference),
      paymentCount,
      invoiceCount,
    });
  }

  return {
    period,
    rows,
    summary: {
      capturedTotal: paisa(capturedTotal),
      invoicedTotal: paisa(invoicedTotal),
      netDifference: paisa(capturedTotal.minus(invoicedTotal)),
      matchedOrderCount,
      differenceCount: rows.length,
      balanced: rows.length === 0,
      orderCount: orderIds.length,
    },
  };
}

function classify(
  paymentCount: number,
  invoiceCount: number,
  difference: Prisma.Decimal,
): ReconciliationRow['type'] | null {
  if (paymentCount > 0 && invoiceCount === 0) return 'PAYMENT_WITHOUT_INVOICE';
  if (paymentCount === 0 && invoiceCount > 0) return 'INVOICE_WITHOUT_PAYMENT';
  return difference.isZero() ? null : 'AMOUNT_MISMATCH';
}

function decimal(value: DecimalLike): Prisma.Decimal {
  return new Prisma.Decimal(value.toString());
}

/** RFC 4180 CSV of the unexplained rows. Every cell is quoted. */
export function reconciliationToCsv(report: PaymentReconciliationReport): string {
  const header = [
    'order_id',
    'type',
    'paid',
    'invoiced',
    'difference',
    'payment_count',
    'invoice_count',
  ];
  const lines = report.rows.map((row) =>
    [
      row.orderId,
      row.type,
      row.paid,
      row.invoiced,
      row.difference,
      String(row.paymentCount),
      String(row.invoiceCount),
    ]
      .map(cell)
      .join(','),
  );
  return [header.map(cell).join(','), ...lines].join('\n');
}

function cell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
