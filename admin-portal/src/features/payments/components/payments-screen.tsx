'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createPaymentsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import { Capability, type PaymentStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_TONE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PROCESSING: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  AUTHORIZED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  CAPTURED: 'bg-green-50 text-green-700 ring-green-600/20',
  FAILED: 'bg-red-50 text-red-700 ring-red-600/20',
  REFUNDED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  PARTIALLY_REFUNDED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalUuid(raw: string): string | undefined {
  const value = raw.trim();
  return UUID.test(value) ? value : undefined;
}

function invalidUuid(raw: string): boolean {
  return raw.trim() !== '' && !UUID.test(raw.trim());
}

/**
 * Finance payment viewer (B2, A11 follow-up).
 *
 * The backend owns every money decision: this screen only reads the payment
 * rows the service persisted and offers a refund to staff who hold
 * `payment:refund`. The capability check below hides the control; the API
 * re-checks it on the request, and refuses a refund from anything but
 * `CAPTURED`. Requiring a reason here is a UI choice, not a server rule — the
 * service supplies a default when none is sent.
 */
export function PaymentsScreen() {
  const [status, setStatus] = useState<'ALL' | PaymentStatus>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const { can } = usePermission();
  const canRefund = can(Capability.PAYMENT_REFUND);
  const queryClient = useQueryClient();

  const payments = useQuery({
    queryKey: ['payments', 'list', status, organisationId, orderId, page],
    queryFn: () =>
      callAuthed((client) =>
        createPaymentsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          organisationId: optionalUuid(organisationId),
          orderId: optionalUuid(orderId),
          page,
          pageSize: 25,
        }),
      ),
  });

  const detail = useQuery({
    queryKey: ['payments', 'detail', openId],
    enabled: openId !== null,
    queryFn: () => callAuthed((client) => createPaymentsApi(client).getById(openId as string)),
  });

  const refund = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      callAuthed((client) => createPaymentsApi(client).refund(input.id, { reason: input.reason })),
    onSuccess: () => {
      setRefundingId(null);
      setReason('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (error: unknown) =>
      setActionError(error instanceof ApiError ? error.message : 'Could not initiate the refund.'),
  });

  if (payments.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (payments.isError || payments.data === undefined) {
    const forbidden = payments.error instanceof ApiError && payments.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load payments</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the payment:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = payments.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Payments</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} payment record{pageData.meta.total === 1 ? '' : 's'}. Amounts are the
          persisted order totals; refunds are initiated through the configured gateway.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setOrganisationId(String(form.get('organisationId') ?? '').trim());
          setOrderId(String(form.get('orderId') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="payment-status">
            Status
          </label>
          <select
            id="payment-status"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as typeof status);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            <option value="PENDING">Pending</option>
            <option value="PROCESSING">Processing</option>
            <option value="AUTHORIZED">Authorized</option>
            <option value="CAPTURED">Captured</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
            <option value="PARTIALLY_REFUNDED">Partially refunded</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="payment-org">
            Organisation id
          </label>
          <input
            id="payment-org"
            name="organisationId"
            maxLength={36}
            defaultValue={organisationId}
            placeholder="UUID (optional)"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
          {invalidUuid(organisationId) ? (
            <p className="text-xs text-danger-600">Enter a UUID or leave this blank.</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="payment-order">
            Order id
          </label>
          <input
            id="payment-order"
            name="orderId"
            maxLength={36}
            defaultValue={orderId}
            placeholder="UUID (optional)"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
          {invalidUuid(orderId) ? (
            <p className="text-xs text-danger-600">Enter a UUID or leave this blank.</p>
          ) : null}
        </div>
        <Button size="sm" type="submit">
          Filter
        </Button>
      </form>

      {actionError !== null && <p className="text-sm text-danger-600">{actionError}</p>}

      {rows.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No payments match</CardTitle>
            <CardDescription>Try another status or clear the id filters.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Payment</th>
                  <th className="p-3">Order</th>
                  <th className="p-3">Provider</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Created</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((payment) => (
                  <tr key={payment.id} className="border-t border-slate-200">
                    <td className="p-3 font-mono text-xs text-slate-700">{payment.id.slice(0, 8)}</td>
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {payment.orderId.slice(0, 8)}
                    </td>
                    <td className="p-3">{payment.provider}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ring-1 ${STATUS_TONE[payment.status] ?? ''}`}
                      >
                        {payment.status.replace(/_/g, ' ').toLowerCase()}
                      </span>
                    </td>
                    <td className="p-3 text-right font-medium text-slate-900">
                      ₹{payment.amount} {payment.currency}
                    </td>
                    <td className="p-3 text-slate-500">
                      {new Date(payment.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setOpenId(openId === payment.id ? null : payment.id)}
                        >
                          {openId === payment.id ? 'Hide' : 'Details'}
                        </Button>
                        {canRefund && payment.status === 'CAPTURED' ? (
                          refundingId === payment.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                aria-label="Refund reason"
                                className="h-9 rounded-[var(--radius-control)] border border-slate-300 px-2 text-sm"
                                maxLength={200}
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                placeholder="Reason for refund"
                              />
                              <Button
                                size="sm"
                                loading={refund.isPending}
                                disabled={reason.trim() === ''}
                                onClick={() =>
                                  refund.mutate({ id: payment.id, reason: reason.trim() })
                                }
                              >
                                Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setRefundingId(null);
                                  setReason('');
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setRefundingId(payment.id);
                                setReason('');
                                setActionError(null);
                              }}
                            >
                              Refund
                            </Button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {openId !== null && (
        <Card>
          <CardHeader>
            <CardTitle>Payment details</CardTitle>
            <CardDescription>
              Read from the payment the service stored, including the idempotency key that makes a
              repeated intent replay instead of charging twice.
            </CardDescription>
          </CardHeader>
          {detail.isPending ? (
            <p className="px-6 pb-6 text-sm text-slate-500">Loading details…</p>
          ) : detail.isError || detail.data === undefined ? (
            <p className="px-6 pb-6 text-sm text-danger-600">Could not load this payment.</p>
          ) : (
            <div className="grid gap-3 px-6 pb-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Payment id</p>
                <p className="break-all font-mono text-xs text-slate-900">{detail.data.id}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Organisation</p>
                <p className="break-all font-mono text-xs text-slate-900">
                  {detail.data.organisationId}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Order id</p>
                <p className="break-all font-mono text-xs text-slate-900">{detail.data.orderId}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Gateway reference</p>
                <p className="break-all text-sm text-slate-900">
                  {detail.data.gatewayReference ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Idempotency key</p>
                <p className="break-all font-mono text-xs text-slate-900">
                  {detail.data.idempotencyKey}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className="text-sm text-slate-900">{detail.data.status}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Created</p>
                <p className="text-sm text-slate-900">
                  {new Date(detail.data.createdAt).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Last updated</p>
                <p className="text-sm text-slate-900">
                  {new Date(detail.data.updatedAt).toLocaleString()}
                </p>
              </div>
            </div>
          )}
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
