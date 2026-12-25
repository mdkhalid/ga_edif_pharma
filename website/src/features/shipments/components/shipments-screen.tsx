'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createLogisticsApi } from '@medichain/api-client';
import {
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
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  type BadgeVariant,
} from '@medichain/ui';
import { type ShipmentStatus, type ShipmentSummary } from '@medichain/shared-types';

import { LinkButton } from '@/components/link-button';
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

/** Status wording: a machine value on the wire, a sentence on the screen. */
const STATUS_LABELS: Record<string, string> = {
  CREATED: 'Created',
  DISPATCHED: 'Dispatched',
  IN_TRANSIT: 'In transit',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  DELIVERY_FAILED: 'Delivery failed',
  CANCELLED: 'Cancelled',
};

/** Status colour — derived from the status, so every list agrees on it. */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  CREATED: 'neutral',
  DISPATCHED: 'brand',
  IN_TRANSIT: 'brand',
  OUT_FOR_DELIVERY: 'brand',
  DELIVERED: 'success',
  DELIVERY_FAILED: 'danger',
  CANCELLED: 'danger',
};

/** Statuses that mean the consignment is on the move rather than settled. */
const MOVING_STATUSES: readonly string[] = ['DISPATCHED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];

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
    return <ShipmentsSkeleton />;
  }

  if (shipments.isError || shipments.data === undefined) {
    const forbidden = shipments.error instanceof ApiError && shipments.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Shipments"
          description="Consignments for your organisation only. Tracking, e-way bill validity and proof of delivery are read from the distributor's records."
        />
        <Card variant="elevated">
          <CardHeader>
            <CardTitle>Could not load your shipments</CardTitle>
            <CardDescription>
              {forbidden
                ? 'Your role needs the logistics:read capability.'
                : 'Check the filters below; signing in again may also fix it.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const data = shipments.data;
  const moving = data.data.filter((item) => MOVING_STATUSES.includes(item.status)).length;
  const delivered = data.data.filter((item) => item.status === 'DELIVERED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipments"
        description="Consignments for your organisation only. Tracking, e-way bill validity and proof of delivery are read from the distributor's records."
      />

      <Card variant="outlined" size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setTrackingNumber(String(form.get('trackingNumber') ?? '').trim());
            setOrderId(String(form.get('orderId') ?? '').trim());
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="shipments-status">Status</Label>
            <select
              id="shipments-status"
              className="h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value] ?? value.toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shipments-tracking">Tracking number</Label>
            <Input
              id="shipments-tracking"
              name="trackingNumber"
              maxLength={120}
              defaultValue={trackingNumber}
              placeholder="e.g. AWB123456"
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shipments-order">Order id</Label>
            <Input
              id="shipments-order"
              name="orderId"
              maxLength={36}
              defaultValue={orderId}
              placeholder="UUID"
              className="w-full"
            />
          </div>
          <div className="flex">
            <Button type="submit" leadingIcon={<FunnelIcon />}>
              Filter
            </Button>
          </div>
        </form>
      </Card>

      {data.data.length === 0 ? (
        <EmptyState
          icon={<TruckIcon />}
          title="No shipments yet"
          description="Placed orders become visible here once the distributor creates a consignment."
          action={
            <LinkButton href="/orders" variant="secondary">
              View your orders
            </LinkButton>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile label="Shipments" value={data.meta.total} hint="matching your filters" />
            <StatTile label="In transit" value={moving} hint="on this page" />
            <StatTile label="Delivered" value={delivered} hint="on this page" />
          </div>

          <Table>
            <TableHead>
              <TableRow>
                <TableHeadCell>Shipment</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Order</TableHeadCell>
                <TableHeadCell>Transporter / tracking</TableHeadCell>
                <TableHeadCell>E-way bill</TableHeadCell>
                <TableHeadCell>Delivery / POD</TableHeadCell>
                <TableHeadCell>Contents</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.data.map((item) => (
                <ShipmentRow key={item.id} item={item} />
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {data.meta.total > 0 && (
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
      )}
    </div>
  );
}

function ShipmentRow({ item }: { item: ShipmentSummary }) {
  return (
    <TableRow>
      <TableCell className="font-mono text-xs text-slate-900">{item.shipmentNo}</TableCell>
      <TableCell>
        <Badge variant={STATUS_VARIANTS[item.status] ?? 'neutral'}>
          {STATUS_LABELS[item.status] ?? item.status.toLowerCase()}
        </Badge>
        {item.failureReason !== null ? (
          <span className="mt-1 block text-xs font-medium text-danger-500">
            {item.failureReason}
          </span>
        ) : null}
      </TableCell>
      <TableCell className="font-mono text-xs text-slate-500">
        {item.orderId === null ? '—' : item.orderId.slice(0, 8)}
      </TableCell>
      <TableCell className="text-slate-500">
        {item.transporterName ?? '—'}
        {item.trackingNumber !== null ? (
          <span className="block font-mono text-xs">{item.trackingNumber}</span>
        ) : null}
      </TableCell>
      <TableCell className="text-slate-500">
        {item.ewbNumber === null ? (
          '—'
        ) : (
          <>
            <span className="font-mono text-xs text-brand-700">{item.ewbNumber}</span>
            <span className="block text-xs">valid to {formatDate(item.ewbValidUntil)}</span>
          </>
        )}
      </TableCell>
      <TableCell className="text-slate-500">
        {formatDate(item.deliveredAt)}
        {item.podReceivedBy !== null ? (
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="success">POD signed</Badge>
            <span className="text-xs text-slate-500">
              by {item.podReceivedBy} · {formatDate(item.podSignedAt)}
            </span>
          </span>
        ) : null}
      </TableCell>
      <TableCell className="text-slate-500">
        {item.lines.length === 0 ? (
          '—'
        ) : (
          item.lines.map((line) => (
            <span key={line.id} className="block text-xs">
              {line.productName ?? line.productId.slice(0, 8)} × {line.quantity}
            </span>
          ))
        )}
      </TableCell>
    </TableRow>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, filters, tiles and
 * table rows — so the page does not jump when the shipments arrive.
 */
function ShipmentsSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading shipments…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-slate-200">
          <Skeleton className="h-10 w-full rounded-none" />
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-16 w-full rounded-none" />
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

function TruckIcon() {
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
        d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.9 17.9 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.55 48.55 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12"
      />
    </svg>
  );
}
