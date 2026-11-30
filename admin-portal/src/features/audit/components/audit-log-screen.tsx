'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createAuditApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { AuditLogSummary, AuditOutcome } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const OUTCOME_TONE: Record<string, string> = {
  SUCCESS: 'bg-green-50 text-green-700 ring-green-600/20',
  FAILURE: 'bg-red-50 text-red-700 ring-red-600/20',
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

/**
 * Read-only view of the append-only audit trail (B2).
 *
 * There is no edit or delete control here, and none on the API: the trail is
 * evidence, so the only operations are filtered reads. The row expansion shows
 * the field-level diff and metadata exactly as the writer recorded them — it
 * never reconstructs a "friendlier" version that could differ from the log.
 */
export function AuditLogScreen() {
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [outcome, setOutcome] = useState<'ALL' | AuditOutcome>('ALL');
  const [correlationId, setCorrelationId] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const logs = useQuery({
    queryKey: ['audit', 'list', action, entity, outcome, correlationId, page],
    queryFn: () =>
      callAuthed((client) =>
        createAuditApi(client).list({
          action: action.trim() === '' ? undefined : action.trim(),
          entity: entity.trim() === '' ? undefined : entity.trim(),
          outcome: outcome === 'ALL' ? undefined : outcome,
          correlationId: correlationId.trim() === '' ? undefined : correlationId.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  if (logs.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (logs.isError || logs.data === undefined) {
    const forbidden = logs.error instanceof ApiError && logs.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load the audit trail</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the audit:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = logs.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Audit trail</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} append-only entr{pageData.meta.total === 1 ? 'y' : 'ies'}. A
          correlation id ties an entry to the logs and traces of the request that produced it.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setAction(String(form.get('action') ?? '').trim());
          setEntity(String(form.get('entity') ?? '').trim());
          setCorrelationId(String(form.get('correlationId') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="audit-action">
            Action
          </label>
          <input
            id="audit-action"
            name="action"
            maxLength={120}
            defaultValue={action}
            placeholder="e.g. auth.login"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="audit-entity">
            Entity
          </label>
          <input
            id="audit-entity"
            name="entity"
            maxLength={80}
            defaultValue={entity}
            placeholder="e.g. Order"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="audit-outcome">
            Outcome
          </label>
          <select
            id="audit-outcome"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            value={outcome}
            onChange={(event) => {
              setOutcome(event.target.value as typeof outcome);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILURE">Failure</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="audit-correlation">
            Correlation id
          </label>
          <input
            id="audit-correlation"
            name="correlationId"
            maxLength={64}
            defaultValue={correlationId}
            placeholder="Exact id"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <Button size="sm" type="submit">
          Filter
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No entries match</CardTitle>
            <CardDescription>Try a broader action or clear the filters.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">When</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Outcome</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Entity</th>
                  <th className="p-3">Correlation</th>
                  <th className="p-3">Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-200">
                    <td className="p-3 text-slate-500">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-900">{entry.action}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ring-1 ${
                          OUTCOME_TONE[entry.outcome] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {entry.outcome.toLowerCase()}
                      </span>
                    </td>
                    <td className="p-3">
                      {entry.actorEmail ?? entry.actorId ?? entry.actorType}
                      <span className="block text-xs text-slate-500">
                        {entry.actorRole ?? entry.actorType}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500">
                      {entry.entity ?? '—'}
                      {entry.entityId !== null ? (
                        <span className="block font-mono text-xs">{entry.entityId.slice(0, 8)}</span>
                      ) : null}
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {entry.correlationId ?? '—'}
                    </td>
                    <td className="p-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setOpenId(openId === entry.id ? null : entry.id)}
                      >
                        {openId === entry.id ? 'Hide' : 'View'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {openId !== null && (
        <AuditDetail
          entry={rows.find((entry) => entry.id === openId) ?? null}
          onClose={() => setOpenId(null)}
        />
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

function AuditDetail({
  entry,
  onClose,
}: {
  entry: AuditLogSummary | null;
  onClose: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Entry detail</CardTitle>
        <CardDescription>
          The diff and metadata are shown as written; the trail cannot be edited from here.
        </CardDescription>
      </CardHeader>
      <div className="space-y-4 px-6 pb-6 text-sm">
        {entry === null ? (
          <p className="text-danger-600">That entry is no longer on this page.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <p className="text-slate-600">
                Request id: <span className="font-mono text-xs">{entry.requestId ?? '—'}</span>
              </p>
              <p className="text-slate-600">
                IP: <span className="font-mono text-xs">{entry.ipAddress ?? '—'}</span>
              </p>
              <p className="text-slate-600">User agent: {entry.userAgent ?? '—'}</p>
              <p className="text-slate-600">Tenant: {entry.tenantId}</p>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">Changes</p>
              <pre className="overflow-x-auto rounded bg-slate-50 p-3 text-xs text-slate-700">
                {formatValue(entry.changes)}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">Metadata</p>
              <pre className="overflow-x-auto rounded bg-slate-50 p-3 text-xs text-slate-700">
                {formatValue(entry.metadata)}
              </pre>
            </div>
          </>
        )}
        <Button size="sm" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Card>
  );
}
