'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createLogisticsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import { type ShipmentStatus, type ShipmentSummary } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUSES: readonly ShipmentStatus[] = [
  'CREATED',
  'DISPATCHED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'CANCELLED',
];

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

/**
 * Buyer shipment tracking (Phase 3).
 *
 * Every figure comes from the buyer route: the server takes the organisation
 * from the session, so this screen cannot widen the scope with a query field.
 * The same projection as the admin view carries the e-way bill and POD fields,
 * so what a buyer sees is the distributor's paperwork, not a second copy of it.
 */
export function ShipmentsScreen() {
  const [status, setStatus] = useState<'ALL' | ShipmentStatus>('ALL');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [orderId, setOrderId] = useState('');
  const [page, setPage] = useState(1);

  const shipments = useQuery({
    queryKey: ['shipments', 'mine', status, trackingNumber, orderId, page],
    queryFn: () =>
      callAuthed((client) =>
        createLogisticsApi(client).mine({
          status: status === 'ALL' ? undefined : status,
          trackingNumber: trackingNumber.trim() === '' ? undefined : trackingNumber.trim(),
          orderId: orderId.trim() === '' ? undefined : orderId.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  if (shipments.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (shipments.isError || shipments.data === undefined) {
    const forbidden = shipments.error instanceof ApiError && shipments.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load your shipments</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the logistics:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const data = shipments.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Shipments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Consignments for your organisation only. Tracking, e-way bill validity and proof of
          delivery are read from the distributor&apos;s records.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setTrackingNumber(String(form.get('trackingNumber') ?? '').trim());
          setOrderId(String(form.get('orderId') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="shipments-status">
            Status
          </label>
          <select
            id="shipments-status"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as typeof status);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="shipments-tracking">
            Tracking number
          </label>
          <input
            id="shipments-tracking"
            name="trackingNumber"
            maxLength={120}
            defaultValue={trackingNumber}
            placeholder="e.g. AWB123456"
            className="h-10 w-56 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="shipments-order">
            Order id
          </label>
          <input
            id="shipments-order"
            name="orderId"
            maxLength={36}
            defaultValue={orderId}
            placeholder="UUID"
            className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <Button size="sm" type="submit">
          Filter
        </Button>
      </form>

      {data.data.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No shipments yet</CardTitle>
            <CardDescription>
              Placed orders become visible here once the distributor creates a consignment.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Shipment</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Order</th>
                  <th className="p-3">Transporter / tracking</th>
                  <th className="p-3">E-way bill</th>
                  <th className="p-3">Delivery / POD</th>
                  <th className="p-3">Contents</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((item) => (
                  <ShipmentRow key={item.id} item={item} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Page {data.meta.page} of {data.meta.totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!data.meta.hasPrev}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!data.meta.hasNext}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

function ShipmentRow({ item }: { item: ShipmentSummary }) {
  return (
    <tr className="border-t border-slate-200">
      <td className="p-3 font-mono text-xs text-slate-900">{item.shipmentNo}</td>
      <td className="p-3">
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700 ring-1 ring-slate-400/20">
          {item.status.toLowerCase()}
        </span>
        {item.failureReason !== null ? (
          <span className="block text-xs text-red-600">{item.failureReason}</span>
        ) : null}
      </td>
      <td className="p-3 font-mono text-xs text-slate-500">
        {item.orderId === null ? '—' : item.orderId.slice(0, 8)}
      </td>
      <td className="p-3 text-slate-500">
        {item.transporterName ?? '—'}
        {item.trackingNumber !== null ? (
          <span className="block font-mono text-xs">{item.trackingNumber}</span>
        ) : null}
      </td>
      <td className="p-3 text-slate-500">
        {item.ewbNumber === null ? (
          '—'
        ) : (
          <>
            <span className="font-mono text-xs text-blue-700">{item.ewbNumber}</span>
            <span className="block text-xs">valid to {formatDate(item.ewbValidUntil)}</span>
          </>
        )}
      </td>
      <td className="p-3 text-slate-500">
        {formatDate(item.deliveredAt)}
        {item.podReceivedBy !== null ? (
          <span className="block text-xs text-green-700">
            signed by {item.podReceivedBy} · {formatDate(item.podSignedAt)}
          </span>
        ) : null}
      </td>
      <td className="p-3 text-slate-500">
        {item.lines.length === 0 ? (
          '—'
        ) : (
          item.lines.map((line) => (
            <span key={line.id} className="block text-xs">
              {line.productName ?? line.productId.slice(0, 8)} × {line.quantity}
            </span>
          ))
        )}
      </td>
    </tr>
  );
}
