'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createSupportApi, createUsersApi } from '@medichain/api-client';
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
import {
  Capability,
  SUPPORT_TICKET_TRANSITIONS,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
  type SupportTicketSummary,
  type UserSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { SupportThreadPanel } from './support-thread-panel';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  OPEN: 'warning',
  IN_PROGRESS: 'brand',
  WAITING: 'neutral',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};

const PRIORITY_VARIANT: Record<string, BadgeVariant> = {
  LOW: 'neutral',
  NORMAL: 'neutral',
  HIGH: 'warning',
  URGENT: 'danger',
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

const SELECT_CLASS =
  'h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm text-slate-900';

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

/**
 * Support queue with assignment and status writes (B2).
 *
 * The server enforces `support:manage` on every call and owns the transition
 * rules; this screen only offers the transitions the shared state machine
 * allows, so an invalid move is not a click away.
 */
export function SupportScreen() {
  const { can } = usePermission();
  const queryClient = useQueryClient();
  const canReadUsers = can(Capability.USER_READ);

  const [status, setStatus] = useState<'ALL' | SupportTicketStatus>('ALL');
  const [priority, setPriority] = useState<'ALL' | SupportTicketPriority>('ALL');
  const [category, setCategory] = useState<'ALL' | SupportTicketCategory>('ALL');
  const [organisationId, setOrganisationId] = useState('');
  const [subject, setSubject] = useState('');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [threadTicketId, setThreadTicketId] = useState<string | null>(null);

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

  // Fetched only when the caller can read users; otherwise assignment falls back
  // to entering the staff user's id.
  const assignees = useQuery({
    queryKey: ['users', 'assignees'],
    enabled: canReadUsers,
    queryFn: () =>
      callAuthed((client) =>
        createUsersApi(client).list({ status: 'ACTIVE', pageSize: 100 }),
      ),
  });

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['support'] });
  }

  const assign = useMutation({
    mutationFn: (input: { id: string; assigneeId: string }) =>
      callAuthed((client) => createSupportApi(client).assign(input.id, input.assigneeId)),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Ticket assigned.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const move = useMutation({
    mutationFn: (input: { id: string; status: SupportTicketStatus }) =>
      callAuthed((client) => createSupportApi(client).changeStatus(input.id, input.status)),
    onMutate: (input) => {
      setBusy(input.id);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Ticket status updated.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  if (tickets.isPending) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <Card>
          <div className="flex flex-wrap items-end gap-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-44" />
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

  if (tickets.isError || tickets.data === undefined) {
    const forbidden = tickets.error instanceof ApiError && tickets.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Support"
          description="Assign and status changes are audited. Raising a ticket from the buyer side is not part of this screen."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load support tickets</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the support:manage capability.'
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = tickets.data;
  const assigneeRows = assignees.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support"
        description={`${pageData.meta.total} ticket${
          pageData.meta.total === 1 ? '' : 's'
        } in this tenant. Assign and status changes are audited. Raising a ticket from the buyer side is not part of this screen.`}
      />

      {actionError !== null ? (
        <Alert variant="danger">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {notice !== null ? (
        <Alert variant="success">
          <AlertTitle>Done</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {threadTicketId !== null ? (
        <SupportThreadPanel ticketId={threadTicketId} onClose={() => setThreadTicketId(null)} />
      ) : null}

      <Card>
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
            <Label htmlFor="support-status">Status</Label>
            <select
              id="support-status"
              className={SELECT_CLASS}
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
            <Label htmlFor="support-priority">Priority</Label>
            <select
              id="support-priority"
              className={SELECT_CLASS}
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
            <Label htmlFor="support-category">Category</Label>
            <select
              id="support-category"
              className={SELECT_CLASS}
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
            <Label htmlFor="support-org">Organisation id</Label>
            <Input
              id="support-org"
              name="organisationId"
              maxLength={36}
              defaultValue={organisationId}
              placeholder="UUID"
              className="w-72"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="support-subject">Subject</Label>
            <Input
              id="support-subject"
              name="subject"
              maxLength={200}
              defaultValue={subject}
              placeholder="e.g. short delivery"
              className="w-56"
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
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
          }
          title="No tickets match"
          description="Try a broader filter or clear it."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Created</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell>Ticket</TableHeadCell>
              <TableHeadCell>Category / priority</TableHeadCell>
              <TableHeadCell>Organisation / order</TableHeadCell>
              <TableHeadCell>Workflow</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pageData.data.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="text-slate-500">{formatDate(item.createdAt)}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[item.status] ?? 'neutral'}>
                    {item.status.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell>
                  <span className="block font-mono text-xs text-slate-500">{item.ticketNo}</span>
                  <span className="block text-slate-900">{item.subject}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-1"
                    aria-label={`Open thread for ${item.ticketNo}`}
                    onClick={() => setThreadTicketId(item.id)}
                  >
                    Open thread
                  </Button>
                </TableCell>
                <TableCell className="text-slate-500">
                  {item.category.toLowerCase()}
                  <Badge
                    className="ml-2"
                    variant={PRIORITY_VARIANT[item.priority] ?? 'neutral'}
                  >
                    {item.priority.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell className="font-mono text-xs text-slate-500">
                  {item.organisationId.slice(0, 8)}
                  {item.orderId !== null ? (
                    <span className="block">ord {item.orderId.slice(0, 8)}</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <TicketWorkflow
                    key={`${item.id}:${item.status}:${item.assigneeId ?? ''}`}
                    ticket={item}
                    assigneeOptions={canReadUsers ? assigneeRows : undefined}
                    busy={busy === item.id}
                    onAssign={(assigneeId) => assign.mutate({ id: item.id, assigneeId })}
                    onMove={(nextStatus) => move.mutate({ id: item.id, status: nextStatus })}
                  />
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

function TicketWorkflow({
  ticket,
  assigneeOptions,
  busy,
  onAssign,
  onMove,
}: {
  ticket: SupportTicketSummary;
  assigneeOptions: readonly UserSummary[] | undefined;
  busy: boolean;
  onAssign: (assigneeId: string) => void;
  onMove: (status: SupportTicketStatus) => void;
}) {
  const [assignee, setAssignee] = useState(ticket.assigneeId ?? '');
  const next = SUPPORT_TICKET_TRANSITIONS[ticket.status];
  const [nextStatus, setNextStatus] = useState<SupportTicketStatus | ''>(next[0] ?? '');

  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {assigneeOptions !== undefined ? (
          <select
            aria-label={`Assignee for ${ticket.ticketNo}`}
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
            className="h-8 w-40 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-xs text-slate-900"
          >
            <option value="">Unassigned</option>
            {assigneeOptions.map((user) => (
              <option key={user.id} value={user.id}>
                {user.fullName}
              </option>
            ))}
          </select>
        ) : (
          <Input
            aria-label={`Assignee id for ${ticket.ticketNo}`}
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
            placeholder="assignee UUID"
            maxLength={36}
            className="h-8 w-40 px-2 font-mono text-xs"
          />
        )}
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy || assignee === '' || assignee === ticket.assigneeId}
          onClick={() => onAssign(assignee)}
        >
          Assign
        </Button>
      </div>

      {next.length > 0 ? (
        <div className="flex gap-1">
          <select
            aria-label={`Next status for ${ticket.ticketNo}`}
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value as SupportTicketStatus)}
            className="h-8 w-32 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-xs text-slate-900"
          >
            {next.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="secondary"
            type="button"
            disabled={busy || nextStatus === ''}
            onClick={() => {
              if (nextStatus !== '') onMove(nextStatus);
            }}
          >
            Move
          </Button>
        </div>
      ) : (
        <span className="block text-xs text-slate-400">No further status changes.</span>
      )}
    </div>
  );
}
