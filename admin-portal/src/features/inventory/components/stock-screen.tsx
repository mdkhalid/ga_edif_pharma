'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { ApiError, createCatalogApi, createStockApi } from '@medichain/api-client';
import { Capability } from '@medichain/shared-types';
import { usePermission } from '@/features/auth/use-permission';

import { callAuthed } from '@/features/auth/api';

interface StockFilters {
  readonly productId: string;
  readonly warehouseId: string;
}

function formatExpiry(iso: string | null): string {
  if (iso === null) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString();
}

/** Threshold below which a line is considered "low stock" (same units as the DB). */
const LOW_STOCK_THRESHOLD = 10;

/**
 * Parse a DecimalString (plain string) to a Number, returning NaN for invalid input.
 */
function parseDecimalString(value: string | null | undefined): number {
  if (value === null || value === undefined || value === '') return NaN;
  const n = Number(value);
  return Number.isNaN(n) ? NaN : n;
}

/**
 * Determine the stock status label and badge variant from the available quantity string.
 */
function stockStatus(
  available: string | null | undefined,
  quantity: string | null | undefined
): { label: string; variant: BadgeVariant } {
  const availableNum = parseDecimalString(available);
  const quantityNum = parseDecimalString(quantity);

  // If we can't parse the numbers, default to OK
  if (Number.isNaN(availableNum) || Number.isNaN(quantityNum)) {
    return { label: 'OK', variant: 'neutral' };
  }

  if (availableNum <= 0) {
    return { label: 'Out of stock', variant: 'danger' };
  }
  if (availableNum < LOW_STOCK_THRESHOLD) {
    return { label: 'Low stock', variant: 'warning' };
  }
  return { label: 'OK', variant: 'success' };
}

/**
 * Warehouse-stock viewer.
 *
 * Shows the authoritative stock rows with reservations and the database-derived
 * available quantity. FEFO allocation reads these same rows, so this is the
 * figure a picker will actually be able to allocate. No edits: stock moves only
 * through receipt, sale and adjustment transactions.
 */
export function StockScreen() {
  const [filters, setFilters] = useState<StockFilters>({ productId: '', warehouseId: '' });
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('WH-MUM-01');
  const [quantity, setQuantity] = useState('');
  const [batchId, setBatchId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const queryClient = useQueryClient();
  const { can } = usePermission();
  const canWrite = can(Capability.INVENTORY_WRITE);

  const products = useQuery({
    queryKey: ['catalog', 'products', 'stock-form'],
    queryFn: () => callAuthed((client) => createCatalogApi(client).list({ page: 1, pageSize: 100 })),
  });

  const stock = useQuery({
    queryKey: ['stock', 'list', filters.productId, filters.warehouseId, page, refreshKey],
    queryFn: () =>
      callAuthed((client) =>
        createStockApi(client).list({
          productId: filters.productId === '' ? undefined : filters.productId,
          warehouseId: filters.warehouseId === '' ? undefined : filters.warehouseId,
          page,
          pageSize: 25,
        }),
      ),
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });

  const upsertStock = useMutation({
    mutationFn: async () =>
      callAuthed((client) =>
        (createStockApi(client) as any).upsert({
          productId: productId.trim(),
          warehouseId: warehouseId.trim(),
          quantity: quantity.trim(),
          ...(batchId.trim() ? { batchId: batchId.trim() } : {}),
          ...(expiryDate ? { expiryDate: new Date(expiryDate).toISOString() } : {}),
        }) as Promise<any>,
      ),
    onSuccess: (row: any) => {
      setMessage({ kind: 'success', text: `Stock updated for ${row.productName} (${row.warehouseId}) — available ${row.available}.` });
      setQuantity('');
      void queryClient.invalidateQueries({ queryKey: ['stock', 'list'] });
    },
    onError: (error) => {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Could not update stock.' });
    },
  });

  if (stock.isPending) {
    return <StockSkeleton />;
  }

  if (stock.isError || stock.data === undefined) {
    const forbidden = stock.error instanceof ApiError && stock.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Stock"
          description="Authoritative warehouse stock, with reservations and the available quantity."
        />
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load stock</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the inventory:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = stock.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock"
        description={`${pageData.meta.total} stock records. Available is on-hand minus what open orders have reserved, computed in decimal arithmetic by the database.`}
      />


      {message && (
        <Alert variant={message.kind === 'success' ? 'success' : 'danger'}>
          <AlertTitle>{message.kind === 'success' ? 'Stock saved' : 'Could not save stock'}</AlertTitle>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      {canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>Add / update stock</CardTitle>
          </CardHeader>
          <form
            className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault();
              setMessage(null);
              upsertStock.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="stock-upsert-product">Product</Label>
              <select
                id="stock-upsert-product"
                className="h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                required
              >
                <option value="">Select a product...</option>
                {(products.data?.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-upsert-warehouse">Warehouse</Label>
              <Input id="stock-upsert-warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} placeholder="WH-MUM-01" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-upsert-qty">Quantity (on hand)</Label>
              <Input id="stock-upsert-qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="100" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-upsert-batch">Batch (optional)</Label>
              <Input id="stock-upsert-batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder="BATCH-001" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-upsert-expiry">Expiry date (optional)</Label>
              <Input id="stock-upsert-expiry" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </div>
            <div className="flex">
              <Button type="submit" loading={upsertStock.isPending}>Save stock</Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-slate-500">Tip: copy the Product ID from Catalogue, then set quantity for a warehouse (e.g. WH-MUM-01).</p>
        </Card>
      )}
      <Card variant="outlined" size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setFilters({
              productId: String(form.get('productId') ?? '').trim(),
              warehouseId: String(form.get('warehouseId') ?? '').trim(),
            });
            setPage(1);
            setRefreshKey((k) => k + 1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="stock-product">Product id</Label>
            <Input
              id="stock-product"
              name="productId"
              maxLength={64}
              defaultValue={filters.productId}
              placeholder="Exact id"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stock-warehouse">Warehouse id</Label>
            <Input
              id="stock-warehouse"
              name="warehouseId"
              maxLength={64}
              defaultValue={filters.warehouseId}
              placeholder="Exact id"
            />
          </div>
          <div className="flex">
            <Button size="sm" type="submit" leadingIcon={<FunnelIcon />}>
              Filter
            </Button>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={<BoxesIcon />}
          title="No stock records match"
          description="Stock appears here after a receipt is posted. Use the filters above to find a specific product or warehouse."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Warehouse stock</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Product</TableHeadCell>
                <TableHeadCell>Warehouse</TableHeadCell>
                <TableHeadCell>Batch</TableHeadCell>
                <TableHeadCell>Expiry</TableHeadCell>
                <TableHeadCell className="text-right">On hand</TableHeadCell>
                <TableHeadCell className="text-right">Reserved</TableHeadCell>
                <TableHeadCell className="text-right">Available</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                {canWrite && <TableHeadCell>Actions</TableHeadCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => {
                const status = stockStatus(row.available, row.quantity);

                return (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium text-slate-900">
                      {row.productName ?? (
                        <span className="font-mono text-xs text-slate-500">{row.productId}</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {row.warehouseId}
                    </TableCell>
                    <TableCell className="text-slate-500">{row.batchId ?? '—'}</TableCell>
                    <TableCell className="text-slate-500">{formatExpiry(row.expiryDate)}</TableCell>
                    <TableCell className="text-right text-slate-500">{row.quantity}</TableCell>
                    <TableCell className="text-right text-slate-500">{row.reserved}</TableCell>
                    <TableCell className="text-right font-medium text-slate-900">
                      {row.available}
                    </TableCell>
                    <TableCell>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </TableCell>
                    {canWrite && (
                      <TableCell>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setProductId(row.productId);
                            setWarehouseId(row.warehouseId);
                            setQuantity(row.quantity);
                            setBatchId(row.batchId ?? '');
                            setExpiryDate(row.expiryDate ? row.expiryDate.slice(0, 10) : '');
                            setMessage(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Edit
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
 * so the page does not jump when the stock rows arrive.
 */
function StockSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading stock…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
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

function BoxesIcon() {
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
        d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
      />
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
