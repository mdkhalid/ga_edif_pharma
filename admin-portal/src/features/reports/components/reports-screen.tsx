'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, createReportsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import {
  Capability,
  type Gstr1Report,
  type PaymentReconciliationReport,
  type ReportSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

/** A date input is local and date-only; the API wants inclusive ISO bounds. */
function toIso(value: string, endOfDay: boolean): string | undefined {
  if (value === '') return undefined;
  return `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`;
}

/** Saves the server-produced CSV locally without another round trip. */
function downloadCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatMoney(value: string): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(value));
}

/**
 * Read-only management summary (B2).
 *
 * Every figure is a database aggregate from this tenant only. The CSV export is
 * a separate capability (`report:export`) with a different bulk-disclosure risk,
 * so the button appears only when the caller holds it; the API re-checks.
 */
export function ReportsScreen() {
  const { can } = usePermission();
  const canExport = can(Capability.REPORT_EXPORT);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);

  const exportCsv = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createReportsApi(client).exportCsv({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
    onMutate: () => setExportError(null),
    onSuccess: (csv) => downloadCsv(csv, 'report-summary.csv'),
    onError: (error) =>
      setExportError(error instanceof ApiError ? error.message : 'The export failed.'),
  });

  const exportGstr1 = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createReportsApi(client).exportGstr1({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
    onMutate: () => setExportError(null),
    onSuccess: (csv) => downloadCsv(csv, 'gstr1-b2b.csv'),
    onError: (error) =>
      setExportError(error instanceof ApiError ? error.message : 'The export failed.'),
  });

  const gstr1 = useQuery({
    queryKey: ['reports', 'gstr1', from, to],
    queryFn: () =>
      callAuthed((client) =>
        createReportsApi(client).gstr1({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
  });

  const exportReconciliation = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createReportsApi(client).exportReconciliation({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
    onMutate: () => setExportError(null),
    onSuccess: (csv) => downloadCsv(csv, 'payment-reconciliation.csv'),
    onError: (error) =>
      setExportError(error instanceof ApiError ? error.message : 'The export failed.'),
  });

  const reconciliation = useQuery({
    queryKey: ['reports', 'payment-reconciliation', from, to],
    queryFn: () =>
      callAuthed((client) =>
        createReportsApi(client).reconciliation({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
  });

  const report = useQuery({
    queryKey: ['reports', 'summary', from, to],
    queryFn: () =>
      callAuthed((client) =>
        createReportsApi(client).summary({
          from: toIso(from, false),
          to: toIso(to, true),
        }),
      ),
  });

  if (report.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (report.isError || report.data === undefined) {
    const forbidden = report.error instanceof ApiError && report.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load the report</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the report:read capability.'
              : 'Check the date window below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Aggregates from this tenant&apos;s persisted orders, payments, invoices and
          prescriptions. Money is stored as exact decimals; the formatting below is for
          display only.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFrom(String(form.get('from') ?? ''));
          setTo(String(form.get('to') ?? ''));
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="report-from">
            From
          </label>
          <input
            id="report-from"
            name="from"
            type="date"
            defaultValue={from}
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="report-to">
            To
          </label>
          <input
            id="report-to"
            name="to"
            type="date"
            defaultValue={to}
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <Button size="sm" type="submit">
          Apply
        </Button>
        {canExport ? (
          <Button
            size="sm"
            variant="secondary"
            type="button"
            disabled={exportCsv.isPending}
            onClick={() => exportCsv.mutate()}
          >
            {exportCsv.isPending ? 'Exporting…' : 'Export CSV'}
          </Button>
        ) : null}
      </form>

      {exportError !== null ? (
        <Card>
          <CardHeader>
            <CardTitle>Export failed</CardTitle>
            <CardDescription>{exportError}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <Summary data={report.data} />

      <Gstr1Panel
        report={gstr1.data}
        pending={gstr1.isPending}
        failed={gstr1.isError}
        canExport={canExport}
        exporting={exportGstr1.isPending}
        onExport={() => exportGstr1.mutate()}
      />

      <ReconciliationPanel
        report={reconciliation.data}
        pending={reconciliation.isPending}
        failed={reconciliation.isError}
        canExport={canExport}
        exporting={exportReconciliation.isPending}
        onExport={() => exportReconciliation.mutate()}
      />
    </div>
  );
}

/**
 * Nightly payment reconciliation, read on demand.
 *
 * The night's claim is checkable here: the panel shows how many orders matched
 * and lists only the ones that did not. This is a report, not a posting — there
 * is no button that moves money or changes an exposure.
 */
function ReconciliationPanel({
  report,
  pending,
  failed,
  canExport,
  exporting,
  onExport,
}: {
  report: PaymentReconciliationReport | undefined;
  pending: boolean;
  failed: boolean;
  canExport: boolean;
  exporting: boolean;
  onExport: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment reconciliation</CardTitle>
        <CardDescription>
          Captured money from the payment ledger against issued invoices less
          credit notes, grouped by order. Differences are reported to the paisa;
          nothing is posted.
        </CardDescription>
      </CardHeader>

      <div className="space-y-3 px-6 pb-6">
        {pending ? (
          <div className="h-12 animate-pulse rounded bg-slate-200" />
        ) : failed || report === undefined ? (
          <p className="text-sm text-slate-500">Could not build the reconciliation report.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span
                className={`rounded-full px-2 py-1 text-xs ring-1 ${
                  report.summary.balanced
                    ? 'bg-green-50 text-green-700 ring-green-600/20'
                    : 'bg-amber-50 text-amber-700 ring-amber-600/20'
                }`}
              >
                {report.summary.balanced ? 'all explained' : 'needs attention'}
              </span>
              <span className="text-slate-600">
                {report.summary.orderCount} order{report.summary.orderCount === 1 ? '' : 's'} ·{' '}
                {report.summary.matchedOrderCount} matched ·{' '}
                {report.summary.differenceCount} unexplained
              </span>
              <span className="text-slate-600">
                captured ₹{report.summary.capturedTotal} · billed ₹
                {report.summary.invoicedTotal} · net ₹{report.summary.netDifference}
              </span>
            </div>

            <table className="w-full border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-2">Order</th>
                  <th className="p-2">Difference</th>
                  <th className="p-2">Paid</th>
                  <th className="p-2">Invoiced</th>
                  <th className="p-2">Δ (paid − invoiced)</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.length === 0 ? (
                  <tr>
                    <td className="p-2 text-slate-500" colSpan={5}>
                      No unexplained orders in this window.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row) => (
                    <tr key={row.orderId} className="border-t border-slate-200">
                      <td className="p-2 font-mono text-xs">{row.orderId.slice(0, 8)}</td>
                      <td className="p-2 text-amber-700">{row.type.toLowerCase().replaceAll('_', ' ')}</td>
                      <td className="p-2">₹{row.paid}</td>
                      <td className="p-2">₹{row.invoiced}</td>
                      <td className="p-2 text-red-700">₹{row.difference}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {canExport ? (
              <Button
                size="sm"
                variant="secondary"
                type="button"
                disabled={exporting}
                onClick={onExport}
              >
                {exporting ? 'Exporting…' : 'Export reconciliation CSV'}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

/**
 * GSTR-1 B2B section 4A.
 *
 * The reconciliation is the point of this panel: the rows are built from
 * `invoice_line`, the "register" side from the invoice header, and the two are
 * compared to the paisa. A difference means the export must not be filed, so the
 * state is shown plainly rather than left to the CSV.
 */
function Gstr1Panel({
  report,
  pending,
  failed,
  canExport,
  exporting,
  onExport,
}: {
  report: Gstr1Report | undefined;
  pending: boolean;
  failed: boolean;
  canExport: boolean;
  exporting: boolean;
  onExport: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>GSTR-1 (B2B section 4A)</CardTitle>
        <CardDescription>
          Rate-wise outward supplies from this tenant&apos;s issued invoices, reconciled
          against the invoice register. Round-off is included in the invoice value.
        </CardDescription>
      </CardHeader>

      <div className="space-y-3 px-6 pb-6">
        {pending ? (
          <div className="h-12 animate-pulse rounded bg-slate-200" />
        ) : failed || report === undefined ? (
          <p className="text-sm text-slate-500">Could not build the GSTR-1 report.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span
                className={`rounded-full px-2 py-1 text-xs ring-1 ${
                  report.reconciliation.balanced
                    ? 'bg-green-50 text-green-700 ring-green-600/20'
                    : 'bg-amber-50 text-amber-700 ring-amber-600/20'
                }`}
              >
                {report.reconciliation.balanced ? 'reconciled' : 'needs attention'}
              </span>
              <span className="text-slate-600">
                {report.reconciliation.invoiceCount} invoice
                {report.reconciliation.invoiceCount === 1 ? '' : 's'} ·{' '}
                {report.reconciliation.rowCount} row
                {report.reconciliation.rowCount === 1 ? '' : 's'}
              </span>
              {report.reconciliation.missingGstinCount > 0 ? (
                <span className="text-amber-700">
                  {report.reconciliation.missingGstinCount} invoice
                  {report.reconciliation.missingGstinCount === 1 ? '' : 's'} without a buyer
                  GSTIN
                </span>
              ) : null}
            </div>

            <table className="w-full border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-2">Figure</th>
                  <th className="p-2">GSTR-1 rows</th>
                  <th className="p-2">Invoice register</th>
                  <th className="p-2">Difference</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Taxable value', report.reconciliation.taxable],
                  ['Total tax', report.reconciliation.totalTax],
                  ['Invoice value', report.reconciliation.invoiceValue],
                ].map(([label, comparison]) => {
                  const row = comparison as Gstr1Report['reconciliation']['taxable'];
                  return (
                    <tr key={label as string} className="border-t border-slate-200">
                      <td className="p-2 text-slate-700">{label as string}</td>
                      <td className="p-2 text-slate-900">₹{row.gstr1}</td>
                      <td className="p-2 text-slate-900">₹{row.register}</td>
                      <td className={`p-2 ${row.matches ? 'text-green-700' : 'text-red-700'}`}>
                        ₹{row.difference}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {canExport ? (
              <Button
                size="sm"
                variant="secondary"
                type="button"
                disabled={exporting}
                onClick={onExport}
              >
                {exporting ? 'Exporting…' : 'Export GSTR-1 CSV'}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

function Summary({ data }: { data: ReportSummary }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Orders" value={String(data.orders.total)} />
        <Metric label="Captured payments" value={String(data.payments.capturedCount)} />
        <Metric label="Issued invoices" value={String(data.invoices.issuedCount)} />
        <Metric label="Pending prescriptions" value={String(data.prescriptions.pendingCount)} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Order value</CardTitle>
            <CardDescription>Total across all orders in the window</CardDescription>
          </CardHeader>
          <p className="px-6 pb-6 text-xl font-semibold text-slate-900">
            {formatMoney(data.orders.totalValue)}
          </p>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Captured</CardTitle>
            <CardDescription>Payments captured, less refunds</CardDescription>
          </CardHeader>
          <p className="px-6 pb-6 text-xl font-semibold text-slate-900">
            {formatMoney(data.payments.capturedTotal)}
          </p>
          <p className="px-6 pb-6 text-sm text-slate-500">
            Refunded: {formatMoney(data.payments.refundedTotal)}
          </p>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Invoiced</CardTitle>
            <CardDescription>Total of issued tax invoices</CardDescription>
          </CardHeader>
          <p className="px-6 pb-6 text-xl font-semibold text-slate-900">
            {formatMoney(data.invoices.issuedTotal)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orders by status</CardTitle>
          <CardDescription>Counts are grouped in the database, not in the browser</CardDescription>
        </CardHeader>
        <div className="flex flex-wrap gap-2 px-6 pb-6">
          {Object.entries(data.orders.byStatus).length === 0 ? (
            <p className="text-sm text-slate-500">No orders in this window.</p>
          ) : (
            Object.entries(data.orders.byStatus).map(([status, count]) => (
              <span
                key={status}
                className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700"
              >
                {status}: {count}
              </span>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <p className="px-6 pb-6 text-2xl font-semibold text-slate-900">{value}</p>
    </Card>
  );
}
