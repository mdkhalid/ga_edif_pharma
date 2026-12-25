'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createPaymentsApi } from '@medichain/api-client';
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
import { Capability, type PaymentStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  PENDING: 'warning',
  PROCESSING: 'brand',
  AUTHORIZED: 'brand',
  CAPTURED: 'success',
  FAILED: 'danger',
  REFUNDED: 'neutral',
  PARTIALLY_REFUNDED: 'neutral',
  CANCELLED: 'danger',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Chrome for the native `<select>` elements. The design system has no select
 * primitive yet, so the control is styled from the same tokens as `Input`
 * instead of being left to the browser default.
 */
const SELECT_CLASS =
  'block h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

function optionalUuid(raw: string): string | undefined {
  const value = raw.trim();
  return UUID.test(value) ? value : undefined;
}

function invalidUuid(raw: string): boolean {
  return raw.trim() !== '' && !UUID.test(raw.trim());
}

/** Mirrors the final table: a header strip, then one block per row. */
function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <Card>
      <div className="space-y-4" aria-hidden="true">
        <div className="flex flex-wrap gap-6">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-3 w-20" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex flex-wrap items-center gap-6">
            {Array.from({ length: columns }, (_, cell) => (
              <Skeleton key={cell} className="h-4 w-24" />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading payments…
      </span>
    </Card>
  );
}

/** Mirrors the detail panel's field grid. */
function DetailSkeleton() {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading payment details…
      </span>
    </div>
  );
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
    return (
      <div className="space-y-6">
        <PageHeader
          title="Payments"
          description="Payment records persisted by the service, with the refund control finance holds."
        />
        <TableSkeleton columns={7} />
      </div>
    );
  }

  if (payments.isError || payments.data === undefined) {
    const forbidden = payments.error instanceof ApiError && payments.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Payments"
          description="Payment records persisted by the service, with the refund control finance holds."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load payments</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the payment:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = payments.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description={
          <>
            {pageData.meta.total} payment record{pageData.meta.total === 1 ? '' : 's'}. Amounts are
            the persisted order totals; refunds are initiated through the configured gateway.
          </>
        }
      />

      <Card size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setOrganisationId(String(form.get('organisationId') ?? '').trim());
            setOrderId(String(form.get('orderId') ?? '').trim());
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="payment-status">Status</Label>
            <select
              id="payment-status"
              className={SELECT_CLASS}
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
            <Label htmlFor="payment-org">Organisation id</Label>
            <Input
              id="payment-org"
              name="organisationId"
              maxLength={36}
              defaultValue={organisationId}
              placeholder="UUID (optional)"
              invalid={invalidUuid(organisationId)}
              aria-describedby={invalidUuid(organisationId) ? 'payment-org-hint' : undefined}
            />
            {invalidUuid(organisationId) ? (
              <Alert variant="danger" className="px-3 py-2 text-xs" id="payment-org-hint">
                <AlertDescription>Enter a UUID or leave this blank.</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-order">Order id</Label>
            <Input
              id="payment-order"
              name="orderId"
              maxLength={36}
              defaultValue={orderId}
              placeholder="UUID (optional)"
              invalid={invalidUuid(orderId)}
              aria-describedby={invalidUuid(orderId) ? 'payment-order-hint' : undefined}
            />
            {invalidUuid(orderId) ? (
              <Alert variant="danger" className="px-3 py-2 text-xs" id="payment-order-hint">
                <AlertDescription>Enter a UUID or leave this blank.</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <Button type="submit">Filter</Button>
        </form>
      </Card>

      {actionError !== null && (
        <Alert variant="danger">
          <AlertTitle>Refund failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="No payments match"
          description="Try another status or clear the id filters."
          icon={
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
              <path d="M6 15h4" />
            </svg>
          }
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Payment</TableHeadCell>
              <TableHeadCell>Order</TableHeadCell>
              <TableHeadCell>Provider</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell className="text-right">Amount</TableHeadCell>
              <TableHeadCell>Created</TableHeadCell>
              <TableHeadCell>Action</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-mono text-xs text-slate-700">
                  {payment.id.slice(0, 8)}
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-500">
                  {payment.orderId.slice(0, 8)}
                </TableCell>
                <TableCell>{payment.provider}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[payment.status] ?? 'neutral'}>
                    {payment.status.replace(/_/g, ' ').toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-medium tabular-nums text-slate-900">
                  ₹{payment.amount} {payment.currency}
                </TableCell>
                <TableCell className="whitespace-nowrap text-slate-500">
                  {new Date(payment.createdAt).toLocaleString()}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-expanded={openId === payment.id}
                      onClick={() => setOpenId(openId === payment.id ? null : payment.id)}
                    >
                      {openId === payment.id ? 'Hide' : 'Details'}
                    </Button>
                    {canRefund && payment.status === 'CAPTURED' ? (
                      refundingId === payment.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            aria-label="Refund reason"
                            className="h-9 w-48 sm:w-56"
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
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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
            <DetailSkeleton />
          ) : detail.isError || detail.data === undefined ? (
            <Alert variant="danger">
              <AlertDescription>Could not load this payment.</AlertDescription>
            </Alert>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Payment id
                </dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">
                  {detail.data.id}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Organisation
                </dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">
                  {detail.data.organisationId}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Order id
                </dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">
                  {detail.data.orderId}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Gateway reference
                </dt>
                <dd className="mt-1 break-all text-sm text-slate-900">
                  {detail.data.gatewayReference ?? '—'}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Idempotency key
                </dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">
                  {detail.data.idempotencyKey}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Status
                </dt>
                <dd className="mt-1 text-sm text-slate-900">{detail.data.status}</dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Created
                </dt>
                <dd className="mt-1 text-sm text-slate-900">
                  {new Date(detail.data.createdAt).toLocaleString()}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] bg-slate-50 p-3 ring-1 ring-slate-100">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Last updated
                </dt>
                <dd className="mt-1 text-sm text-slate-900">
                  {new Date(detail.data.updatedAt).toLocaleString()}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      )}

      <div className="flex flex-col gap-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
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
