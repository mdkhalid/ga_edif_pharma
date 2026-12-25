'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createAuditApi } from '@medichain/api-client';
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
import type { AuditLogSummary, AuditOutcome } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const OUTCOME_VARIANT: Record<string, BadgeVariant> = {
  SUCCESS: 'success',
  FAILURE: 'danger',
};

/**
 * Chrome for the native `<select>` elements. The design system has no select
 * primitive yet, so the control is styled from the same tokens as `Input`
 * instead of being left to the browser default.
 */
const SELECT_CLASS =
  'block h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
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
        Loading the audit trail…
      </span>
    </Card>
  );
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
    return (
      <div className="space-y-6">
        <PageHeader
          title="Audit trail"
          description="The append-only record of every audited action in this tenant."
        />
        <TableSkeleton columns={7} />
      </div>
    );
  }

  if (logs.isError || logs.data === undefined) {
    const forbidden = logs.error instanceof ApiError && logs.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Audit trail"
          description="The append-only record of every audited action in this tenant."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load the audit trail</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the audit:read capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = logs.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit trail"
        description={
          <>
            {pageData.meta.total} append-only entr{pageData.meta.total === 1 ? 'y' : 'ies'}. A
            correlation id ties an entry to the logs and traces of the request that produced it.
          </>
        }
      />

      <Card size="sm">
        <form
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5"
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
            <Label htmlFor="audit-action">Action</Label>
            <Input
              id="audit-action"
              name="action"
              maxLength={120}
              defaultValue={action}
              placeholder="e.g. auth.login"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-entity">Entity</Label>
            <Input
              id="audit-entity"
              name="entity"
              maxLength={80}
              defaultValue={entity}
              placeholder="e.g. Order"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-outcome">Outcome</Label>
            <select
              id="audit-outcome"
              className={SELECT_CLASS}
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
            <Label htmlFor="audit-correlation">Correlation id</Label>
            <Input
              id="audit-correlation"
              name="correlationId"
              maxLength={64}
              defaultValue={correlationId}
              placeholder="Exact id"
            />
          </div>
          <Button type="submit">Filter</Button>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="No entries match"
          description="Try a broader action or clear the filters."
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
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
              <path d="M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1H9z" />
              <path d="M9 12h6M9 16h4" />
            </svg>
          }
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>When</TableHeadCell>
              <TableHeadCell>Action</TableHeadCell>
              <TableHeadCell>Outcome</TableHeadCell>
              <TableHeadCell>Actor</TableHeadCell>
              <TableHeadCell>Entity</TableHeadCell>
              <TableHeadCell>Correlation</TableHeadCell>
              <TableHeadCell>Detail</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-nowrap text-slate-500">
                  {new Date(entry.createdAt).toLocaleString()}
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-900">{entry.action}</TableCell>
                <TableCell>
                  <Badge variant={OUTCOME_VARIANT[entry.outcome] ?? 'neutral'}>
                    {entry.outcome.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell>
                  {entry.actorEmail ?? entry.actorId ?? entry.actorType}
                  <span className="block text-xs text-slate-500">
                    {entry.actorRole ?? entry.actorType}
                  </span>
                </TableCell>
                <TableCell className="text-slate-500">
                  {entry.entity ?? '—'}
                  {entry.entityId !== null ? (
                    <span className="block font-mono text-xs">{entry.entityId.slice(0, 8)}</span>
                  ) : null}
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-500">
                  {entry.correlationId ?? '—'}
                </TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-expanded={openId === entry.id}
                    onClick={() => setOpenId(openId === entry.id ? null : entry.id)}
                  >
                    {openId === entry.id ? 'Hide' : 'View'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {openId !== null && (
        <AuditDetail
          entry={rows.find((entry) => entry.id === openId) ?? null}
          onClose={() => setOpenId(null)}
        />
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
      <div className="space-y-4 text-sm">
        {entry === null ? (
          <Alert variant="warning">
            <AlertDescription>That entry is no longer on this page.</AlertDescription>
          </Alert>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Request id
                </dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                  {entry.requestId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">IP</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                  {entry.ipAddress ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  User agent
                </dt>
                <dd className="mt-0.5 break-words text-slate-700">{entry.userAgent ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Tenant
                </dt>
                <dd className="mt-0.5 break-all text-slate-700">{entry.tenantId}</dd>
              </div>
            </dl>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                Changes
              </p>
              <pre className="overflow-x-auto rounded-[var(--radius-control)] bg-slate-50 p-3 text-xs text-slate-700">
                {formatValue(entry.changes)}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                Metadata
              </p>
              <pre className="overflow-x-auto rounded-[var(--radius-control)] bg-slate-50 p-3 text-xs text-slate-700">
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
