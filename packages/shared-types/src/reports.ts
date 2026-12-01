import type { DecimalString } from './common';

/**
 * Back-office reporting summary (B2, read-only).
 *
 * Every figure is computed from tenant-scoped persisted rows; there is no live
 * gateway call and no write route. Money is sent as decimal strings for the
 * same reason prices are: a `Decimal(18,4)` routed through a JSON number loses
 * precision, and a wrong total in a report is not a display bug.
 */
export interface ReportPeriod {
  /** ISO 8601, or `null` when the report is unbounded. */
  readonly from: string | null;
  /** ISO 8601, or `null` when the report is unbounded. */
  readonly to: string | null;
}

export interface OrderStats {
  readonly total: number;
  readonly byStatus: Readonly<Record<string, number>>;
  readonly totalValue: DecimalString;
}

export interface PaymentStats {
  readonly capturedCount: number;
  readonly capturedTotal: DecimalString;
  readonly refundedTotal: DecimalString;
}

export interface InvoiceStats {
  readonly issuedCount: number;
  readonly issuedTotal: DecimalString;
}

export interface PrescriptionStats {
  readonly pendingCount: number;
}

export interface ReportSummary {
  readonly period: ReportPeriod;
  readonly orders: OrderStats;
  readonly payments: PaymentStats;
  readonly invoices: InvoiceStats;
  readonly prescriptions: PrescriptionStats;
}
