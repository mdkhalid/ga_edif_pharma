'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createOrdersApi, createReturnsApi } from '@medichain/api-client';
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
import type { ReturnStatus } from '@medichain/shared-types';

import { LinkButton } from '@/components/link-button';
import { callAuthed } from '@/features/auth/api';

const STATUS_LABEL: Record<ReturnStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RECEIVED: 'Received',
  CREDITED: 'Credited',
  CANCELLED: 'Cancelled',
};

/**
 * Status colour.
 *
 * The decision and the outcome read as good or bad (approved, credited, rejected,
 * cancelled); the two states in between — waiting for a decision and waiting for
 * the goods — are the ones that still need attention.
 */
const STATUS_BADGE: Record<ReturnStatus, BadgeVariant> = {
  REQUESTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  RECEIVED: 'brand',
  CREDITED: 'success',
  CANCELLED: 'danger',
};

const QUANTITY = /^\d+(\.\d{1,4})?$/;

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

function ReturnIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h10a6 6 0 0 1 6 6v5" />
    </svg>
  );
}

function WarningIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v4m0 4h.01M10.3 4.3 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"
      />
    </svg>
  );
}

function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  );
}

/**
 * Buyer returns.
 *
 * Raises a return against a delivered order and follows it through the
 * distributor's decision, receipt and credit note. The quantity cap (ordered
 * minus earlier returns) is enforced by the API, which is why an over-request
 * surfaces its message here rather than being silently clamped: the buyer should
 * know what is still returnable.
 */
export function ReturnsScreen() {
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const returns = useQuery({
    queryKey: ['returns', 'mine'],
    queryFn: () => callAuthed((client) => createReturnsApi(client).list({ pageSize: 100 })),
  });

  const orders = useQuery({
    queryKey: ['orders', 'returnable'],
    queryFn: () => callAuthed((client) => createOrdersApi(client).list({ pageSize: 100 })),
  });

  const order = useQuery({
    queryKey: ['orders', 'detail', selectedOrder],
    enabled: selectedOrder !== '',
    queryFn: () => callAuthed((client) => createOrdersApi(client).getById(selectedOrder)),
  });

  const detail = useQuery({
    queryKey: ['returns', 'detail', expanded],
    enabled: expanded !== null,
    queryFn: () =>
      callAuthed((client) => createReturnsApi(client).getById(expanded as string)),
  });

  const raise = useMutation({
    mutationFn: (input: {
      orderId: string;
      reason: string;
      notes?: string;
      lines: { productId: string; quantity: string }[];
    }) =>
      callAuthed((client) =>
        createReturnsApi(client).raise(
          {
            orderId: input.orderId,
            reason: input.reason,
            ...(input.notes === undefined ? {} : { notes: input.notes }),
            lines: input.lines,
          },
          crypto.randomUUID(),
        ),
      ),
    onMutate: () => {
      setError(null);
      setNotice(null);
    },
    onSuccess: () => {
      setSelectedOrder('');
      setNotice('You can follow its status below.');
      void queryClient.invalidateQueries({ queryKey: ['returns'] });
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const delivered = (orders.data?.data ?? []).filter((item) => item.status === 'DELIVERED');

  function submit(form: HTMLFormElement): void {
    setError(null);
    setNotice(null);

    if (selectedOrder === '') {
      setError('Choose a delivered order to return.');
      return;
    }

    const data = new FormData(form);
    const reason = String(data.get('reason') ?? '').trim();
    if (reason === '') {
      setError('A reason is required.');
      return;
    }

    const lines: { productId: string; quantity: string }[] = [];
    for (const item of order.data?.items ?? []) {
      const raw = String(data.get(`qty-${item.productId}`) ?? '').trim();
      if (raw === '') continue;
      if (!QUANTITY.test(raw) || Number(raw) <= 0) {
        setError(`Enter a positive quantity for ${item.productName}.`);
        return;
      }
      lines.push({ productId: item.productId, quantity: raw });
    }

    if (lines.length === 0) {
      setError('Enter a quantity for at least one product.');
      return;
    }

    const notes = String(data.get('notes') ?? '').trim();
    raise.mutate({
      orderId: selectedOrder,
      reason,
      ...(notes === '' ? {} : { notes }),
      lines,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Returns"
        description="Request a return against a delivered order and follow it through approval, receipt and credit note."
      />

      {error !== null ? (
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>We could not raise that return</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {notice !== null ? (
        <Alert variant="success" icon={<CheckIcon />}>
          <AlertTitle>Return requested</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <Card variant="elevated" id="raise-return">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <ReturnIcon className="h-4 w-4" />
            </span>
            <CardTitle>Raise a return</CardTitle>
          </div>
          <CardDescription>
            Only delivered orders can be returned. Quantities are capped at what earlier returns
            left open.
          </CardDescription>
        </CardHeader>

        {orders.isPending ? (
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : orders.isError || orders.data === undefined ? (
          <Alert variant="danger" icon={<WarningIcon />}>
            <AlertTitle>Could not load your orders</AlertTitle>
            <AlertDescription>Signing in again should fix it.</AlertDescription>
          </Alert>
        ) : delivered.length === 0 ? (
          <EmptyState
            title="You have no delivered orders to return yet"
            description="Once the distributor delivers an order it becomes returnable here, and you can pick the products to send back."
            icon={<ReturnIcon />}
            action={
              <LinkButton href="/orders" variant="secondary">
                View your orders
              </LinkButton>
            }
          />
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit(event.currentTarget);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="return-order">Delivered order</Label>
              <select
                id="return-order"
                value={selectedOrder}
                onChange={(event) => {
                  setSelectedOrder(event.target.value);
                  setError(null);
                  setNotice(null);
                }}
                className="h-10 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
              >
                <option value="">Choose an order…</option>
                {delivered.map((item) => (
                  <option key={item.id} value={item.id}>
                    #{item.id.slice(0, 8)} · {formatDate(item.createdAt)} · ₹{item.total}
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder !== '' ? (
              order.isPending ? (
                <div className="space-y-2" aria-hidden="true">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ) : order.isError || order.data === undefined ? (
                <Alert variant="danger" icon={<WarningIcon />}>
                  <AlertTitle>Could not load that order</AlertTitle>
                  <AlertDescription>Choose the order again to retry.</AlertDescription>
                </Alert>
              ) : (
                <Table className="shadow-none ring-slate-200">
                  <TableHead>
                    <TableRow>
                      <TableHeadCell>Product</TableHeadCell>
                      <TableHeadCell>Ordered</TableHeadCell>
                      <TableHeadCell>Unit price</TableHeadCell>
                      <TableHeadCell>Return quantity</TableHeadCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {order.data.items.map((item) => (
                      <TableRow key={item.productId}>
                        <TableCell className="font-medium text-slate-900">
                          {item.productName}
                        </TableCell>
                        <TableCell>{item.quantity}</TableCell>
                        <TableCell>₹{item.price}</TableCell>
                        <TableCell>
                          <Input
                            name={`qty-${item.productId}`}
                            inputMode="decimal"
                            placeholder="0"
                            maxLength={20}
                            aria-label={`Return quantity for ${item.productName}`}
                            className="h-9 w-24"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="return-reason">Reason</Label>
                <Input
                  id="return-reason"
                  name="reason"
                  required
                  maxLength={64}
                  placeholder="e.g. DAMAGED"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="return-notes">Notes (optional)</Label>
                <Input
                  id="return-notes"
                  name="notes"
                  maxLength={2000}
                  placeholder="Anything the distributor should know"
                />
              </div>
            </div>

            <Button type="submit" disabled={raise.isPending || selectedOrder === ''}>
              {raise.isPending ? 'Sending…' : 'Request return'}
            </Button>
          </form>
        )}
      </Card>

      {returns.isPending ? (
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-11 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-11 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-11 w-3/4 rounded-[var(--radius-card)]" />
        </div>
      ) : returns.isError || returns.data === undefined ? (
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load your returns</AlertTitle>
          <AlertDescription>Signing in again should fix it.</AlertDescription>
        </Alert>
      ) : returns.data.data.length === 0 ? (
        <EmptyState
          title="You have not raised any returns yet"
          description="Raise a return against a delivered order and it appears here with its approval, receipt and credit note status."
          icon={<ReturnIcon />}
          action={
            <LinkButton href="#raise-return" variant="secondary">
              Raise a return
            </LinkButton>
          }
        />
      ) : (
        <Card variant="outlined">
          <CardHeader>
            <CardTitle>Your returns</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Requested</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Reason</TableHeadCell>
                <TableHeadCell>Order</TableHeadCell>
                <TableHeadCell>Invoice</TableHeadCell>
                <TableHeadCell>
                  <span className="sr-only">Details</span>
                </TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {returns.data.data.map((item) => (
                <Fragment key={item.id}>
                  <TableRow>
                    <TableCell className="text-slate-500">
                      {formatDate(item.requestedAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[item.status] ?? 'neutral'}>
                        {STATUS_LABEL[item.status] ?? item.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-700">
                      {item.reason}
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {item.orderId === null ? '—' : `#${item.orderId.slice(0, 8)}`}
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {item.invoiceId === null ? '—' : `inv ${item.invoiceId.slice(0, 8)}`}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="secondary"
                        type="button"
                        onClick={() =>
                          setExpanded((current) => (current === item.id ? null : item.id))
                        }
                      >
                        {expanded === item.id ? 'Hide' : 'Details'}
                      </Button>
                    </TableCell>
                  </TableRow>
                  {expanded === item.id ? (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-slate-50">
                        {detail.isPending ? (
                          <div className="space-y-2" aria-hidden="true">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-2/3" />
                          </div>
                        ) : detail.isError || detail.data === undefined ? (
                          <Alert variant="danger" icon={<WarningIcon />}>
                            <AlertTitle>Could not load this return</AlertTitle>
                            <AlertDescription>Try again in a moment.</AlertDescription>
                          </Alert>
                        ) : (
                          <div className="space-y-3">
                            {detail.data.lines.length === 0 ? (
                              <p className="text-sm text-slate-500">
                                This request has no lines recorded.
                              </p>
                            ) : (
                              <Table className="shadow-none ring-slate-200">
                                <TableHead>
                                  <TableRow>
                                    <TableHeadCell>Product</TableHeadCell>
                                    <TableHeadCell>Quantity</TableHeadCell>
                                    <TableHeadCell>Net taxable</TableHeadCell>
                                    <TableHeadCell>GST rate</TableHeadCell>
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {detail.data.lines.map((line) => (
                                    <TableRow key={line.id}>
                                      <TableCell className="text-slate-900">
                                        {line.productName ?? line.productId}
                                      </TableCell>
                                      <TableCell>{line.quantity}</TableCell>
                                      <TableCell>₹{line.taxableValue}</TableCell>
                                      <TableCell>{line.taxRate}%</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            )}

                            <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                              <span>
                                Received:{' '}
                                {detail.data.receivedAt === null
                                  ? '—'
                                  : formatDate(detail.data.receivedAt)}
                                {detail.data.receivedWarehouseId === null
                                  ? ''
                                  : ` into ${detail.data.receivedWarehouseId}`}
                              </span>
                              {detail.data.creditNote !== null ? (
                                <span>
                                  Credit note{' '}
                                  <span className="font-mono">
                                    {detail.data.creditNote.creditNoteNumber}
                                  </span>{' '}
                                  for ₹{detail.data.creditNote.total}
                                </span>
                              ) : null}
                            </div>

                            {detail.data.decisionReason !== null ? (
                              <p className="text-sm text-slate-600">
                                Distributor note: {detail.data.decisionReason}
                              </p>
                            ) : null}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
