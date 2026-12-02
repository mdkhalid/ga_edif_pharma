import type { ReportSummary } from '@medichain/shared-types';

/**
 * Serialises a summary to CSV.
 *
 * The shape is deliberately long rather than wide: one metric per row keeps the
 * file readable in a spreadsheet, survives new statuses being added, and means a
 * new metric is one line here rather than a new column that shifts every cell.
 *
 * Values are quoted and internal quotes doubled per RFC 4180. The current values
 * are numbers, decimal strings and ISO timestamps, none of which need escaping —
 * but a period bound is caller-supplied, and a spreadsheets-first format that
 * only escapes what happens to need it today is one refactor away from CSV
 * injection.
 */
export function summaryToCsv(summary: ReportSummary): string {
  const rows: Array<readonly [string, string]> = [
    ['period.from', summary.period.from ?? ''],
    ['period.to', summary.period.to ?? ''],
    ['orders.total', String(summary.orders.total)],
    ...Object.entries(summary.orders.byStatus)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([status, count]) => [`orders.byStatus.${status}`, String(count)] as const),
    ['orders.totalValue', summary.orders.totalValue],
    ['payments.capturedCount', String(summary.payments.capturedCount)],
    ['payments.capturedTotal', summary.payments.capturedTotal],
    ['payments.refundedTotal', summary.payments.refundedTotal],
    ['invoices.issuedCount', String(summary.invoices.issuedCount)],
    ['invoices.issuedTotal', summary.invoices.issuedTotal],
    ['prescriptions.pendingCount', String(summary.prescriptions.pendingCount)],
  ];

  return ['metric,value', ...rows.map(([key, value]) => `${csvCell(key)},${csvCell(value)}`)].join(
    '\n',
  );
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
