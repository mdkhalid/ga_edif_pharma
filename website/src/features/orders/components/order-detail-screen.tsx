'use client';

import { useQuery } from '@tanstack/react-query';
import { createOrdersApi } from '@medichain/api-client';
import {
  Badge,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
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

import { LinkButton } from '@/components/link-button';
import { callAuthed } from '@/features/auth/api';

/**
 * A single order, read-only.
 *
 * Split out of `app/(app)/orders/[id]/page.tsx` so that file can keep its
 * `metadata`. The buyer view deliberately has no transition actions: fulfilment
 * moves through the admin portal, where the capabilities live. What a buyer
 * needs here is what they paid, for what, and where the order now stands.
 */
const STATUS_LABELS: Record<string, string> = {
  PLACED: 'Placed',
  PENDING_APPROVAL: 'Pending approval',
  CONFIRMED: 'Confirmed',
  CREDIT_HOLD: 'Credit hold',
  PROCESSING: 'Processing',
  PARTIALLY_DISPATCHED: 'Partially dispatched',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  DELIVERY_FAILED: 'Delivery failed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
  RETURN_REQUESTED: 'Return requested',
  RETURNED: 'Returned',
};

const PAYMENT_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  AUTHORIZED: 'Authorized',
  CAPTURED: 'Captured',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially refunded',
  CANCELLED: 'Cancelled',
};

/** Status colour — the same mapping the order list uses, so the two agree. */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  DRAFT: 'neutral',
  PLACED: 'brand',
  PENDING_APPROVAL: 'warning',
  CONFIRMED: 'brand',
  CREDIT_HOLD: 'warning',
  PROCESSING: 'brand',
  PARTIALLY_DISPATCHED: 'brand',
  DISPATCHED: 'brand',
  DELIVERED: 'success',
  DELIVERY_FAILED: 'danger',
  CANCELLED: 'danger',
  REJECTED: 'danger',
  RETURN_REQUESTED: 'warning',
  RETURNED: 'neutral',
};

const PAYMENT_VARIANTS: Record<string, BadgeVariant> = {
  PENDING: 'warning',
  PROCESSING: 'warning',
  AUTHORIZED: 'brand',
  CAPTURED: 'success',
  FAILED: 'danger',
  REFUNDED: 'neutral',
  PARTIALLY_REFUNDED: 'neutral',
  CANCELLED: 'danger',
};

export function OrderDetailScreen({ orderId }: { orderId: string }) {
  const order = useQuery({
    queryKey: ['orders', 'detail', orderId],
    queryFn: () => callAuthed((client) => createOrdersApi(client).getById(orderId)),
  });

  if (order.isPending) {
    return <OrderDetailSkeleton />;
  }

  if (order.isError || order.data === undefined) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Order"
          description="A single order, read-only: what it contains, what it cost and where it stands."
        />
        <Card variant="elevated">
          <CardHeader>
            <CardTitle>Could not load this order</CardTitle>
            <CardDescription>It may not belong to your organisation.</CardDescription>
          </CardHeader>
          <LinkButton href="/orders" variant="secondary">
            Back to order history
          </LinkButton>
        </Card>
      </div>
    );
  }

  const detail = order.data;
  const history = detail.statusHistory;
  // The history opens with the placement row (`fromStatus` is null), so its
  // timestamp is when the order was placed and its last row is the newest change.
  const placedAt = history.at(0)?.createdAt ?? null;
  const lastChangedAt = history.at(-1)?.createdAt ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order #${detail.id.slice(0, 8)}`}
        description={`${STATUS_LABELS[detail.status] ?? detail.status} · Payment ${
          PAYMENT_LABELS[detail.paymentStatus] ?? detail.paymentStatus
        }`}
        actions={
          <LinkButton href="/orders" variant="secondary">
            <ArrowLeftIcon />
            Order history
          </LinkButton>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile label="Order total" value={`₹${detail.total.toString()}`} />
        <StatTile label="Items" value={detail.items.length} hint="products on this order" />
        <StatTile label="Status changes" value={history.length} hint="recorded transitions" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ---------- Main column: what was bought ---------- */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
              <CardDescription>What this order contains, priced as at placement.</CardDescription>
            </CardHeader>

            <Table>
              <TableHead>
                <TableRow>
                  <TableHeadCell>Product</TableHeadCell>
                  <TableHeadCell className="text-right">Qty</TableHeadCell>
                  <TableHeadCell className="text-right">Price</TableHeadCell>
                  <TableHeadCell className="text-right">Total</TableHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {detail.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-slate-500">
                      No items are recorded on this order.
                    </TableCell>
                  </TableRow>
                ) : (
                  detail.items.map((item) => (
                    <TableRow key={item.productId}>
                      <TableCell className="font-medium text-slate-900">{item.productName}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-600">
                        {item.quantity.toString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-slate-600">
                        ₹{item.price.toString()}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-slate-900">
                        ₹{item.lineTotal.toString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="mt-4 flex items-center justify-end gap-3">
              <span className="text-sm text-slate-500">Order total</span>
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                ₹{detail.total.toString()}
              </span>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status history</CardTitle>
              <CardDescription>Every recorded transition, oldest first.</CardDescription>
            </CardHeader>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500">
                No transitions have been recorded for this order yet.
              </p>
            ) : (
              <ol className="space-y-3">
                {history.map((entry, index) => (
                  <li key={index} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-sm tabular-nums text-slate-400">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                    <span className="text-sm font-medium text-slate-900">
                      → {STATUS_LABELS[entry.toStatus] ?? entry.toStatus}
                    </span>
                    {entry.reason !== null && entry.reason !== '' ? (
                      <span className="text-sm text-slate-500">— {entry.reason}</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        {/* ---------- Side column: what the order is ---------- */}
        <div className="space-y-6">
          <Card variant="outlined">
            <CardHeader>
              <CardTitle>Order details</CardTitle>
              <CardDescription>Status, payment and the references behind them.</CardDescription>
            </CardHeader>

            <dl className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <Badge variant={STATUS_VARIANTS[detail.status] ?? 'neutral'}>
                    {STATUS_LABELS[detail.status] ?? detail.status}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Payment</dt>
                <dd>
                  <Badge variant={PAYMENT_VARIANTS[detail.paymentStatus] ?? 'neutral'}>
                    {PAYMENT_LABELS[detail.paymentStatus] ?? detail.paymentStatus}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Order reference</dt>
                <dd className="break-all text-right font-mono text-xs text-slate-700">
                  {detail.id}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Placed</dt>
                <dd className="text-slate-700">
                  {placedAt === null ? '—' : new Date(placedAt).toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Last change</dt>
                <dd className="text-slate-700">
                  {lastChangedAt === null ? '—' : new Date(lastChangedAt).toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Items</dt>
                <dd className="tabular-nums text-slate-700">{detail.items.length}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, tiles, the wide table
 * and the side card — so the page does not reflow when the order arrives.
 */
function OrderDetailSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading order details…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Skeleton className="h-72 rounded-[var(--radius-card)]" />
            <Skeleton className="h-48 rounded-[var(--radius-card)]" />
          </div>
          <Skeleton className="h-80 rounded-[var(--radius-card)]" />
        </div>
      </div>
    </div>
  );
}

function ArrowLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
    </svg>
  );
}
