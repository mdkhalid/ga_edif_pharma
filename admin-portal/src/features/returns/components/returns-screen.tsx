'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createReturnsApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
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
  type ReturnRequestSummary,
  type ReturnStatus,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  REQUESTED: 'warning',
  APPROVED: 'brand',
  REJECTED: 'danger',
  RECEIVED: 'success',
  CREDITED: 'success',
  CANCELLED: 'neutral',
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
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <Card>
          <div className="flex flex-wrap items-end gap-4">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-56" />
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

  if (returns.isError || returns.data === undefined) {
    const forbidden = returns.error instanceof ApiError && returns.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Returns"
          description="Decide a pending request, receive approved goods into stock, then issue the credit note."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load returns</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the return:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = returns.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Returns"
        description={`${pageData.meta.total} return request${
          pageData.meta.total === 1 ? '' : 's'
        } in this tenant. Decide a pending request, receive approved goods into stock, then issue the credit note.`}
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

      <Card>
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
            <Label htmlFor="returns-status">Status</Label>
            <select
              id="returns-status"
              className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm text-slate-900"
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
            <Label htmlFor="returns-org">Organisation id</Label>
            <Input
              id="returns-org"
              name="organisationId"
              maxLength={36}
              defaultValue={organisationId}
              placeholder="UUID"
              className="w-72"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="returns-reason">Reason</Label>
            <Input
              id="returns-reason"
              name="reason"
              maxLength={64}
              defaultValue={reason}
              placeholder="e.g. DAMAGED"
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
                d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"
              />
            </svg>
          }
          title="No returns match"
          description="Try a broader filter or clear it."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Requested</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell>Reason</TableHeadCell>
              <TableHeadCell>Organisation</TableHeadCell>
              <TableHeadCell>Order / invoice</TableHeadCell>
              <TableHeadCell>Decided</TableHeadCell>
              <TableHeadCell>Decision</TableHeadCell>
              <TableHeadCell>Detail</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageData.data.map((item) => (
              <Fragment key={item.id}>
                <TableRow>
                  <TableCell className="text-slate-500">{formatDate(item.requestedAt)}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[item.status] ?? 'neutral'}>
                      {item.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-900">{item.reason}</TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">
                    {item.organisationId.slice(0, 8)}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {item.orderId === null ? '—' : item.orderId.slice(0, 8)}
                    {item.invoiceId !== null ? (
                      <span className="block text-xs">inv {item.invoiceId.slice(0, 8)}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {formatDate(item.decidedAt)}
                    {item.decisionReason !== null ? (
                      <span className="block text-xs">{item.decisionReason}</span>
                    ) : null}
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      aria-expanded={expanded === item.id}
                      onClick={() =>
                        setExpanded((current) => (current === item.id ? null : item.id))
                      }
                    >
                      {expanded === item.id ? 'Hide' : 'View'}
                    </Button>
                  </TableCell>
                </TableRow>
                {expanded === item.id ? (
                  <TableRow>
                    <TableCell colSpan={8} className="bg-slate-50 p-4">
                      <ReturnDetail
                        requestId={item.id}
                        canReceive={canReceive}
                        canCredit={canCredit}
                        onChanged={refresh}
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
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
      <Input
        aria-label={`Decision reason for ${request.id.slice(0, 8)}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        placeholder="reason (required to reject)"
        className="h-8 w-48 px-2 text-xs"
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
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
        <Skeleton className="h-4 w-64" />
      </div>
    );
  }

  if (detail.isError || detail.data === undefined) {
    return (
      <Alert variant="danger">
        <AlertDescription>
          {detail.error instanceof ApiError
            ? detail.error.message
            : 'Could not load this return detail.'}
        </AlertDescription>
      </Alert>
    );
  }

  const data = detail.data;

  return (
    <div className="space-y-4">
      {data.lines.length === 0 ? (
        <EmptyState
          title="No lines on this request"
          description="This request was raised before line-level returns existed, so it cannot be received or credited."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Product</TableHeadCell>
              <TableHeadCell className="text-right">Quantity</TableHeadCell>
              <TableHeadCell className="text-right">Unit price</TableHeadCell>
              <TableHeadCell className="text-right">Net taxable</TableHeadCell>
              <TableHeadCell className="text-right">GST rate</TableHeadCell>
              <TableHeadCell>HSN</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="text-slate-900">{line.productName ?? line.productId}</TableCell>
                <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                <TableCell className="text-right tabular-nums">₹{line.unitPrice}</TableCell>
                <TableCell className="text-right tabular-nums">₹{line.taxableValue}</TableCell>
                <TableCell className="text-right tabular-nums">{line.taxRate}%</TableCell>
                <TableCell className="font-mono text-xs text-slate-500">{line.hsnCode}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-wrap items-end gap-4 text-sm text-slate-600">
        <span>
          Received: {formatDate(data.receivedAt)}
          {data.receivedWarehouseId !== null ? ` into ${data.receivedWarehouseId}` : ''}
        </span>
        {data.creditNote !== null ? (
          <span>
            Credit note <span className="font-mono">{data.creditNote.creditNoteNumber}</span> for ₹
            {data.creditNote.total}
          </span>
        ) : null}
      </div>

      {actionError !== null ? (
        <Alert variant="danger">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      {notice !== null ? (
        <Alert variant="success">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {data.status === 'APPROVED' && canReceive ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor={`receive-warehouse-${requestId}`}>Receive into warehouse</Label>
            <Input
              id={`receive-warehouse-${requestId}`}
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value)}
              maxLength={100}
              className="w-48"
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
