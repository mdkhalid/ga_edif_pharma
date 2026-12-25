'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, createReportsApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';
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

/** Mirrors a report panel: the summary strip, then the table rows. */
function PanelSkeleton({ columns, rows = 3 }: { columns: number; rows?: number }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3" aria-hidden="true">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="space-y-3" aria-hidden="true">
        <div className="flex flex-wrap gap-6">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-3 w-20" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <Skeleton key={row} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Mirrors the summary block: the count tiles, the money tiles, the status card. */
function SummarySkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Orders by status</CardTitle>
          <CardDescription>Counts are grouped in the database, not in the browser</CardDescription>
        </CardHeader>
        <div className="flex flex-wrap gap-2" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-6 w-24" />
          ))}
        </div>
      </Card>
      <span className="sr-only" role="status">
        Loading the report…
      </span>
    </div>
  );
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
    return (
      <div className="space-y-6">
        <PageHeader
          title="Reports"
          description="Aggregates from this tenant's persisted orders, payments, invoices and prescriptions."
        />
        <SummarySkeleton />
        <Card>
          <CardHeader>
            <CardTitle>GSTR-1 (B2B section 4A)</CardTitle>
          </CardHeader>
          <PanelSkeleton columns={4} />
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Payment reconciliation</CardTitle>
          </CardHeader>
          <PanelSkeleton columns={5} />
        </Card>
      </div>
    );
  }

  if (report.isError || report.data === undefined) {
    const forbidden = report.error instanceof ApiError && report.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Reports"
          description="Aggregates from this tenant's persisted orders, payments, invoices and prescriptions."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load the report</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the report:read capability.'
              : 'Check the date window below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={
          <>
            Aggregates from this tenant&apos;s persisted orders, payments, invoices and
            prescriptions. Money is stored as exact decimals; the formatting below is for display
            only.
          </>
        }
        actions={
          canExport ? (
            <Button
              variant="secondary"
              loading={exportCsv.isPending}
              leadingIcon={
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3v12" />
                  <path d="m7 10 5 5 5-5" />
                  <path d="M5 21h14" />
                </svg>
              }
              onClick={() => exportCsv.mutate()}
            >
              Export CSV
            </Button>
          ) : null
        }
      />

      <Card size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setFrom(String(form.get('from') ?? ''));
            setTo(String(form.get('to') ?? ''));
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="report-from">From</Label>
            <Input id="report-from" name="from" type="date" defaultValue={from} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-to">To</Label>
            <Input id="report-to" name="to" type="date" defaultValue={to} />
          </div>
          <Button type="submit">Apply</Button>
        </form>
      </Card>

      {exportError !== null ? (
        <Alert variant="danger">
          <AlertTitle>Export failed</AlertTitle>
          <AlertDescription>{exportError}</AlertDescription>
        </Alert>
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
          Captured money from the payment ledger against issued invoices less credit notes, grouped
          by order. Differences are reported to the paisa; nothing is posted.
        </CardDescription>
      </CardHeader>

      <div className="space-y-4">
        {pending ? (
          <PanelSkeleton columns={5} />
        ) : failed || report === undefined ? (
          <Alert variant="danger">
            <AlertTitle>Could not build the reconciliation report.</AlertTitle>
          </Alert>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Badge variant={report.summary.balanced ? 'success' : 'warning'}>
                {report.summary.balanced ? 'all explained' : 'needs attention'}
              </Badge>
              <span className="text-slate-600">
                {report.summary.orderCount} order{report.summary.orderCount === 1 ? '' : 's'} ·{' '}
                {report.summary.matchedOrderCount} matched · {report.summary.differenceCount}{' '}
                unexplained
              </span>
              <span className="text-slate-600">
                captured ₹{report.summary.capturedTotal} · billed ₹{report.summary.invoicedTotal} ·
                net ₹{report.summary.netDifference}
              </span>
            </div>

            {report.rows.length === 0 ? (
              <EmptyState
                title="No unexplained orders in this window"
                description="Every order's captured money is explained by its invoices."
              />
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeadCell>Order</TableHeadCell>
                    <TableHeadCell>Difference</TableHeadCell>
                    <TableHeadCell className="text-right">Paid</TableHeadCell>
                    <TableHeadCell className="text-right">Invoiced</TableHeadCell>
                    <TableHeadCell className="text-right">Δ (paid − invoiced)</TableHeadCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {report.rows.map((row) => (
                    <TableRow key={row.orderId}>
                      <TableCell className="font-mono text-xs">{row.orderId.slice(0, 8)}</TableCell>
                      <TableCell>
                        <Badge variant="warning">
                          {row.type.toLowerCase().replaceAll('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">₹{row.paid}</TableCell>
                      <TableCell className="text-right tabular-nums">₹{row.invoiced}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        <Badge variant="danger">₹{row.difference}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {canExport ? (
              <Button variant="secondary" loading={exporting} onClick={onExport}>
                Export reconciliation CSV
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
          Rate-wise outward supplies from this tenant&apos;s issued invoices, reconciled against the
          invoice register. Round-off is included in the invoice value.
        </CardDescription>
      </CardHeader>

      <div className="space-y-4">
        {pending ? (
          <PanelSkeleton columns={4} />
        ) : failed || report === undefined ? (
          <Alert variant="danger">
            <AlertTitle>Could not build the GSTR-1 report.</AlertTitle>
          </Alert>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Badge variant={report.reconciliation.balanced ? 'success' : 'warning'}>
                {report.reconciliation.balanced ? 'reconciled' : 'needs attention'}
              </Badge>
              <span className="text-slate-600">
                {report.reconciliation.invoiceCount} invoice
                {report.reconciliation.invoiceCount === 1 ? '' : 's'} ·{' '}
                {report.reconciliation.rowCount} row
                {report.reconciliation.rowCount === 1 ? '' : 's'}
              </span>
            </div>

            {report.reconciliation.missingGstinCount > 0 ? (
              <Alert variant="warning">
                <AlertDescription>
                  {report.reconciliation.missingGstinCount} invoice
                  {report.reconciliation.missingGstinCount === 1 ? '' : 's'} without a buyer GSTIN
                </AlertDescription>
              </Alert>
            ) : null}

            <Table>
              <TableHead>
                <TableRow>
                  <TableHeadCell>Figure</TableHeadCell>
                  <TableHeadCell className="text-right">GSTR-1 rows</TableHeadCell>
                  <TableHeadCell className="text-right">Invoice register</TableHeadCell>
                  <TableHeadCell className="text-right">Difference</TableHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[
                  ['Taxable value', report.reconciliation.taxable],
                  ['Total tax', report.reconciliation.totalTax],
                  ['Invoice value', report.reconciliation.invoiceValue],
                ].map(([label, comparison]) => {
                  const row = comparison as Gstr1Report['reconciliation']['taxable'];
                  return (
                    <TableRow key={label as string}>
                      <TableCell className="text-slate-700">{label as string}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-900">
                        ₹{row.gstr1}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-slate-900">
                        ₹{row.register}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <Badge variant={row.matches ? 'success' : 'danger'}>
                          ₹{row.difference}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {canExport ? (
              <Button variant="secondary" loading={exporting} onClick={onExport}>
                Export GSTR-1 CSV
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
        <StatTile
          label="Orders"
          value={data.orders.total}
          icon={
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          }
        />
        <StatTile
          label="Captured payments"
          value={data.payments.capturedCount}
          icon={
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
            </svg>
          }
        />
        <StatTile
          label="Issued invoices"
          value={data.invoices.issuedCount}
          icon={
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
          }
        />
        <StatTile
          label="Pending prescriptions"
          value={data.prescriptions.pendingCount}
          icon={
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 3h6v4H9z" />
              <path d="M6 5h3v3a3 3 0 0 0 3 3 3 3 0 0 0 3-3V5h3v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
            </svg>
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Order value"
          value={formatMoney(data.orders.totalValue)}
          hint="Total across all orders in the window"
        />
        <StatTile
          label="Captured"
          value={formatMoney(data.payments.capturedTotal)}
          hint={
            <>
              Payments captured, less refunds · Refunded:{' '}
              {formatMoney(data.payments.refundedTotal)}
            </>
          }
        />
        <StatTile
          label="Invoiced"
          value={formatMoney(data.invoices.issuedTotal)}
          hint="Total of issued tax invoices"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orders by status</CardTitle>
          <CardDescription>Counts are grouped in the database, not in the browser</CardDescription>
        </CardHeader>
        {Object.entries(data.orders.byStatus).length === 0 ? (
          <EmptyState
            title="No orders in this window"
            description="Widen the date range to see orders grouped by status."
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.orders.byStatus).map(([status, count]) => (
              <Badge key={status} variant="neutral" className="font-mono">
                {status}: {count}
              </Badge>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
