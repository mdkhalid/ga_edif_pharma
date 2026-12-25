'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  type BadgeVariant,
} from '@medichain/ui';
import { ApiError, createCreditApi } from '@medichain/api-client';
import { OrganisationStatus, type OrganisationStatus as Status } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'warning',
  BLOCKED: 'danger',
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
        Loading credit summaries…
      </span>
    </Card>
  );
}

/**
 * Credit-exposure viewer.
 *
 * Reports the balance the order transaction enforces, not a separate reporting
 * figure. There is no persisted credit ledger yet, so history is deliberately
 * absent from this screen — showing a reconstructed one would imply an audit
 * trail that does not exist.
 */
export function CreditScreen() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'ALL' | Status>('ALL');
  const [page, setPage] = useState(1);

  const credit = useQuery({
    queryKey: ['credit', 'list', status, query, page],
    queryFn: () =>
      callAuthed((client) =>
        createCreditApi(client).list({
          status: status === 'ALL' ? undefined : status,
          search: query === '' ? undefined : query,
          page,
          pageSize: 25,
        }),
      ),
  });

  if (credit.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Credit"
          description="Credit limit, exposure and the balance order placement enforces."
        />
        <TableSkeleton columns={5} />
      </div>
    );
  }

  if (credit.isError || credit.data === undefined) {
    const forbidden = credit.error instanceof ApiError && credit.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Credit"
          description="Credit limit, exposure and the balance order placement enforces."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load credit summaries</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the credit:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = credit.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Credit"
        description={
          <>
            {pageData.meta.total} organisations. Available credit is the limit minus current
            exposure; order placement checks this same balance inside its transaction.
          </>
        }
      />

      <Card size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(String(new FormData(event.currentTarget).get('search') ?? '').trim());
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="credit-search">Organisation name</Label>
            <Input
              id="credit-search"
              name="search"
              type="search"
              maxLength={200}
              defaultValue={query}
              placeholder="Legal or trade name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="credit-status">Status</Label>
            <select
              id="credit-status"
              className={SELECT_CLASS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              {Object.values(OrganisationStatus).map((value) => (
                <option key={value} value={value}>
                  {value.charAt(0) + value.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="No organisations match"
          description="Try another name or status."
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
              <path d="M3 21h18" />
              <path d="M5 21V7l7-4 7 4v14" />
              <path d="M9 21v-5h6v5" />
            </svg>
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Credit exposure</CardTitle>
          </CardHeader>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeadCell>Organisation</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell className="text-right">Limit</TableHeadCell>
                <TableHeadCell className="text-right">Exposure</TableHeadCell>
                <TableHeadCell className="text-right">Available</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.organisationId}>
                  <TableCell className="font-medium text-slate-900">
                    {row.legalName}
                    {row.tradeName !== null && (
                      <span className="block text-xs font-normal text-slate-500">
                        {row.tradeName}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[row.status] ?? 'neutral'}>
                      {row.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-slate-500">
                    {row.creditLimit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-slate-500">
                    {row.currentExposure}
                  </TableCell>
                  <TableCell
                    className={`text-right font-medium tabular-nums ${
                      row.availableCredit === '0' || row.availableCredit === '0.0000'
                        ? 'text-danger-500'
                        : 'text-slate-900'
                    }`}
                  >
                    {row.availableCredit}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
