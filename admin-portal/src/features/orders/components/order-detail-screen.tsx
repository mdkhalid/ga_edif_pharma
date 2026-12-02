'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createOrdersApi } from '@medichain/api-client';
import { Button, Card, CardHeader, CardTitle, CardDescription } from '@medichain/ui';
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

  if (order.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (order.isError || order.data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load this order</CardTitle>
          <CardDescription>The order may have been removed, or sign in again.</CardDescription>
        </CardHeader>
      </Card>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Order #{detail.id.slice(0, 8)}</h1>
        </div>
        <OrderStatusBadge status={detail.status} label={STATUS_LABELS[detail.status] ?? detail.status} />
      </div>

      {actionError !== null ? (
        <Card>
          <CardHeader>
            <CardTitle>Action failed</CardTitle>
            <CardDescription>{actionError}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {notice !== null ? (
        <Card>
          <CardHeader>
            <CardTitle>Done</CardTitle>
            <CardDescription>{notice}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {actionable.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Update status</CardTitle>
            <CardDescription>
              Moves the order along the canonical state machine and records the transition with
              your account. Cancelling releases every stock reservation.
            </CardDescription>
          </CardHeader>
          <div className="mt-4 flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="order-next-status">
                Next status
              </label>
              <select
                id="order-next-status"
                value={selected}
                onChange={(event) => setTarget(event.target.value as OrderStatus)}
                className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
              >
                {actionable.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value] ?? value}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="order-reason">
                Reason (optional)
              </label>
              <input
                id="order-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
            <Button
              size="sm"
              type="button"
              disabled={transition.isPending || selected === ''}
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
        <div className="overflow-x-auto">
          <table className="w-full rounded border border-slate-200">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-3 text-left text-sm font-medium text-slate-600">Product</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Quantity</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Unit price</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Line total</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((line) => (
                <tr key={line.productId} className="border-b border-slate-100">
                  <td className="p-3 text-sm text-slate-900">{line.productName}</td>
                  <td className="p-3 text-sm text-slate-500">{line.quantity.toString()}</td>
                  <td className="p-3 text-sm text-slate-500">₹{line.price.toString()}</td>
                  <td className="p-3 text-sm font-medium text-slate-900">
                    ₹{line.lineTotal.toString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status history</CardTitle>
          <CardDescription>Every transition recorded against this order.</CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full rounded border border-slate-200">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-3 text-left text-sm font-medium text-slate-600">From</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">To</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Actor</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Reason</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">When</th>
              </tr>
            </thead>
            <tbody>
              {detail.statusHistory.map((entry, index) => (
                <tr key={index} className="border-b border-slate-100">
                  <td className="p-3 text-sm text-slate-500">
                    {entry.fromStatus === null
                      ? '—'
                      : STATUS_LABELS[entry.fromStatus] ?? entry.fromStatus}
                  </td>
                  <td className="p-3 text-sm text-slate-900">
                    {STATUS_LABELS[entry.toStatus] ?? entry.toStatus}
                  </td>
                  <td className="p-3 font-mono text-xs text-slate-400">{entry.actorId.slice(0, 8)}</td>
                  <td className="p-3 text-sm text-slate-500">{entry.reason ?? '—'}</td>
                  <td className="p-3 text-sm text-slate-500">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Button size="sm" variant="secondary" onClick={() => router.back()}>
        Back
      </Button>
    </div>
  );
}
