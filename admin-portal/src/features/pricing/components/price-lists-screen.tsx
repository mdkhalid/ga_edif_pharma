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
  CardDescription,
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
import { ApiError, createPriceListsApi } from '@medichain/api-client';
import type { PriceListStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

/** Status colour — derived from the status, so every list agrees on it. */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  ACTIVE: 'success',
  DRAFT: 'warning',
  ARCHIVED: 'neutral',
};

/** Selects have no shared primitive, so they borrow the Input ring and focus treatment. */
const SELECT_CLASS =
  'h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

/**
 * Price-list viewer.
 *
 * The list the pricing engine resolves is the one shown here — there is no
 * second copy in the admin portal. Opening a row fetches its tiered lines and
 * customer assignments from the same read API, so an operator can answer "why
 * did this buyer get that price?" without querying the database.
 *
 * Read-only by design: the API requires `pricing:read`, and the nav entry is
 * hidden from roles without it. Hiding the link is courtesy, not access control.
 */
export function PriceListsScreen() {
  const [status, setStatus] = useState<'ALL' | PriceListStatus>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const priceLists = useQuery({
    queryKey: ['price-lists', 'list', status, query, page],
    queryFn: () =>
      callAuthed((client) =>
        createPriceListsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          search: query === '' ? undefined : query,
          page,
          pageSize: 25,
        }),
      ),
  });

  const detail = useQuery({
    queryKey: ['price-lists', 'detail', openId],
    enabled: openId !== null,
    queryFn: () => callAuthed((client) => createPriceListsApi(client).getById(openId as string)),
  });

  if (priceLists.isPending) {
    return <PriceListsSkeleton />;
  }

  if (priceLists.isError || priceLists.data === undefined) {
    const forbidden = priceLists.error instanceof ApiError && priceLists.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Price lists"
          description="The lists the pricing engine resolves, with their tiered lines and customer assignments."
        />
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load price lists</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the pricing:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = priceLists.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Price lists"
        description={`${pageData.meta.total} active and past lists. Prices here are the ones orders are priced with, not a separate catalogue copy.`}
      />

      <Card variant="outlined" size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(String(new FormData(event.currentTarget).get('search') ?? '').trim());
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="price-list-search">Name contains</Label>
            <Input
              id="price-list-search"
              name="search"
              type="search"
              maxLength={200}
              defaultValue={query}
              placeholder="Wholesale Q4"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="price-list-status">Status</Label>
            <select
              id="price-list-status"
              className={SELECT_CLASS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              <option value="ACTIVE">Active</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <div className="flex">
            <Button size="sm" type="submit" leadingIcon={<FunnelIcon />}>
              Search
            </Button>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={<TagIcon />}
          title="No price lists match"
          description="Try another name or status."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Configured price lists</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Effective</TableHeadCell>
                <TableHeadCell className="text-right">Lines</TableHeadCell>
                <TableHeadCell className="text-right">Customers</TableHeadCell>
                <TableHeadCell>Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((list) => (
                <TableRow key={list.id}>
                  <TableCell className="font-medium text-slate-900">{list.name}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[list.status] ?? 'neutral'}>
                      {list.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {formatDate(list.effectiveFrom)} – {formatDate(list.effectiveTo)}
                  </TableCell>
                  <TableCell className="text-right text-slate-500">{list.lineCount}</TableCell>
                  <TableCell className="text-right text-slate-500">{list.customerCount}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setOpenId(openId === list.id ? null : list.id)}
                    >
                      {openId === list.id ? 'Hide details' : 'Details'}
                    </Button>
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
            <CardTitle>Price-list details</CardTitle>
            <CardDescription>
              Tiers are the minimum quantities at which each unit price applies.
            </CardDescription>
          </CardHeader>
          {detail.isPending ? (
            <div className="space-y-4">
              <span className="sr-only" role="status">
                Loading details…
              </span>
              <div className="space-y-4" aria-hidden="true">
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-56" />
                </div>
                <div className="overflow-hidden rounded-[var(--radius-card)] ring-1 ring-slate-200">
                  <Skeleton className="h-10 w-full rounded-none" />
                  {[0, 1, 2].map((row) => (
                    <Skeleton key={row} className="h-12 w-full rounded-none" />
                  ))}
                </div>
              </div>
            </div>
          ) : detail.isError || detail.data === undefined ? (
            <Alert variant="danger">
              <AlertTitle>Could not load this price list</AlertTitle>
              <AlertDescription>Signing in again should fix it.</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <span className="text-slate-500">
                  Assigned customers:{' '}
                  <span className="font-medium text-slate-900">
                    {detail.data.customerOrganisationIds.length}
                  </span>
                </span>
                <span className="text-slate-500">
                  Updated:{' '}
                  <span className="font-medium text-slate-900">
                    {new Date(detail.data.updatedAt).toLocaleString()}
                  </span>
                </span>
              </div>
              {detail.data.lines.length === 0 ? (
                <EmptyState
                  icon={<TagIcon />}
                  title="This list has no lines yet"
                  description="Tiered lines appear here once they are added to the list."
                />
              ) : (
                <Table className="shadow-none ring-0">
                  <TableHead>
                    <TableRow>
                      <TableHeadCell>Product</TableHeadCell>
                      <TableHeadCell className="text-right">Min qty</TableHeadCell>
                      <TableHeadCell className="text-right">Unit price</TableHeadCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {detail.data.lines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="text-slate-900">
                          {line.productName ?? (
                            <span className="font-mono text-xs">{line.productId}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-slate-500">{line.minQty}</TableCell>
                        <TableCell className="text-right font-medium text-slate-900">
                          ₹{line.unitPrice}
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

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Page {pageData.meta.page} of {pageData.meta.totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasPrev}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, filters and table rows —
 * so the page does not jump when the price lists arrive.
 */
function PriceListsSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading price lists…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-slate-200">
          <Skeleton className="h-10 w-full rounded-none" />
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-none" />
          ))}
        </div>
      </div>
    </div>
  );
}

function FunnelIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z"
      />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6Z" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
      />
    </svg>
  );
}
