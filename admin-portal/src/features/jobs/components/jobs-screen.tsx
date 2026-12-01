'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createJobsApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { OutboxStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_TONE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PROCESSING: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  PUBLISHED: 'bg-green-50 text-green-700 ring-green-600/20',
  FAILED: 'bg-red-50 text-red-700 ring-red-600/20',
  DEAD: 'bg-red-50 text-red-700 ring-red-600/20',
};

const STATUSES: readonly OutboxStatus[] = [
  'PENDING',
  'PROCESSING',
  'PUBLISHED',
  'FAILED',
  'DEAD',
];

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

/**
 * Read-only outbox monitor (B2).
 *
 * The payload is not fetched or rendered: it can hold order and organisation
 * data that a queue viewer does not need. There is no retry or purge control —
 * those change delivery and belong to a separate, audited slice. The API
 * guards the capability on every request; this screen only avoids offering a
 * call that would 403.
 */
export function JobsScreen() {
  const [status, setStatus] = useState<'ALL' | OutboxStatus>('ALL');
  const [eventType, setEventType] = useState('');
  const [aggregateType, setAggregateType] = useState('');
  const [page, setPage] = useState(1);

  const jobs = useQuery({
    queryKey: ['jobs', 'list', status, eventType, aggregateType, page],
    queryFn: () =>
      callAuthed((client) =>
        createJobsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          eventType: eventType.trim() === '' ? undefined : eventType.trim(),
          aggregateType: aggregateType.trim() === '' ? undefined : aggregateType.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  if (jobs.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (jobs.isError || jobs.data === undefined) {
    const forbidden = jobs.error instanceof ApiError && jobs.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load the job queue</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the job:manage capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = jobs.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Jobs</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} outbox event{pageData.meta.total === 1 ? '' : 's'} in this
          tenant. Read-only: retries and purges are not available here.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setEventType(String(form.get('eventType') ?? '').trim());
          setAggregateType(String(form.get('aggregateType') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="jobs-status">
            Status
          </label>
          <select
            id="jobs-status"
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
          <label className="block text-sm font-medium text-slate-700" htmlFor="jobs-event">
            Event type
          </label>
          <input
            id="jobs-event"
            name="eventType"
            maxLength={120}
            defaultValue={eventType}
            placeholder="e.g. order.placed"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="jobs-aggregate">
            Aggregate type
          </label>
          <input
            id="jobs-aggregate"
            name="aggregateType"
            maxLength={80}
            defaultValue={aggregateType}
            placeholder="e.g. CustomerOrder"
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
            <CardTitle>No jobs match</CardTitle>
            <CardDescription>Try a broader filter or clear it.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Created</th>
                  <th className="p-3">Event</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3">Published</th>
                  <th className="p-3">Last error</th>
                </tr>
              </thead>
              <tbody>
                {pageData.data.map((job) => (
                  <tr key={job.id} className="border-t border-slate-200">
                    <td className="p-3 text-slate-500">{formatDate(job.createdAt)}</td>
                    <td className="p-3">
                      <span className="font-mono text-xs text-slate-900">{job.eventType}</span>
                      <span className="block text-xs text-slate-500">
                        {job.aggregateType} · {job.aggregateId.slice(0, 8)}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ring-1 ${
                          STATUS_TONE[job.status] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {job.status.toLowerCase()}
                      </span>
                    </td>
                    <td className="p-3 text-slate-700">
                      {job.attempts}/{job.maxAttempts}
                    </td>
                    <td className="p-3 text-slate-500">{formatDate(job.publishedAt)}</td>
                    <td className="max-w-xs truncate p-3 text-slate-500" title={job.lastError ?? ''}>
                      {job.lastError ?? '—'}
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
