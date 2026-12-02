'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createSupportApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';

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
    return <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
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

      <div className="space-y-3 px-6 pb-6">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500">No messages yet.</p>
        ) : (
          <ul className="space-y-2">
            {messages.map((message) => (
              <li
                key={message.id}
                className={`rounded-[var(--radius-control)] border p-3 text-sm ${
                  message.isInternal
                    ? 'border-amber-200 bg-amber-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">
                    {AUTHOR_LABEL[message.authorType] ?? message.authorType}
                  </span>
                  <span>{new Date(message.createdAt).toLocaleString()}</span>
                  {message.isInternal ? (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">
                      internal
                    </span>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap text-slate-800">{message.body}</p>
              </li>
            ))}
          </ul>
        )}

        {error !== null ? <p className="text-sm text-red-600">{error}</p> : null}

        {closed ? (
          <p className="text-sm text-slate-500">A closed ticket cannot receive a reply.</p>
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
              className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white p-3 text-sm"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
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
