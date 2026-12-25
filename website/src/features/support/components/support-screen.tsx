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
import type {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@medichain/shared-types';

import { LinkButton } from '@/components/link-button';
import { callAuthed } from '@/features/auth/api';

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  WAITING: 'Waiting on you',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

/**
 * Ticket status colour.
 *
 * `WAITING` is the ball being with the buyer, so it reads as the one state that
 * still needs something from this screen — the same warning as a ticket the
 * distributor is actively working on.
 */
const STATUS_BADGE: Record<SupportTicketStatus, BadgeVariant> = {
  OPEN: 'brand',
  IN_PROGRESS: 'warning',
  WAITING: 'warning',
  RESOLVED: 'success',
  CLOSED: 'success',
};

const PRIORITY_BADGE: Record<SupportTicketPriority, BadgeVariant> = {
  LOW: 'neutral',
  NORMAL: 'neutral',
  HIGH: 'warning',
  URGENT: 'danger',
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

function TicketIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 10.5h8M8 14h5M21 12a8 8 0 0 1-8 8H7l-4 3v-4.6A8 8 0 0 1 13 4a8 8 0 0 1 8 8Z"
      />
    </svg>
  );
}

function WarningIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v4m0 4h.01M10.3 4.3 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"
      />
    </svg>
  );
}

function LockIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 10.5V7a4.5 4.5 0 0 0-9 0v3.5M6 10.5h12a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 18 20.5H6A1.5 1.5 0 0 1 4.5 19v-7A1.5 1.5 0 0 1 6 10.5Z"
      />
    </svg>
  );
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
      <PageHeader
        title="Support"
        description="Raise a ticket about an order, a payment or your account. Replies from our team appear in the thread below."
      />

      {error !== null ? (
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>That did not go through</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card variant="elevated" id="raise-ticket">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <TicketIcon className="h-4 w-4" />
            </span>
            <CardTitle>Raise a ticket</CardTitle>
          </div>
          <CardDescription>We reply to the thread; you will see it here.</CardDescription>
        </CardHeader>
        <form
          className="space-y-4"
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
            <Label htmlFor="support-subject">Subject</Label>
            <Input
              id="support-subject"
              name="subject"
              required
              maxLength={200}
              placeholder="e.g. Invoice 2026-27/0004 is missing a line"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="support-category">Category</Label>
              <select
                id="support-category"
                name="category"
                defaultValue="OTHER"
                className="h-10 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
              >
                {CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {value.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-priority">Priority</Label>
              <select
                id="support-priority"
                name="priority"
                defaultValue="NORMAL"
                className="h-10 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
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
            <Label htmlFor="support-description">Details</Label>
            <textarea
              id="support-description"
              name="description"
              rows={3}
              maxLength={5000}
              placeholder="Tell us what happened, and include any order or invoice number."
              className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
            />
          </div>
          <Button type="submit" disabled={raise.isPending}>
            {raise.isPending ? 'Sending…' : 'Raise ticket'}
          </Button>
        </form>
      </Card>

      {tickets.isPending ? (
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-11 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-11 w-full rounded-[var(--radius-card)]" />
          <Skeleton className="h-11 w-3/4 rounded-[var(--radius-card)]" />
        </div>
      ) : tickets.isError || tickets.data === undefined ? (
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load your tickets</AlertTitle>
          <AlertDescription>Signing in again should fix it.</AlertDescription>
        </Alert>
      ) : tickets.data.data.length === 0 ? (
        <EmptyState
          title="You have not raised any tickets yet"
          description="Raise a ticket about an order, a payment or your account and the replies appear here."
          icon={<TicketIcon />}
          action={
            <LinkButton href="#raise-ticket" variant="secondary">
              Raise a ticket
            </LinkButton>
          }
        />
      ) : (
        <Card variant="outlined">
          <CardHeader>
            <CardTitle>Your tickets</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Subject</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Priority</TableHeadCell>
                <TableHeadCell>Created</TableHeadCell>
                <TableHeadCell>
                  <span className="sr-only">Thread</span>
                </TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tickets.data.data.map((ticket) => (
                <TableRow key={ticket.id}>
                  <TableCell className="font-medium text-slate-900">{ticket.subject}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE[ticket.status] ?? 'neutral'}>
                      {STATUS_LABEL[ticket.status] ?? ticket.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={PRIORITY_BADGE[ticket.priority] ?? 'neutral'}>
                      {ticket.priority.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(ticket.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => setSelected(ticket.id)}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {selected !== null ? (
        <Card variant="elevated">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <TicketIcon className="h-4 w-4" />
              </span>
              <CardTitle>{thread.data?.ticket.subject ?? 'Thread'}</CardTitle>
              {thread.data !== undefined ? (
                <Badge variant={STATUS_BADGE[thread.data.ticket.status] ?? 'neutral'}>
                  {STATUS_LABEL[thread.data.ticket.status] ?? thread.data.ticket.status}
                </Badge>
              ) : null}
            </div>
            <CardDescription>Conversation with the distributor.</CardDescription>
          </CardHeader>
          <div className="space-y-3">
            {thread.isPending ? (
              <div className="space-y-2" aria-hidden="true">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-2/3" />
              </div>
            ) : thread.isError || thread.data === undefined ? (
              <Alert variant="danger" icon={<WarningIcon />}>
                <AlertTitle>Could not load this thread</AlertTitle>
                <AlertDescription>Try again in a moment.</AlertDescription>
              </Alert>
            ) : (
              <ul className="space-y-2">
                {thread.data.messages.map((message) => (
                  <li
                    key={message.id}
                    className={`rounded-[var(--radius-control)] border border-slate-200 p-3 text-sm ${
                      message.authorType === 'STAFF' ? 'bg-slate-50' : 'bg-white'
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <Badge variant={message.authorType === 'STAFF' ? 'brand' : 'neutral'}>
                        {message.authorType === 'STAFF' ? 'Distributor' : 'You'}
                      </Badge>
                      <span>{new Date(message.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-800">{message.body}</p>
                  </li>
                ))}
              </ul>
            )}

            {thread.data?.ticket.status === 'CLOSED' ? (
              <Alert variant="info" icon={<LockIcon />}>
                <AlertTitle>This ticket is closed.</AlertTitle>
                <AlertDescription>Raise a new ticket if you need more help.</AlertDescription>
              </Alert>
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
                <Label htmlFor="support-reply">Reply</Label>
                <textarea
                  id="support-reply"
                  aria-label="Reply"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={3}
                  maxLength={5000}
                  placeholder="Write a reply…"
                  className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={reply.isPending || body.trim() === ''}>
                    {reply.isPending ? 'Sending…' : 'Reply'}
                  </Button>
                  <Button variant="secondary" type="button" onClick={() => setSelected(null)}>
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
