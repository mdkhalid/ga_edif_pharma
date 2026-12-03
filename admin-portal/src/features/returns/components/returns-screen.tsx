'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createReturnsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import {
  Capability,
  type ReturnRequestSummary,
  type ReturnStatus,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_TONE: Record<string, string> = {
  REQUESTED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  APPROVED: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  RECEIVED: 'bg-green-50 text-green-700 ring-green-600/20',
  CREDITED: 'bg-green-50 text-green-700 ring-green-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
};

const STATUSES: readonly ReturnStatus[] = [
  'REQUESTED',
  'APPROVED',
  'REJECTED',
  'RECEIVED',
  'CREDITED',
  'CANCELLED',
];

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

/**
 * Return-request queue with the full B2 lifecycle.
 *
 * A request is raised by the buyer, approved or rejected here, then received
 * into a warehouse (which moves stock) and credited with a GST credit note
 * (which creates a money document). The three writes are separate capabilities
 * on the server; this screen only offers the action the request's state and the
 * caller's capabilities allow.
 */
export function ReturnsScreen() {
  const { can } = usePermission();
  const queryClient = useQueryClient();
  const canDecide = can(Capability.RETURN_APPROVE);
  const canReceive = can(Capability.RETURN_RECEIVE);
  const canCredit = can(Capability.CREDIT_NOTE_WRITE);

  const [status, setStatus] = useState<'ALL' | ReturnStatus>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [reason, setReason] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const returns = useQuery({
    queryKey: ['returns', 'list', status, organisationId, reason, page],
    queryFn: () =>
      callAuthed((client) =>
        createReturnsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          organisationId: organisationId.trim() === '' ? undefined : organisationId.trim(),
          reason: reason.trim() === '' ? undefined : reason.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['returns'] });
  }

  const approve = useMutation({
    mutationFn: (input: { id: string; reason?: string }) =>
      callAuthed((client) => createReturnsApi(client).approve(input.id, input.reason)),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Return approved.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const reject = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      callAuthed((client) => createReturnsApi(client).reject(input.id, input.reason)),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Return rejected.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  if (returns.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (returns.isError || returns.data === undefined) {
    const forbidden = returns.error instanceof ApiError && returns.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load returns</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the return:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = returns.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Returns</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} return request{pageData.meta.total === 1 ? '' : 's'} in this
          tenant. Decide a pending request, receive approved goods into stock, then issue the
          credit note.
        </p>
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

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setOrganisationId(String(form.get('organisationId') ?? '').trim());
          setReason(String(form.get('reason') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="returns-status">
            Status
          </label>
          <select
            id="returns-status"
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
          <label className="block text-sm font-medium text-slate-700" htmlFor="returns-org">
            Organisation id
          </label>
          <input
            id="returns-org"
            name="organisationId"
            maxLength={36}
            defaultValue={organisationId}
            placeholder="UUID"
            className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="returns-reason">
            Reason
          </label>
          <input
            id="returns-reason"
            name="reason"
            maxLength={64}
            defaultValue={reason}
            placeholder="e.g. DAMAGED"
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
            <CardTitle>No returns match</CardTitle>
            <CardDescription>Try a broader filter or clear it.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Requested</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Organisation</th>
                  <th className="p-3">Order / invoice</th>
                  <th className="p-3">Decided</th>
                  <th className="p-3">Decision</th>
                  <th className="p-3">Detail</th>
                </tr>
              </thead>
              <tbody>
                {pageData.data.map((item) => (
                  <Fragment key={item.id}>
                    <tr className="border-t border-slate-200">
                      <td className="p-3 text-slate-500">{formatDate(item.requestedAt)}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs ring-1 ${
                            STATUS_TONE[item.status] ?? 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.status.toLowerCase()}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-xs text-slate-900">{item.reason}</td>
                      <td className="p-3 font-mono text-xs text-slate-500">
                        {item.organisationId.slice(0, 8)}
                      </td>
                      <td className="p-3 text-slate-500">
                        {item.orderId === null ? '—' : item.orderId.slice(0, 8)}
                        {item.invoiceId !== null ? (
                          <span className="block text-xs">inv {item.invoiceId.slice(0, 8)}</span>
                        ) : null}
                      </td>
                      <td className="p-3 text-slate-500">
                        {formatDate(item.decidedAt)}
                        {item.decisionReason !== null ? (
                          <span className="block text-xs">{item.decisionReason}</span>
                        ) : null}
                      </td>
                      <td className="p-3">
                        {canDecide && item.status === 'REQUESTED' ? (
                          <ReturnDecision
                            key={item.id}
                            request={item}
                            busy={busy === item.id}
                            onApprove={(decisionReason) =>
                              approve.mutate({
                                id: item.id,
                                ...(decisionReason === '' ? {} : { reason: decisionReason }),
                              })
                            }
                            onReject={(decisionReason) =>
                              reject.mutate({ id: item.id, reason: decisionReason })
                            }
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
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
                          {expanded === item.id ? 'Hide' : 'View'}
                        </Button>
                      </td>
                    </tr>
                    {expanded === item.id ? (
                      <tr className="border-t border-slate-200">
                        <td colSpan={8} className="bg-slate-50 p-4">
                          <ReturnDetail
                            requestId={item.id}
                            canReceive={canReceive}
                            canCredit={canCredit}
                            onChanged={refresh}
                          />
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

function ReturnDecision({
  request,
  busy,
  onApprove,
  onReject,
}: {
  request: ReturnRequestSummary;
  busy: boolean;
  onApprove: (reason: string) => void;
  onReject: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  return (
    <div className="space-y-1.5">
      <input
        aria-label={`Decision reason for ${request.id.slice(0, 8)}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        placeholder="reason (required to reject)"
        className="h-8 w-48 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-xs"
      />
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy}
          onClick={() => onApprove(reason.trim())}
        >
          Approve
        </Button>
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy || reason.trim() === ''}
          onClick={() => onReject(reason.trim())}
        >
          Reject
        </Button>
      </div>
    </div>
  );
}

/**
 * Lines and the two stock/money actions, fetched only when a row is expanded.
 *
 * `crypto.randomUUID()` is the idempotency key for each attempt: a double click
 * or a retried request must not receive stock twice or issue two credit notes.
 */
function ReturnDetail({
  requestId,
  canReceive,
  canCredit,
  onChanged,
}: {
  requestId: string;
  canReceive: boolean;
  canCredit: boolean;
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const [warehouseId, setWarehouseId] = useState('WH-1');
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['returns', 'detail', requestId],
    queryFn: () => callAuthed((client) => createReturnsApi(client).getById(requestId)),
  });

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['returns'] });
    onChanged();
  }

  const receive = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createReturnsApi(client).receive(
          requestId,
          { warehouseId: warehouseId.trim() },
          crypto.randomUUID(),
        ),
      ),
    onMutate: () => {
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Goods received into stock.');
    },
    onError: (error) => setActionError(errorMessage(error)),
  });

  const credit = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createReturnsApi(client).issueCreditNote(requestId, {}, crypto.randomUUID()),
      ),
    onMutate: () => {
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Credit note issued.');
    },
    onError: (error) => setActionError(errorMessage(error)),
  });

  if (detail.isPending) {
    return <div className="h-20 animate-pulse rounded bg-slate-200" />;
  }

  if (detail.isError || detail.data === undefined) {
    return (
      <p className="text-sm text-red-700">
        {detail.error instanceof ApiError
          ? detail.error.message
          : 'Could not load this return detail.'}
      </p>
    );
  }

  const data = detail.data;

  return (
    <div className="space-y-4">
      {data.lines.length === 0 ? (
        <p className="text-sm text-slate-500">
          This request has no lines — it was raised before line-level returns existed, so it
          cannot be received or credited.
        </p>
      ) : (
        <table className="w-full border border-slate-200 bg-white text-sm">
          <thead>
            <tr className="bg-slate-100 text-left text-xs uppercase text-slate-500">
              <th className="p-2">Product</th>
              <th className="p-2">Quantity</th>
              <th className="p-2">Unit price</th>
              <th className="p-2">Net taxable</th>
              <th className="p-2">GST rate</th>
              <th className="p-2">HSN</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((line) => (
              <tr key={line.id} className="border-t border-slate-200">
                <td className="p-2 text-slate-900">{line.productName ?? line.productId}</td>
                <td className="p-2 text-slate-700">{line.quantity}</td>
                <td className="p-2 text-slate-700">₹{line.unitPrice}</td>
                <td className="p-2 text-slate-700">₹{line.taxableValue}</td>
                <td className="p-2 text-slate-700">{line.taxRate}%</td>
                <td className="p-2 font-mono text-xs text-slate-500">{line.hsnCode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="flex flex-wrap items-end gap-4 text-sm text-slate-600">
        <span>
          Received: {formatDate(data.receivedAt)}
          {data.receivedWarehouseId !== null ? ` into ${data.receivedWarehouseId}` : ''}
        </span>
        {data.creditNote !== null ? (
          <span>
            Credit note <span className="font-mono">{data.creditNote.creditNoteNumber}</span> for
            ₹{data.creditNote.total}
          </span>
        ) : null}
      </div>

      {actionError !== null ? (
        <p className="text-sm text-red-700">{actionError}</p>
      ) : null}
      {notice !== null ? <p className="text-sm text-green-700">{notice}</p> : null}

      {data.status === 'APPROVED' && canReceive ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              className="block text-xs font-medium text-slate-700"
              htmlFor={`receive-warehouse-${requestId}`}
            >
              Receive into warehouse
            </label>
            <input
              id={`receive-warehouse-${requestId}`}
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value)}
              maxLength={100}
              className="h-9 w-48 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-sm"
            />
          </div>
          <Button
            size="sm"
            type="button"
            disabled={receive.isPending || warehouseId.trim() === ''}
            onClick={() => receive.mutate()}
          >
            Receive goods
          </Button>
        </div>
      ) : null}

      {data.status === 'RECEIVED' && canCredit ? (
        <Button
          size="sm"
          type="button"
          disabled={credit.isPending || data.lines.length === 0}
          onClick={() => credit.mutate()}
        >
          Issue credit note
        </Button>
      ) : null}
    </div>
  );
}
