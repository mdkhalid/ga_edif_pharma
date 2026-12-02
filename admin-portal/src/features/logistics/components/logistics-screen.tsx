'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createLogisticsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { ShipmentStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_TONE: Record<string, string> = {
  CREATED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
  DISPATCHED: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  IN_TRANSIT: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  OUT_FOR_DELIVERY: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  DELIVERED: 'bg-green-50 text-green-700 ring-green-600/20',
  DELIVERY_FAILED: 'bg-red-50 text-red-700 ring-red-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
};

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
 * Read-only shipment viewer (B2).
 *
 * Creating a shipment, dispatching it and recording delivery change stock and
 * order status, so they are an audited write slice and are not offered here. The
 * API is the authority on `logistics:read`; this screen only avoids a call that
 * would 403.
 */
export function LogisticsScreen() {
  const [status, setStatus] = useState<'ALL' | ShipmentStatus>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [page, setPage] = useState(1);

  const shipments = useQuery({
    queryKey: ['logistics', 'shipments', status, organisationId, orderId, trackingNumber, page],
    queryFn: () =>
      callAuthed((client) =>
        createLogisticsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          organisationId: organisationId.trim() === '' ? undefined : organisationId.trim(),
          orderId: orderId.trim() === '' ? undefined : orderId.trim(),
          trackingNumber: trackingNumber.trim() === '' ? undefined : trackingNumber.trim(),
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
          <CardTitle>Could not load shipments</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the logistics:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = shipments.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Logistics</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} shipment{pageData.meta.total === 1 ? '' : 's'} in this tenant.
          Read-only: dispatch and proof of delivery are not available here.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setOrganisationId(String(form.get('organisationId') ?? '').trim());
          setOrderId(String(form.get('orderId') ?? '').trim());
          setTrackingNumber(String(form.get('trackingNumber') ?? '').trim());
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
          <label className="block text-sm font-medium text-slate-700" htmlFor="shipments-org">
            Organisation id
          </label>
          <input
            id="shipments-org"
            name="organisationId"
            maxLength={36}
            defaultValue={organisationId}
            placeholder="UUID"
            className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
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
        <Button size="sm" type="submit">
          Filter
        </Button>
      </form>

      {pageData.data.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No shipments match</CardTitle>
            <CardDescription>Try a broader filter or clear it.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Created</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Shipment</th>
                  <th className="p-3">Transporter / tracking</th>
                  <th className="p-3">Organisation / order</th>
                  <th className="p-3">Delivery</th>
                </tr>
              </thead>
              <tbody>
                {pageData.data.map((item) => (
                  <tr key={item.id} className="border-t border-slate-200">
                    <td className="p-3 text-slate-500">{formatDate(item.createdAt)}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ring-1 ${
                          STATUS_TONE[item.status] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.status.toLowerCase()}
                      </span>
                      {item.failureReason !== null ? (
                        <span className="block text-xs text-red-600">{item.failureReason}</span>
                      ) : null}
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-900">{item.shipmentNo}</td>
                    <td className="p-3 text-slate-500">
                      {item.transporterName ?? '—'}
                      {item.trackingNumber !== null ? (
                        <span className="block font-mono text-xs">{item.trackingNumber}</span>
                      ) : null}
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {item.organisationId.slice(0, 8)}
                      {item.orderId !== null ? (
                        <span className="block">ord {item.orderId.slice(0, 8)}</span>
                      ) : null}
                    </td>
                    <td className="p-3 text-slate-500">
                      {item.deliveredAt !== null ? (
                        <span className="block">delivered {formatDate(item.deliveredAt)}</span>
                      ) : (
                        <span className="block">expected {formatDate(item.expectedDeliveryAt)}</span>
                      )}
                      {item.dispatchedAt !== null ? (
                        <span className="block text-xs">
                          dispatched {formatDate(item.dispatchedAt)}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasNext}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
