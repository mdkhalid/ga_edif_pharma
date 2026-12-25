'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createJobsApi } from '@medichain/api-client';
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
import type { OutboxStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  PENDING: 'warning',
  PROCESSING: 'brand',
  PUBLISHED: 'success',
  FAILED: 'danger',
  DEAD: 'danger',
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
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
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

  if (jobs.isError || jobs.data === undefined) {
    const forbidden = jobs.error instanceof ApiError && jobs.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Jobs"
          description="Read-only: retries and purges are not available here."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load the job queue</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the job:manage capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = jobs.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs"
        description={`${pageData.meta.total} outbox event${
          pageData.meta.total === 1 ? '' : 's'
        } in this tenant. Read-only: retries and purges are not available here.`}
      />

      <Card>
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
            <Label htmlFor="jobs-status">Status</Label>
            <select
              id="jobs-status"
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
            <Label htmlFor="jobs-event">Event type</Label>
            <Input
              id="jobs-event"
              name="eventType"
              maxLength={120}
              defaultValue={eventType}
              placeholder="e.g. order.placed"
              className="w-64"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="jobs-aggregate">Aggregate type</Label>
            <Input
              id="jobs-aggregate"
              name="aggregateType"
              maxLength={80}
              defaultValue={aggregateType}
              placeholder="e.g. CustomerOrder"
              className="w-64"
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
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          }
          title="No jobs match"
          description="Try a broader filter or clear it."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Created</TableHeadCell>
              <TableHeadCell>Event</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell className="text-right">Attempts</TableHeadCell>
              <TableHeadCell>Published</TableHeadCell>
              <TableHeadCell>Last error</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageData.data.map((job) => (
              <TableRow key={job.id}>
                <TableCell className="text-slate-500">{formatDate(job.createdAt)}</TableCell>
                <TableCell>
                  <span className="font-mono text-xs text-slate-900">{job.eventType}</span>
                  <span className="block text-xs text-slate-500">
                    {job.aggregateType} · {job.aggregateId.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[job.status] ?? 'neutral'}>
                    {job.status.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {job.attempts}/{job.maxAttempts}
                </TableCell>
                <TableCell className="text-slate-500">{formatDate(job.publishedAt)}</TableCell>
                <TableCell className="max-w-xs truncate text-slate-500" title={job.lastError ?? ''}>
                  {job.lastError ?? '—'}
                </TableCell>
              </TableRow>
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
