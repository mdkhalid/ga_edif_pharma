'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createSupportApi } from '@medichain/api-client';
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
  Skeleton,
} from '@medichain/ui';

import { callAuthed } from '@/features/auth/api';

const AUTHOR_LABEL: Record<string, string> = {
  CUSTOMER: 'Customer',
  STAFF: 'Staff',
  SYSTEM: 'System',
};

/**
 * Staff view of a ticket thread.
 *
 * Internal notes are visibly marked and are filtered out of every buyer
 * response server-side, so this screen can show them safely.
 */
export function SupportThreadPanel({
  ticketId,
  onClose,
}: {
  ticketId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thread = useQuery({
    queryKey: ['support', 'thread', ticketId],
    queryFn: () => callAuthed((client) => createSupportApi(client).getThread(ticketId)),
  });

  const reply = useMutation({
    mutationFn: (input: { body: string; internal: boolean }) =>
      callAuthed((client) =>
        createSupportApi(client).reply(ticketId, input.body, input.internal),
      ),
    onMutate: () => setError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['support', 'thread', ticketId] });
      void queryClient.invalidateQueries({ queryKey: ['support'] });
      setBody('');
      setInternal(false);
    },
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'The reply failed.'),
  });

  if (thread.isPending) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-4 w-40" />
        </CardHeader>
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
          <Skeleton className="h-24 w-full" />
        </div>
      </Card>
    );
  }

  if (thread.isError || thread.data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load the thread</CardTitle>
          <CardDescription>Close it and try again.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { ticket, messages } = thread.data;
  const closed = ticket.status === 'CLOSED';

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {ticket.ticketNo} · {ticket.subject}
        </CardTitle>
        <CardDescription>
          {ticket.status.toLowerCase().replaceAll('_', ' ')} · {messages.length} message
          {messages.length === 1 ? '' : 's'}
        </CardDescription>
      </CardHeader>

      <div className="space-y-3">
        {messages.length === 0 ? (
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
                  d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
            }
            title="No messages yet"
            description="Replies from staff and the buyer appear here."
          />
        ) : (
          <ul className="space-y-2">
            {messages.map((message) => (
              <li key={message.id}>
                <Alert variant={message.isInternal ? 'warning' : 'info'}>
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                    <AlertTitle className="text-xs">
                      {AUTHOR_LABEL[message.authorType] ?? message.authorType}
                    </AlertTitle>
                    <span>{new Date(message.createdAt).toLocaleString()}</span>
                    {message.isInternal ? <Badge variant="warning">internal</Badge> : null}
                  </div>
                  <AlertDescription className="whitespace-pre-wrap">
                    {message.body}
                  </AlertDescription>
                </Alert>
              </li>
            ))}
          </ul>
        )}

        {error !== null ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {closed ? (
          <Alert variant="info">
            <AlertDescription>A closed ticket cannot receive a reply.</AlertDescription>
          </Alert>
        ) : (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = body.trim();
              if (trimmed === '') return;
              reply.mutate({ body: trimmed, internal });
            }}
          >
            <textarea
              aria-label="Reply"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={3}
              maxLength={5000}
              placeholder="Write a reply…"
              className="block w-full rounded-[var(--radius-control)] border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-700"
                  checked={internal}
                  onChange={(event) => setInternal(event.target.checked)}
                />
                Internal note (not shown to the buyer)
              </label>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" type="button" onClick={onClose}>
                  Close
                </Button>
                <Button
                  size="sm"
                  type="submit"
                  disabled={reply.isPending || body.trim() === ''}
                >
                  {reply.isPending ? 'Sending…' : 'Reply'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Card>
  );
}
