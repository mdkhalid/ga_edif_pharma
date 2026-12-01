'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createReturnsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { ReturnStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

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

/**
 * Read-only return-request viewer (B2).
 *
 * Approving, receiving and crediting a return change stock and money, so they
 * are an audited write slice and are not offered here. The API is the authority
 * on `return:read`; this screen only avoids a call that would 403.
 */
export function ReturnsScreen() {
  const [status, setStatus] = useState<'ALL' | ReturnStatus>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [reason, setReason] = useState('');
  const [page, setPage] = useState(1);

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
          tenant. Read-only: approval, receipt and crediting are not available here.
        </p>
      </div>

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
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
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
                </tr>
              </thead>
              <tbody>
                {pageData.data.map((item) => (
                  <tr key={item.id} className="border-t border-slate-200">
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
