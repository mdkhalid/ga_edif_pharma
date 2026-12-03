'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createOrdersApi, createReturnsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { ReturnStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_LABEL: Record<ReturnStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RECEIVED: 'Received',
  CREDITED: 'Credited',
  CANCELLED: 'Cancelled',
};

const QUANTITY = /^\d+(\.\d{1,4})?$/;

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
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
      setNotice('Return requested. You can follow its status below.');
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
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Returns</h1>
        <p className="mt-1 text-sm text-slate-500">
          Request a return against a delivered order and follow it through approval, receipt and
          credit note.
        </p>
      </div>

      {error !== null ? <p className="text-sm text-red-600">{error}</p> : null}
      {notice !== null ? <p className="text-sm text-green-700">{notice}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle>Raise a return</CardTitle>
          <CardDescription>
            Only delivered orders can be returned. Quantities are capped at what earlier returns
            left open.
          </CardDescription>
        </CardHeader>

        {orders.isPending ? (
          <div className="mx-6 mb-6 h-16 animate-pulse rounded bg-slate-200" />
        ) : orders.isError || orders.data === undefined ? (
          <p className="px-6 pb-6 text-sm text-slate-500">Could not load your orders.</p>
        ) : delivered.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-slate-500">
            You have no delivered orders to return yet.
          </p>
        ) : (
          <form
            className="space-y-4 px-6 pb-6"
            onSubmit={(event) => {
              event.preventDefault();
              submit(event.currentTarget);
            }}
          >
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="return-order">
                Delivered order
              </label>
              <select
                id="return-order"
                value={selectedOrder}
                onChange={(event) => {
                  setSelectedOrder(event.target.value);
                  setError(null);
                  setNotice(null);
                }}
                className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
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
                <div className="h-16 animate-pulse rounded bg-slate-200" />
              ) : order.isError || order.data === undefined ? (
                <p className="text-sm text-slate-500">Could not load that order.</p>
              ) : (
                <table className="w-full border border-slate-200 text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left">
                      <th className="p-2">Product</th>
                      <th className="p-2">Ordered</th>
                      <th className="p-2">Unit price</th>
                      <th className="p-2">Return quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.data.items.map((item) => (
                      <tr key={item.productId} className="border-t border-slate-200">
                        <td className="p-2 text-slate-900">{item.productName}</td>
                        <td className="p-2 text-slate-600">{item.quantity}</td>
                        <td className="p-2 text-slate-600">₹{item.price}</td>
                        <td className="p-2">
                          <input
                            name={`qty-${item.productId}`}
                            inputMode="decimal"
                            placeholder="0"
                            maxLength={20}
                            aria-label={`Return quantity for ${item.productName}`}
                            className="h-8 w-24 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}

            <div className="flex flex-wrap gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700" htmlFor="return-reason">
                  Reason
                </label>
                <input
                  id="return-reason"
                  name="reason"
                  required
                  maxLength={64}
                  placeholder="e.g. DAMAGED"
                  className="h-9 w-56 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
                />
              </div>
              <div className="min-w-64 flex-1 space-y-1.5">
                <label className="block text-sm font-medium text-slate-700" htmlFor="return-notes">
                  Notes (optional)
                </label>
                <input
                  id="return-notes"
                  name="notes"
                  maxLength={2000}
                  placeholder="Anything the distributor should know"
                  className="h-9 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
                />
              </div>
            </div>

            <Button size="sm" type="submit" disabled={raise.isPending || selectedOrder === ''}>
              {raise.isPending ? 'Sending…' : 'Request return'}
            </Button>
          </form>
        )}
      </Card>

      {returns.isPending ? (
        <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />
      ) : returns.isError || returns.data === undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>Could not load your returns</CardTitle>
            <CardDescription>Signing in again should fix it.</CardDescription>
          </CardHeader>
        </Card>
      ) : returns.data.data.length === 0 ? (
        <p className="text-sm text-slate-500">You have not raised any returns yet.</p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Your returns</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Requested</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Order</th>
                  <th className="p-3">Invoice</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {returns.data.data.map((item) => (
                  <Fragment key={item.id}>
                    <tr className="border-t border-slate-200">
                      <td className="p-3 text-slate-500">{formatDate(item.requestedAt)}</td>
                      <td className="p-3 text-slate-900">
                        {STATUS_LABEL[item.status] ?? item.status}
                      </td>
                      <td className="p-3 font-mono text-xs text-slate-700">{item.reason}</td>
                      <td className="p-3 text-slate-500">
                        {item.orderId === null ? '—' : `#${item.orderId.slice(0, 8)}`}
                      </td>
                      <td className="p-3 text-slate-500">
                        {item.invoiceId === null ? '—' : `inv ${item.invoiceId.slice(0, 8)}`}
                      </td>
                      <td className="p-3">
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
                      </td>
                    </tr>
                    {expanded === item.id ? (
                      <tr className="border-t border-slate-200">
                        <td colSpan={6} className="bg-slate-50 p-4">
                          {detail.isPending ? (
                            <div className="h-16 animate-pulse rounded bg-slate-200" />
                          ) : detail.isError || detail.data === undefined ? (
                            <p className="text-sm text-slate-500">
                              Could not load this return.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {detail.data.lines.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                  This request has no lines recorded.
                                </p>
                              ) : (
                                <table className="w-full border border-slate-200 bg-white text-sm">
                                  <thead>
                                    <tr className="bg-slate-100 text-left text-xs uppercase text-slate-500">
                                      <th className="p-2">Product</th>
                                      <th className="p-2">Quantity</th>
                                      <th className="p-2">Net taxable</th>
                                      <th className="p-2">GST rate</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {detail.data.lines.map((line) => (
                                      <tr key={line.id} className="border-t border-slate-200">
                                        <td className="p-2 text-slate-900">
                                          {line.productName ?? line.productId}
                                        </td>
                                        <td className="p-2 text-slate-600">{line.quantity}</td>
                                        <td className="p-2 text-slate-600">
                                          ₹{line.taxableValue}
                                        </td>
                                        <td className="p-2 text-slate-600">{line.taxRate}%</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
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
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
