'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, createSupportApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_TONE: Record<string, string> = {
  OPEN: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  WAITING: 'bg-slate-100 text-slate-600 ring-slate-400/20',
  RESOLVED: 'bg-green-50 text-green-700 ring-green-600/20',
  CLOSED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
};

const PRIORITY_TONE: Record<string, string> = {
  LOW: 'bg-slate-100 text-slate-600 ring-slate-400/20',
  NORMAL: 'bg-slate-100 text-slate-700 ring-slate-400/20',
  HIGH: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  URGENT: 'bg-red-50 text-red-700 ring-red-600/20',
};

const STATUSES: readonly SupportTicketStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'WAITING',
  'RESOLVED',
  'CLOSED',
];

const PRIORITIES: readonly SupportTicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

const CATEGORIES: readonly SupportTicketCategory[] = [
  'ORDER',
  'PAYMENT',
  'DELIVERY',
  'ACCOUNT',
  'PRODUCT',
  'OTHER',
];

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

/**
 * Read-only support-ticket viewer (B2).
 *
 * Raising, assigning, replying and resolving notify a counterparty and are
 * audited writes, so they are not offered here. The API is the authority on
 * `support:manage`; this screen only avoids a call that would 403.
 */
export function SupportScreen() {
  const [status, setStatus] = useState<'ALL' | SupportTicketStatus>('ALL');
  const [priority, setPriority] = useState<'ALL' | SupportTicketPriority>('ALL');
  const [category, setCategory] = useState<'ALL' | SupportTicketCategory>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [subject, setSubject] = useState('');
  const [page, setPage] = useState(1);

  const tickets = useQuery({
    queryKey: ['support', 'tickets', status, priority, category, organisationId, subject, page],
    queryFn: () =>
      callAuthed((client) =>
        createSupportApi(client).list({
          status: status === 'ALL' ? undefined : status,
          priority: priority === 'ALL' ? undefined : priority,
          category: category === 'ALL' ? undefined : category,
          organisationId: organisationId.trim() === '' ? undefined : organisationId.trim(),
          subject: subject.trim() === '' ? undefined : subject.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  if (tickets.isPending) {
    return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (tickets.isError || tickets.data === undefined) {
    const forbidden = tickets.error instanceof ApiError && tickets.error.isForbidden;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load support tickets</CardTitle>
          <CardDescription>
            {forbidden
              ? 'Your role needs the support:manage capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pageData = tickets.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Support</h1>
        <p className="mt-1 text-sm text-slate-500">
          {pageData.meta.total} ticket{pageData.meta.total === 1 ? '' : 's'} in this tenant.
          Read-only: raising, assigning and resolving are not available here.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setOrganisationId(String(form.get('organisationId') ?? '').trim());
          setSubject(String(form.get('subject') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="support-status">
            Status
          </label>
          <select
            id="support-status"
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
          <label className="block text-sm font-medium text-slate-700" htmlFor="support-priority">
            Priority
          </label>
          <select
            id="support-priority"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value as typeof priority);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="support-category">
            Category
          </label>
          <select
            id="support-category"
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as typeof category);
              setPage(1);
            }}
          >
            <option value="ALL">All</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="support-org">
            Organisation id
          </label>
          <input
            id="support-org"
            name="organisationId"
            maxLength={36}
            defaultValue={organisationId}
            placeholder="UUID"
            className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="support-subject">
            Subject
          </label>
          <input
            id="support-subject"
            name="subject"
            maxLength={200}
            defaultValue={subject}
            placeholder="e.g. short delivery"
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
            <CardTitle>No tickets match</CardTitle>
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
                  <th className="p-3">Status</th>
                  <th className="p-3">Ticket</th>
                  <th className="p-3">Category / priority</th>
                  <th className="p-3">Organisation / order</th>
                  <th className="p-3">Assignee</th>
                </tr>
              </thead>
              <tbody>
                {pageData.data.map((item) => (
                  <tr key={item.id} className="border-t border-slate-200">
                    <td className="p-3 text-slate-500">{formatDate(item.createdAt)}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ring-1 ${
                          STATUS_TONE[item.status] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.status.toLowerCase()}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="block font-mono text-xs text-slate-500">{item.ticketNo}</span>
                      <span className="block text-slate-900">{item.subject}</span>
                    </td>
                    <td className="p-3 text-slate-500">
                      {item.category.toLowerCase()}
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-xs ring-1 ${
                          PRIORITY_TONE[item.priority] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.priority.toLowerCase()}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {item.organisationId.slice(0, 8)}
                      {item.orderId !== null ? (
                        <span className="block">ord {item.orderId.slice(0, 8)}</span>
                      ) : null}
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {item.assigneeId === null ? '—' : item.assigneeId.slice(0, 8)}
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
