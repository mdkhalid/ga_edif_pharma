'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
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
  type BadgeVariant,
} from '@medichain/ui';
import { ApiError, createInvoicesApi } from '@medichain/api-client';
import type { InvoiceStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  ISSUED: 'success',
  DRAFT: 'warning',
  CANCELLED: 'danger',
  CREDITED: 'brand',
};

/**
 * Chrome for the native `<select>` elements. The design system has no select
 * primitive yet, so the control is styled from the same tokens as `Input`
 * instead of being left to the browser default.
 */
const SELECT_CLASS =
  'block h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

/** Mirrors the final table: a header strip, then one block per row. */
function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <Card>
      <div className="space-y-4" aria-hidden="true">
        <div className="flex flex-wrap gap-6">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-3 w-20" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex flex-wrap items-center gap-6">
            {Array.from({ length: columns }, (_, cell) => (
              <Skeleton key={cell} className="h-4 w-24" />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading invoices…
      </span>
    </Card>
  );
}

/** Mirrors the detail panel: four money tiles, a note, then the line rows. */
function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
      <Skeleton className="h-4 w-64" aria-hidden="true" />
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: 4 }, (_, row) => (
          <Skeleton key={row} className="h-10 w-full" />
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading invoice details…
      </span>
    </div>
  );
}

/**
 * Tax-invoice viewer.
 *
 * Reads the invoices the issuing service actually stored: the number, the
 * snapshotted per-line tax and the reconciled totals are all shown as they were
 * issued. No issue or cancel controls live here — both are money-path mutations
 * that belong behind a deliberate separate workflow.
 */
export function InvoicesScreen() {
  const [status, setStatus] = useState<'ALL' | InvoiceStatus>('ALL');
  const [orderId, setOrderId] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const pdf = useMutation({
    mutationFn: ({ id }: { id: string; number: string }) =>
      callAuthed((client) => createInvoicesApi(client).downloadPdf(id)),
    onSuccess: (blob, { number }) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${number.replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onError: () => setPdfError('Could not download the PDF. Try signing in again.'),
  });

  const invoices = useQuery({
    queryKey: ['invoices', 'list', status, orderId, page],
    queryFn: () =>
      callAuthed((client) =>
        createInvoicesApi(client).list({
          status: status === 'ALL' ? undefined : status,
          orderId: orderId === '' ? undefined : orderId,
          page,
          pageSize: 25,
        }),
      ),
  });

  const detail = useQuery({
    queryKey: ['invoices', 'detail', openId],
    enabled: openId !== null,
    queryFn: () => callAuthed((client) => createInvoicesApi(client).getById(openId as string)),
  });

  if (invoices.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Invoices"
          description="Tax invoices issued for this tenant, with the tax snapshotted at issue time."
        />
        <TableSkeleton columns={5} />
      </div>
    );
  }

  if (invoices.isError || invoices.data === undefined) {
    const forbidden = invoices.error instanceof ApiError && invoices.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Invoices"
          description="Tax invoices issued for this tenant, with the tax snapshotted at issue time."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load invoices</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the invoice:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = invoices.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description={
          <>
            {pageData.meta.total} tax invoices. Numbers are gapless; lines and tax are snapshotted
            at issue time.
          </>
        }
      />

      <Card size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            setOrderId(String(new FormData(event.currentTarget).get('orderId') ?? '').trim());
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="invoice-status">Status</Label>
            <select
              id="invoice-status"
              className={SELECT_CLASS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              <option value="DRAFT">Draft</option>
              <option value="ISSUED">Issued</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="CREDITED">Credited</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invoice-order">Order id</Label>
            <Input
              id="invoice-order"
              name="orderId"
              maxLength={64}
              defaultValue={orderId}
              placeholder="Exact id"
            />
          </div>
          <Button type="submit">Filter</Button>
        </form>
      </Card>

      {pdfError !== null && (
        <Alert variant="danger">
          <AlertDescription>{pdfError}</AlertDescription>
        </Alert>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="No invoices match"
          description="Invoices appear here once an order is issued."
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
              <path d="M8 13h8M8 17h5" />
            </svg>
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Issued invoices</CardTitle>
          </CardHeader>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeadCell>Number</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Issued</TableHeadCell>
                <TableHeadCell className="text-right">Total</TableHeadCell>
                <TableHeadCell>Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-mono text-slate-900">{invoice.invoiceNumber}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[invoice.status] ?? 'neutral'}>
                      {invoice.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-slate-500">
                    {new Date(invoice.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-slate-900">
                    ₹{invoice.total}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-expanded={openId === invoice.id}
                        onClick={() => setOpenId(openId === invoice.id ? null : invoice.id)}
                      >
                        {openId === invoice.id ? 'Hide details' : 'Details'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={pdf.isPending}
                        onClick={() => {
                          setPdfError(null);
                          pdf.mutate({ id: invoice.id, number: invoice.invoiceNumber });
                        }}
                      >
                        PDF
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {openId !== null && (
        <Card>
          <CardHeader>
            <CardTitle>Invoice details</CardTitle>
            <CardDescription>
              Tax is recomputed from the per-line snapshotted rates, then reconciled to the paisa.
            </CardDescription>
          </CardHeader>
          {detail.isPending ? (
            <DetailSkeleton />
          ) : detail.isError || detail.data === undefined ? (
            <Alert variant="danger">
              <AlertDescription>Could not load this invoice.</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile label="Taxable value" value={`₹${detail.data.totals.taxableTotal}`} />
                <StatTile label="Total tax" value={`₹${detail.data.totals.totalTax}`} />
                <StatTile label="Round off" value={`₹${detail.data.totals.roundOff}`} />
                <StatTile label="Grand total" value={`₹${detail.data.totals.grandTotal}`} />
              </div>
              <p className="text-xs text-slate-500">
                {detail.data.gstType === 'IGST'
                  ? `Inter-state: IGST ₹${detail.data.totals.igstTotal}`
                  : `Intra-state: CGST ₹${detail.data.totals.cgstTotal} + SGST ₹${detail.data.totals.sgstTotal}`}
              </p>
              {detail.data.lines.length === 0 ? (
                <EmptyState
                  title="This invoice has no lines"
                  description="An issued invoice always carries at least one line; check the source order."
                />
              ) : (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeadCell>Product</TableHeadCell>
                      <TableHeadCell>HSN</TableHeadCell>
                      <TableHeadCell className="text-right">GST</TableHeadCell>
                      <TableHeadCell className="text-right">Qty</TableHeadCell>
                      <TableHeadCell className="text-right">Taxable</TableHeadCell>
                      <TableHeadCell className="text-right">CGST</TableHeadCell>
                      <TableHeadCell className="text-right">SGST</TableHeadCell>
                      <TableHeadCell className="text-right">IGST</TableHeadCell>
                      <TableHeadCell className="text-right">Total</TableHeadCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {detail.data.lines.map((line, index) => (
                      <TableRow key={`${line.productId}-${index}`}>
                        <TableCell className="text-slate-900">
                          {line.description ?? (
                            <span className="font-mono text-xs text-slate-500">
                              {line.productId}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-slate-500">{line.hsnCode}</TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          {line.taxRate}%
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          {line.quantity}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          ₹{line.taxableValue}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          ₹{line.cgst}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          ₹{line.sgst}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-500">
                          ₹{line.igst}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums text-slate-900">
                          ₹{line.lineTotal}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          )}
        </Card>
      )}

      <div className="flex flex-col gap-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Page {pageData.meta.page} of {pageData.meta.totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasPrev}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
