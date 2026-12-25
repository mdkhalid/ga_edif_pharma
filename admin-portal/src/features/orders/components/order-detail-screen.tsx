'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createOrdersApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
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
import { Capability, ORDER_TRANSITIONS, type OrderStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { OrderStatusBadge } from './order-status-badge';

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

/**
 * Statuses that have a dedicated transition endpoint.
 *
 * Not every edge in `ORDER_TRANSITIONS` does — `PENDING_APPROVAL` and
 * `DELIVERY_FAILED`, for example, have no route yet. Offering a button that
 * would 404 is worse than offering none.
 */
const HANDLED: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'CONFIRMED',
  'PROCESSING',
  'DISPATCHED',
  'DELIVERED',
  'CANCELLED',
]);

const DESCRIPTION = 'Line items, payment state and every recorded transition.';

/** Placeholder rows, so the loading state is the same shape as the loaded one. */
const SKELETON_ROWS = ['a', 'b', 'c'] as const;

/** A single order's detail — header, payment state, lines, history and actions. */
export function OrderDetailScreen({ orderId }: { orderId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermission();
  const canApprove = can(Capability.ORDER_APPROVE);
  const canCancel = can(Capability.ORDER_CANCEL) || canApprove;

  const [target, setTarget] = useState<OrderStatus | ''>('');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const order = useQuery({
    queryKey: ['orders', 'detail', orderId],
    queryFn: () => callAuthed((client) => createOrdersApi(client).getById(orderId)),
  });

  const transition = useMutation({
    mutationFn: (input: { id: string; to: OrderStatus; reason?: string }) =>
      callAuthed(async (client) => {
        const api = createOrdersApi(client);
        switch (input.to) {
          case 'CONFIRMED':
            return api.confirm(input.id, input.reason);
          case 'PROCESSING':
            return api.process(input.id, input.reason);
          case 'DISPATCHED':
            return api.dispatch(input.id, input.reason);
          case 'DELIVERED':
            return api.deliver(input.id, input.reason);
          case 'CANCELLED':
            return api.cancel(input.id, input.reason);
          default:
            throw new Error('Unsupported order transition.');
        }
      }),
    onMutate: () => {
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      setNotice('Order status updated.');
      setTarget('');
      setReason('');
    },
    onError: (error) =>
      setActionError(error instanceof ApiError ? error.message : 'The action failed.'),
  });

  const backAction = (
    <Button
      size="sm"
      variant="secondary"
      leadingIcon={
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
          />
        </svg>
      }
      onClick={() => router.back()}
    >
      Back
    </Button>
  );

  if (order.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Order #${orderId.slice(0, 8)}`}
          description={DESCRIPTION}
          actions={backAction}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-40 w-full" />
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          {SKELETON_ROWS.map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (order.isError || order.data === undefined) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Order #${orderId.slice(0, 8)}`}
          description={DESCRIPTION}
          actions={backAction}
        />
        <Alert variant="danger">
          <AlertTitle>Could not load this order</AlertTitle>
          <AlertDescription>The order may have been removed, or sign in again.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const detail = order.data;

  // Only transitions this screen can actually perform, and only those the caller
  // is permitted to perform. The API re-checks both, regardless of what renders.
  const actionable = ORDER_TRANSITIONS[detail.status].filter((to) => {
    if (!HANDLED.has(to)) return false;
    return to === 'CANCELLED' ? canCancel : canApprove;
  });
  const selected = target === '' || !actionable.includes(target) ? actionable[0] ?? '' : target;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order #${detail.id.slice(0, 8)}`}
        description={DESCRIPTION}
        actions={
          <>
            <OrderStatusBadge
              status={detail.status}
              label={STATUS_LABELS[detail.status] ?? detail.status}
            />
            {backAction}
          </>
        }
      />

      {actionError !== null ? (
        <Alert variant="danger">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {notice !== null ? (
        <Alert variant="success">
          <AlertTitle>Done</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile
          label="Line items"
          value={detail.items.length}
          hint="priced as at placement"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
              />
            </svg>
          }
        />
        <StatTile
          label="Transitions"
          value={detail.statusHistory.length}
          hint="recorded against this order"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
              />
            </svg>
          }
        />
      </div>

      {actionable.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Update status</CardTitle>
            <CardDescription>
              Moves the order along the canonical state machine and records the transition with
              your account. Cancelling releases every stock reservation.
            </CardDescription>
          </CardHeader>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="order-next-status">Next status</Label>
              <select
                id="order-next-status"
                value={selected}
                onChange={(event) => setTarget(event.target.value as OrderStatus)}
                className="h-10 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
              >
                {actionable.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value] ?? value}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="order-reason">Reason (optional)</Label>
              <Input
                id="order-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                className="w-72"
              />
            </div>
            <Button
              size="sm"
              type="button"
              loading={transition.isPending}
              disabled={selected === ''}
              onClick={() => {
                if (selected !== '') {
                  transition.mutate({
                    id: detail.id,
                    to: selected,
                    ...(reason.trim() === '' ? {} : { reason: reason.trim() }),
                  });
                }
              }}
            >
              Apply
            </Button>
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
          <CardDescription>
            Payment: {PAYMENT_LABELS[detail.paymentStatus] ?? detail.paymentStatus} · Total ₹
            {detail.total.toString()}
          </CardDescription>
        </CardHeader>
        {detail.items.length === 0 ? (
          <EmptyState title="No line items" description="This order has no lines recorded." />
        ) : (
          <Table aria-label="Order lines">
            <TableHead>
              <TableRow>
                <TableHeadCell>Product</TableHeadCell>
                <TableHeadCell>Quantity</TableHeadCell>
                <TableHeadCell>Unit price</TableHeadCell>
                <TableHeadCell>Line total</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {detail.items.map((line) => (
                <TableRow key={line.productId}>
                  <TableCell className="text-slate-900">{line.productName}</TableCell>
                  <TableCell className="text-slate-500">{line.quantity.toString()}</TableCell>
                  <TableCell className="text-slate-500">₹{line.price.toString()}</TableCell>
                  <TableCell className="font-medium text-slate-900">
                    ₹{line.lineTotal.toString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status history</CardTitle>
          <CardDescription>Every transition recorded against this order.</CardDescription>
        </CardHeader>
        {detail.statusHistory.length === 0 ? (
          <EmptyState
            title="No transitions yet"
            description="Nothing has been recorded against this order."
          />
        ) : (
          <Table aria-label="Status history">
            <TableHead>
              <TableRow>
                <TableHeadCell>From</TableHeadCell>
                <TableHeadCell>To</TableHeadCell>
                <TableHeadCell>Actor</TableHeadCell>
                <TableHeadCell>Reason</TableHeadCell>
                <TableHeadCell>When</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {detail.statusHistory.map((entry, index) => (
                <TableRow key={index}>
                  <TableCell className="text-slate-500">
                    {entry.fromStatus === null
                      ? '—'
                      : STATUS_LABELS[entry.fromStatus] ?? entry.fromStatus}
                  </TableCell>
                  <TableCell className="text-slate-900">
                    {STATUS_LABELS[entry.toStatus] ?? entry.toStatus}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">
                    {entry.actorId.slice(0, 8)}
                  </TableCell>
                  <TableCell className="text-slate-500">{entry.reason ?? '—'}</TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(entry.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
