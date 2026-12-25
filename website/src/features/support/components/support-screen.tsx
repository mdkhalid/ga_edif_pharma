'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createSupportApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type {
  SupportTicketCategory,
  SupportTicketPriority,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING: 'Waiting on you',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

const CATEGORIES: readonly SupportTicketCategory[] = [
  'ORDER',
  'PAYMENT',
  'DELIVERY',
  'ACCOUNT',
  'PRODUCT',
  'OTHER',
];

const PRIORITIES: readonly SupportTicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

/**
 * Buyer support: raise a ticket and talk to the distributor.
 *
 * Internal staff notes are never returned by the buyer routes, so a thread shown
 * here cannot carry one even if a cached response is reused by mistake.
 */
export function SupportScreen() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const tickets = useQuery({
    queryKey: ['support', 'mine'],
    queryFn: () => callAuthed((client) => createSupportApi(client).listMine({ pageSize: 100 })),
  });

  const thread = useQuery({
    queryKey: ['support', 'mine', selected],
    enabled: selected !== null,
    queryFn: () =>
      callAuthed((client) => createSupportApi(client).getMyThread(selected as string)),
  });

  const raise = useMutation({
    mutationFn: (input: {
      subject: string;
      category: SupportTicketCategory;
      priority: SupportTicketPriority;
      description?: string;
    }) => callAuthed((client) => createSupportApi(client).raise(input)),
    onMutate: () => setError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['support', 'mine'] });
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const reply = useMutation({
    mutationFn: (input: { id: string; body: string }) =>
      callAuthed((client) => createSupportApi(client).replyToMine(input.id, input.body)),
    onMutate: () => setError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['support', 'mine'] });
      setBody('');
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Support</h1>
        <p className="mt-1 text-sm text-slate-500">
          Raise a ticket about an order, a payment or your account. Replies from our team appear in
          the thread below.
        </p>
      </div>

      {error !== null ? <p className="text-sm text-red-600">{error}</p> : null}

      <Card variant="elevated">
        <CardHeader>
          <CardTitle>Raise a ticket</CardTitle>
          <CardDescription>We reply to the thread; you will see it here.</CardDescription>
        </CardHeader>
        <form
          className="space-y-3 px-6 pb-6"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const subject = String(form.get('subject') ?? '').trim();
            if (subject === '') return;
            const description = String(form.get('description') ?? '').trim();
            raise.mutate({
              subject,
              category: String(form.get('category') ?? 'OTHER') as SupportTicketCategory,
              priority: String(form.get('priority') ?? 'NORMAL') as SupportTicketPriority,
              ...(description === '' ? {} : { description }),
            });
            event.currentTarget.reset();
          }}
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700" htmlFor="support-subject">
              Subject
            </label>
            <input
              id="support-subject"
              name="subject"
              required
              maxLength={200}
              className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="support-category">
                Category
              </label>
              <select
                id="support-category"
                name="category"
                defaultValue="OTHER"
                className="rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {CATEGORIES.map((value) => (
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
                name="priority"
                defaultValue="NORMAL"
                className="rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {value.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700" htmlFor="support-description">
              Details
            </label>
            <textarea
              id="support-description"
              name="description"
              rows={3}
              maxLength={5000}
              className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <Button size="sm" type="submit" disabled={raise.isPending}>
            {raise.isPending ? 'Sending…' : 'Raise ticket'}
          </Button>
        </form>
      </Card>

      {tickets.isPending ? (
        <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />
      ) : tickets.isError || tickets.data === undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>Could not load your tickets</CardTitle>
            <CardDescription>Signing in again should fix it.</CardDescription>
          </CardHeader>
        </Card>
      ) : tickets.data.data.length === 0 ? (
        <p className="text-sm text-slate-500">You have not raised any tickets yet.</p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Your tickets</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full rounded border border-slate-200 text-sm">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="p-3">Subject</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {tickets.data.data.map((ticket) => (
                  <tr key={ticket.id} className="border-t border-slate-200">
                    <td className="p-3 text-slate-900">{ticket.subject}</td>
                    <td className="p-3 text-slate-600">
                      {STATUS_LABEL[ticket.status] ?? ticket.status}
                    </td>
                    <td className="p-3 text-slate-500">
                      {new Date(ticket.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      <Button size="sm" variant="secondary" onClick={() => setSelected(ticket.id)}>
                        Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {selected !== null ? (
        <Card>
          <CardHeader>
            <CardTitle>{thread.data?.ticket.subject ?? 'Thread'}</CardTitle>
            <CardDescription>Conversation with the distributor.</CardDescription>
          </CardHeader>
          <div className="space-y-3 px-6 pb-6">
            {thread.isPending ? (
              <div className="h-16 animate-pulse rounded bg-slate-200" />
            ) : thread.isError || thread.data === undefined ? (
              <p className="text-sm text-slate-500">Could not load this thread.</p>
            ) : (
              <ul className="space-y-2">
                {thread.data.messages.map((message) => (
                  <li
                    key={message.id}
                    className={`rounded-[var(--radius-control)] border p-3 text-sm ${
                      message.authorType === 'STAFF'
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="mb-1 flex gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {message.authorType === 'STAFF' ? 'Distributor' : 'You'}
                      </span>
                      <span>{new Date(message.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-800">{message.body}</p>
                  </li>
                ))}
              </ul>
            )}

            {thread.data?.ticket.status === 'CLOSED' ? (
              <p className="text-sm text-slate-500">This ticket is closed.</p>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const trimmed = body.trim();
                  if (trimmed === '' || selected === null) return;
                  reply.mutate({ id: selected, body: trimmed });
                }}
              >
                <textarea
                  aria-label="Reply"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={3}
                  maxLength={5000}
                  placeholder="Write a reply…"
                  className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <Button size="sm" type="submit" disabled={reply.isPending || body.trim() === ''}>
                    {reply.isPending ? 'Sending…' : 'Reply'}
                  </Button>
                  <Button size="sm" variant="secondary" type="button" onClick={() => setSelected(null)}>
                    Close thread
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
