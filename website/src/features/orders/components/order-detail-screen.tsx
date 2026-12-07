'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardDescription } from '@medichain/ui';
import { createOrdersApi } from '@medichain/api-client';
import Link from 'next/link';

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

export function OrderDetailScreen({ orderId }: { orderId: string }) {
  const order = useQuery({
    queryKey: ['orders', 'detail', orderId],
    queryFn: () => callAuthed((client) => createOrdersApi(client).getById(orderId)),
  });

  if (order.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />
      </div>
    );
  }

  if (order.isError || order.data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load this order</CardTitle>
          <CardDescription>
            It may not belong to your organisation.{' '}
            <Link href="/orders" className="font-medium text-brand-700 hover:underline">
              Back to order history
            </Link>
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const detail = order.data;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/orders" className="text-sm text-brand-600 hover:underline">
          ← Order history
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          Order #{detail.id.slice(0, 8)}
        </h1>
        <p className="text-sm text-slate-500">
          {STATUS_LABELS[detail.status] ?? detail.status} · Payment{' '}
          {PAYMENT_LABELS[detail.paymentStatus] ?? detail.paymentStatus}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full rounded border border-slate-200">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-3 text-left text-sm font-medium text-slate-600">Product</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Qty</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Price</th>
                <th className="p-3 text-left text-sm font-medium text-slate-600">Total</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((item) => (
                <tr key={item.productId} className="border-b border-slate-100">
                  <td className="p-3">
                    <span className="font-medium text-slate-900">{item.productName}</span>
                  </td>
                  <td className="p-3">
                    <span className="text-slate-600">{item.quantity.toString()}</span>
                  </td>
                  <td className="p-3">
                    <span className="text-slate-600">₹{item.price.toString()}</span>
                  </td>
                  <td className="p-3">
                    <span className="font-medium text-slate-900">₹{item.lineTotal.toString()}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex justify-end px-3">
          <span className="text-sm text-slate-500">Order total&nbsp;</span>
          <span className="font-medium text-slate-900">₹{detail.total.toString()}</span>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status history</CardTitle>
        </CardHeader>
        <ol className="space-y-2 text-sm">
          {detail.statusHistory.map((entry, index) => (
            <li key={index} className="flex items-baseline gap-3">
              <span className="text-slate-400 tabular-nums">
                {new Date(entry.createdAt).toLocaleString()}
              </span>
              <span className="font-medium text-slate-900">
                → {STATUS_LABELS[entry.toStatus] ?? entry.toStatus}
              </span>
              {entry.reason !== null && entry.reason !== '' ? (
                <span className="text-slate-500">— {entry.reason}</span>
              ) : null}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
