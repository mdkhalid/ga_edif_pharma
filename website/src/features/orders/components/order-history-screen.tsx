'use client';

import { useQuery } from '@tanstack/react-query';
import { createOrdersApi } from '@medichain/api-client';
import {
  Badge,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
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
 * Order history.
 *
 * Split out of `app/(app)/orders/page.tsx` so that file can keep its `metadata`.
 *
 * `list` returns a page (`{ data, meta }`), not an array. The page size asked for
 * is the API's maximum, so the screen does not silently show only a first slice —
 * real paging belongs with the admin and reporting screens, where the volume
 * justifies the controls.
 */

/**
 * Status wording, shared with the order detail screen.
 *
 * A status is a machine value; a buyer reads a sentence. The map is keyed by the
 * raw status so a status the server adds later still renders (as its own code)
 * rather than as an empty cell.
 */
const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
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

/**
 * Status colour.
 *
 * Derived from the status rather than from the call site, so every list agrees on
 * what "delivered" looks like. A finished order is green, a stopped one is red, a
 * waiting one is amber, and everything still moving is the brand colour.
 */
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

/** Statuses that will not move again — neither in flight nor newly delivered. */
const SETTLED_STATUSES: readonly string[] = ['DELIVERED', 'CANCELLED', 'REJECTED', 'RETURNED'];

export function OrderHistoryScreen() {
  const orders = useQuery({
    queryKey: ['orders', 'me'],
    queryFn: () => callAuthed((client) => createOrdersApi(client).list({ pageSize: 100 })),
  });

  if (orders.isPending) {
    return <OrderHistorySkeleton />;
  }

  if (orders.isError || orders.data === undefined) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Order history"
          description="Every order your organisation has placed, with its current status and total."
        />
        <Card variant="elevated">
          <CardHeader>
            <CardTitle>Could not load order history</CardTitle>
            <CardDescription>Signing in again should fix it.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const userOrders = orders.data.data;
  const inProgress = userOrders.filter((order) => !SETTLED_STATUSES.includes(order.status)).length;
  const delivered = userOrders.filter((order) => order.status === 'DELIVERED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order history"
        description="Every order your organisation has placed, with its current status and total."
        actions={
          <LinkButton href="/products" variant="secondary">
            Browse products
          </LinkButton>
        }
      />

      {userOrders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBagIcon />}
          title="No orders yet"
          description="Once you place an order it will appear here with its status, total and delivery progress."
          action={
            <LinkButton href="/products">
              Browse products
            </LinkButton>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              label="Orders"
              value={orders.data.meta.total}
              hint="placed by your organisation"
            />
            <StatTile label="In progress" value={inProgress} hint="not yet delivered" />
            <StatTile label="Delivered" value={delivered} hint="on this page" />
          </div>

          <Table>
            <TableHead>
              <TableRow>
                <TableHeadCell>Order</TableHeadCell>
                <TableHeadCell>Date</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell className="text-right">Total</TableHeadCell>
                <TableHeadCell className="text-right">Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {userOrders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium text-slate-900">#{order.id.slice(0, 8)}</TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[order.status] ?? 'neutral'}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-slate-900">
                    ₹{order.total.toString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <LinkButton
                      href={`/orders/${order.id}`}
                      variant="secondary"
                      size="sm"
                      aria-label={`View details for order ${order.id.slice(0, 8)}`}
                    >
                      Details
                    </LinkButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, tiles and table rows —
 * so the page does not jump when the orders arrive.
 */
function OrderHistorySkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading order history…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-slate-200">
          <Skeleton className="h-10 w-full rounded-none" />
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-none" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ShoppingBagIcon() {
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
        d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12C21.122 20.994 20.369 22 19.175 22H4.825c-1.194 0-2.123-1.006-1.94-2.493l1.263-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
      />
    </svg>
  );
}
