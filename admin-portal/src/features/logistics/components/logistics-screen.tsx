'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createInvoicesApi, createLogisticsApi } from '@medichain/api-client';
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
import {
  Capability,
  SHIPMENT_TRANSITIONS,
  type CreateShipmentRequest,
  type ShipmentStatus,
  type ShipmentSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  CREATED: 'neutral',
  DISPATCHED: 'brand',
  IN_TRANSIT: 'brand',
  OUT_FOR_DELIVERY: 'warning',
  DELIVERED: 'success',
  DELIVERY_FAILED: 'danger',
  CANCELLED: 'neutral',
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

const SELECT_CLASS =
  'h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm text-slate-900';

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

/**
 * Shipment queue with lifecycle writes (B2).
 *
 * Writes record the shipment and, on dispatch/delivery, move the order's status
 * on the server (see `OrderFulfilmentService`). Stock is not moved: a shipment
 * carries no line quantities. The server enforces `logistics:write`; this screen
 * only offers transitions the shared state machine allows.
 */
export function LogisticsScreen() {
  const { can } = usePermission();
  const queryClient = useQueryClient();
  const canWrite = can(Capability.LOGISTICS_WRITE);

  const [status, setStatus] = useState<'ALL' | ShipmentStatus>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['logistics'] });
  }

  const create = useMutation({
    mutationFn: (input: CreateShipmentRequest) =>
      callAuthed((client) => createLogisticsApi(client).create(input)),
    onMutate: () => {
      setBusy('create');
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Shipment created.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const dispatch = useMutation({
    mutationFn: (input: { id: string; warehouseId: string }) =>
      callAuthed((client) =>
        createLogisticsApi(client).dispatch(input.id, { warehouseId: input.warehouseId }),
      ),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Shipment dispatched; stock and the order status were updated.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  /**
   * Bills one consignment.
   *
   * The quantities are the shipment's own lines, so the invoice matches what
   * physically left the warehouse. The key is derived from the shipment id: a
   * retry of the same shipment replays rather than raising a second document.
   */
  const invoice = useMutation({
    mutationFn: (input: { orderId: string; shipmentId: string; lines: readonly { productId: string; quantity: string }[] }) =>
      callAuthed((client) =>
        createInvoicesApi(client).issue(
          {
            orderId: input.orderId,
            shipmentId: input.shipmentId,
            lines: [...input.lines],
          },
          `invoice-shipment-${input.shipmentId}`,
        ),
      ),
    onMutate: () => {
      setActionError(null);
      setNotice(null);
    },
    onSuccess: (result) => {
      refresh();
      setNotice(`Invoice ${result.invoiceNumber} issued for ₹${result.total}.`);
    },
    onError: (error) => setActionError(errorMessage(error)),
  });

  const move = useMutation({
    mutationFn: (input: { id: string; status: ShipmentStatus; failureReason?: string }) =>
      callAuthed((client) =>
        createLogisticsApi(client).changeStatus(input.id, input.status, input.failureReason),
      ),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Shipment status updated.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const ewayBill = useMutation({
    mutationFn: (id: string) =>
      callAuthed((client) => createLogisticsApi(client).generateEwayBill(id)),
    onMutate: (id) => {
      setBusy(id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: (result) => {
      refresh();
      setNotice(
        `E-way bill ${result.ewbNumber ?? ''} generated; valid until ${formatDate(result.ewbValidUntil)}.`,
      );
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const pod = useMutation({
    mutationFn: (input: { id: string; receivedBy: string }) =>
      callAuthed((client) =>
        createLogisticsApi(client).recordPod(input.id, { receivedBy: input.receivedBy }),
      ),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Proof of delivery recorded.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  if (shipments.isPending) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <Card>
          <div className="space-y-2">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-80" />
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-44" />
            ))}
          </div>
        </Card>
        <Card>
          <div className="flex flex-wrap items-end gap-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-48" />
            ))}
          </div>
        </Card>
        <Card>
          <div className="space-y-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (shipments.isError || shipments.data === undefined) {
    const forbidden = shipments.error instanceof ApiError && shipments.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Logistics"
          description="Dispatch, delivery, e-way bills and POD are audited; dispatch also moves stock and the order status on the server."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load shipments</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the logistics:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = shipments.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logistics"
        description={`${pageData.meta.total} shipment${
          pageData.meta.total === 1 ? '' : 's'
        } in this tenant. Dispatch, delivery, e-way bills and POD are audited; dispatch also moves stock and the order status on the server.`}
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

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Create a shipment</CardTitle>
            <CardDescription>
              Against a confirmed or processing order. The order status is not changed.
            </CardDescription>
          </CardHeader>
          <form
            className="flex flex-wrap items-end gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const newOrderId = String(form.get('orderId') ?? '').trim();
              if (newOrderId === '') return setActionError('Enter the order id.');
              const transporterName = String(form.get('transporterName') ?? '').trim();
              const tracking = String(form.get('trackingNumber') ?? '').trim();
              const expected = String(form.get('expectedDeliveryAt') ?? '').trim();
              const notes = String(form.get('notes') ?? '').trim();

              create.mutate({
                orderId: newOrderId,
                ...(transporterName === '' ? {} : { transporterName }),
                ...(tracking === '' ? {} : { trackingNumber: tracking }),
                ...(expected === '' ? {} : { expectedDeliveryAt: expected }),
                ...(notes === '' ? {} : { notes }),
              });
              event.currentTarget.reset();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="ship-order">Order id</Label>
              <Input
                id="ship-order"
                name="orderId"
                required
                maxLength={36}
                placeholder="UUID"
                className="w-64"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ship-transporter">Transporter</Label>
              <Input
                id="ship-transporter"
                name="transporterName"
                maxLength={200}
                placeholder="e.g. BlueDart"
                className="w-44"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ship-tracking">Tracking number</Label>
              <Input
                id="ship-tracking"
                name="trackingNumber"
                maxLength={120}
                placeholder="e.g. AWB123456"
                className="w-44"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ship-expected">Expected delivery</Label>
              <Input id="ship-expected" name="expectedDeliveryAt" type="datetime-local" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ship-notes">Notes</Label>
              <Input id="ship-notes" name="notes" maxLength={2000} className="w-56" />
            </div>
            <Button size="sm" type="submit" disabled={busy === 'create'}>
              Create
            </Button>
          </form>
        </Card>
      ) : null}

      <Card>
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
            <Label htmlFor="shipments-status">Status</Label>
            <select
              id="shipments-status"
              className={SELECT_CLASS}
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
            <Label htmlFor="shipments-org">Organisation id</Label>
            <Input
              id="shipments-org"
              name="organisationId"
              maxLength={36}
              defaultValue={organisationId}
              placeholder="UUID"
              className="w-72"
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
              className="w-72"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shipments-tracking">Tracking number</Label>
            <Input
              id="shipments-tracking"
              name="trackingNumber"
              maxLength={120}
              defaultValue={trackingNumber}
              placeholder="e.g. AWB123456"
              className="w-56"
            />
          </div>
          <Button size="sm" type="submit">
            Filter
          </Button>
        </form>
      </Card>

      {pageData.data.length === 0 ? (
        <EmptyState
          icon={
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1"
              />
            </svg>
          }
          title="No shipments match"
          description="Try a broader filter or clear it."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Created</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell>Shipment</TableHeadCell>
              <TableHeadCell>Transporter / tracking</TableHeadCell>
              <TableHeadCell>Organisation / order</TableHeadCell>
              <TableHeadCell>Delivery</TableHeadCell>
              <TableHeadCell>Workflow</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageData.data.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="text-slate-500">{formatDate(item.createdAt)}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[item.status] ?? 'neutral'}>
                    {item.status.toLowerCase()}
                  </Badge>
                  {item.failureReason !== null ? (
                    <span className="mt-1 block text-xs text-danger-500">
                      {item.failureReason}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-900">
                  {item.shipmentNo}
                </TableCell>
                <TableCell className="text-slate-500">
                  {item.transporterName ?? '—'}
                  {item.trackingNumber !== null ? (
                    <span className="block font-mono text-xs">{item.trackingNumber}</span>
                  ) : null}
                  {item.ewbNumber !== null ? (
                    <span className="block font-mono text-xs text-brand-700">
                      EWB {item.ewbNumber}
                      <span className="block text-slate-400">
                        valid to {formatDate(item.ewbValidUntil)}
                      </span>
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-500">
                  {item.organisationId.slice(0, 8)}
                  {item.orderId !== null ? (
                    <span className="block">ord {item.orderId.slice(0, 8)}</span>
                  ) : null}
                </TableCell>
                <TableCell className="text-slate-500">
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
                  {item.podReceivedBy !== null ? (
                    <span className="block text-xs text-success-500">
                      POD {item.podReceivedBy}
                      <span className="block text-slate-400">
                        signed {formatDate(item.podSignedAt)}
                      </span>
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {canWrite ? (
                    <ShipmentWorkflow
                      key={`${item.id}:${item.status}`}
                      shipment={item}
                      busy={busy === item.id}
                      onDispatch={(warehouseId) =>
                        dispatch.mutate({ id: item.id, warehouseId })
                      }
                      onInvoice={
                        item.orderId === null || item.lines.length === 0
                          ? undefined
                          : () =>
                              invoice.mutate({
                                orderId: item.orderId as string,
                                shipmentId: item.id,
                                lines: item.lines.map((line) => ({
                                  productId: line.productId,
                                  quantity: line.quantity,
                                })),
                              })
                      }
                      onMove={(nextStatus, failureReason) =>
                        move.mutate({ id: item.id, status: nextStatus, failureReason })
                      }
                      onEwayBill={
                        item.ewbNumber === null ? () => ewayBill.mutate(item.id) : undefined
                      }
                      onPod={(receivedBy) => pod.mutate({ id: item.id, receivedBy })}
                    />
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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

function ShipmentWorkflow({
  shipment,
  busy,
  onDispatch,
  onMove,
  onInvoice,
  onEwayBill,
  onPod,
}: {
  shipment: ShipmentSummary;
  busy: boolean;
  onDispatch: (warehouseId: string) => void;
  onMove: (status: ShipmentStatus, failureReason?: string) => void;
  onInvoice?: () => void;
  onEwayBill?: () => void;
  onPod: (receivedBy: string) => void;
}) {
  const next = SHIPMENT_TRANSITIONS[shipment.status];
  const [nextStatus, setNextStatus] = useState<ShipmentStatus | ''>(next[0] ?? '');
  const [failureReason, setFailureReason] = useState('');
  const [warehouseId, setWarehouseId] = useState('WH-1');
  const [podReceiver, setPodReceiver] = useState('');

  // An e-way bill belongs to goods in transport, not to a consignment still
  // in the warehouse or already signed for. The server enforces the same rule;
  // this only decides which buttons are worth showing.
  const inTransit =
    shipment.status === 'DISPATCHED' ||
    shipment.status === 'IN_TRANSIT' ||
    shipment.status === 'OUT_FOR_DELIVERY';
  const ewayBillButton =
    inTransit && shipment.ewbNumber === null && onEwayBill !== undefined ? (
      <Button
        size="sm"
        variant="secondary"
        type="button"
        disabled={busy}
        onClick={onEwayBill}
      >
        E-way bill
      </Button>
    ) : null;

  // POD is captured once, on the delivered transition's consignment.
  const podForm =
    shipment.status === 'DELIVERED' && shipment.podSignedAt === null ? (
      <div className="flex items-center gap-1">
        <Input
          aria-label={`POD receiver for ${shipment.shipmentNo}`}
          value={podReceiver}
          onChange={(event) => setPodReceiver(event.target.value)}
          maxLength={200}
          placeholder="signed by"
          className="h-8 w-32 px-2 text-xs"
        />
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy || podReceiver.trim() === ''}
          onClick={() => onPod(podReceiver.trim())}
        >
          Record POD
        </Button>
      </div>
    ) : null;

  // Once the goods have left, the consignment can be billed — that is what
  // makes a partial dispatch produce its own invoice.
  const invoiceButton =
    onInvoice !== undefined &&
    (shipment.status === 'DISPATCHED' ||
      shipment.status === 'IN_TRANSIT' ||
      shipment.status === 'OUT_FOR_DELIVERY' ||
      shipment.status === 'DELIVERED') ? (
      <Button
        size="sm"
        variant="secondary"
        type="button"
        disabled={busy}
        onClick={onInvoice}
      >
        Invoice
      </Button>
    ) : null;

  if (shipment.status === 'CREATED') {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {shipment.lines.length > 0 ? (
          <Input
            aria-label={`Dispatch warehouse for ${shipment.shipmentNo}`}
            value={warehouseId}
            onChange={(event) => setWarehouseId(event.target.value)}
            maxLength={100}
            placeholder="warehouse"
            className="h-8 w-28 px-2 text-xs"
          />
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy || (shipment.lines.length > 0 && warehouseId.trim() === '')}
          onClick={() => onDispatch(warehouseId.trim())}
        >
          Dispatch
        </Button>
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy}
          onClick={() => onMove('CANCELLED')}
        >
          Cancel
        </Button>
      </div>
    );
  }

  if (next.length === 0) {
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {invoiceButton}
          {podForm}
        </div>
        <span className="text-xs text-slate-400">No further changes.</span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <select
        aria-label={`Next status for ${shipment.shipmentNo}`}
        value={nextStatus}
        onChange={(event) => setNextStatus(event.target.value as ShipmentStatus)}
        className="h-8 w-40 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-xs text-slate-900"
      >
        {next.map((value) => (
          <option key={value} value={value}>
            {value.toLowerCase()}
          </option>
        ))}
      </select>
      {nextStatus === 'DELIVERY_FAILED' ? (
        <Input
          aria-label={`Failure reason for ${shipment.shipmentNo}`}
          value={failureReason}
          onChange={(event) => setFailureReason(event.target.value)}
          maxLength={500}
          placeholder="failure reason"
          className="h-8 w-40 px-2 text-xs"
        />
      ) : null}
      <Button
        size="sm"
        variant="secondary"
        type="button"
        disabled={
          busy ||
          nextStatus === '' ||
          (nextStatus === 'DELIVERY_FAILED' && failureReason.trim() === '')
        }
        onClick={() => {
          if (nextStatus !== '') onMove(nextStatus, failureReason.trim() || undefined);
        }}
      >
        Move
      </Button>
      {ewayBillButton}
      {invoiceButton}
    </div>
  );
}
