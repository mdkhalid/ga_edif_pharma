import type { DecimalString } from './common';

/**
 * Nightly payment reconciliation (Phase 3, criterion 7).
 *
 * The platform is INR-only and every money figure crosses the wire as a decimal
 * string: a JSON number would lose the paisa that makes a difference real.
 *
 * The two sides are independent on purpose. Paid money comes from the
 * `payment_event` ledger (a `GATEWAY_CAPTURED` event less a full
 * `REFUND_COMPLETED`); billed money comes from issued invoices less issued
 * credit notes. Both are grouped by order — there is no payment id on an
 * invoice and partial invoicing means one order can carry several invoices.
 *
 * This is a *report*, not a posting. It says what does not explain itself; it
 * never moves money or writes to an exposure/AR ledger.
 */

export type ReconciliationDifferenceType =
  | 'PAYMENT_WITHOUT_INVOICE'
  | 'INVOICE_WITHOUT_PAYMENT'
  | 'AMOUNT_MISMATCH';

export interface ReconciliationRow {
  readonly orderId: string;
  readonly type: ReconciliationDifferenceType;
  /** Net captured money for the order, after any completed full refund. */
  readonly paid: DecimalString;
  /** Issued invoice value less issued credit notes for the order. */
  readonly invoiced: DecimalString;
  /** `paid − invoiced`, exactly. */
  readonly difference: DecimalString;
  readonly paymentCount: number;
  readonly invoiceCount: number;
}

export interface PaymentReconciliationReport {
  readonly period: {
    /** ISO 8601, or `null` when unbounded. */
    readonly from: string | null;
    /** ISO 8601, or `null` when unbounded. */
    readonly to: string | null;
  };
  /** One row per order whose paid and billed figures do not explain each other. */
  readonly rows: readonly ReconciliationRow[];
  readonly summary: {
    readonly capturedTotal: DecimalString;
    readonly invoicedTotal: DecimalString;
    /** Sum of `paid − invoiced` over *all* orders, including matched ones. */
    readonly netDifference: DecimalString;
    readonly matchedOrderCount: number;
    readonly differenceCount: number;
    /** True only when no order has an unexplained difference. */
    readonly balanced: boolean;
    readonly orderCount: number;
  };
}
