'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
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
import { ApiError, createSchemesApi } from '@medichain/api-client';
import { Capability } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { SchemeForm } from './scheme-form';

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
};

/** Status colour — derived from the status, so every list agrees on it. */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
};

/** Selects have no shared primitive, so they borrow the Input ring and focus treatment. */
const SELECT_CLASS =
  'h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

function formatWindow(from: string, to: string): string {
  const start = new Date(from).toLocaleDateString();
  const end = new Date(to).toLocaleDateString();
  return `${start} – ${end}`;
}

/**
 * Scheme administration.
 *
 * Reads the persisted schemes the pricing engine actually resolves, so what an
 * admin sees here is what will be applied at checkout — not a copy in a CMS.
 * Writes are gated on `SCHEME_WRITE` in the UI as a courtesy; the API enforces it.
 */
export function SchemesScreen() {
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [kind, setKind] = useState('ALL');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { can } = usePermission();
  const canWrite = can(Capability.SCHEME_WRITE);
  const queryClient = useQueryClient();

  const schemes = useQuery({
    queryKey: ['schemes', 'list', status, kind, page],
    queryFn: () =>
      callAuthed((client) =>
        createSchemesApi(client).list({
          status: status === 'ALL' ? undefined : status,
          kind: kind === 'ALL' ? undefined : (kind as 'PERCENTAGE' | 'FLAT' | 'FREE_GOODS' | 'COMBO'),
          page,
          pageSize: 25,
        }),
      ),
  });

  const archive = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createSchemesApi(client).archive(id)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['schemes'] }),
    onError: (err) =>
      setActionError(err instanceof Error ? err.message : 'Could not archive the scheme.'),
  });

  if (schemes.isPending) {
    return <SchemesSkeleton />;
  }

  if (schemes.isError || schemes.data === undefined) {
    const forbidden = schemes.error instanceof ApiError && schemes.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Schemes"
          description="The offers the pricing engine applies to orders."
        />
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load schemes</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the scheme:write capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = schemes.data;
  const rows = pageData.data;
  const editing = rows.find((row) => row.id === editingId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schemes"
        description={`${pageData.meta.total} scheme${pageData.meta.total === 1 ? '' : 's'} configured. These are the offers the pricing engine applies to orders.`}
        actions={
          canWrite && !showCreate && editing === undefined ? (
            <Button size="sm" leadingIcon={<PlusIcon />} onClick={() => setShowCreate(true)}>
              New scheme
            </Button>
          ) : undefined
        }
      />

      {actionError !== null && (
        <Alert variant="danger">
          <AlertTitle>That scheme change did not go through</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {canWrite && showCreate && (
        <SchemeForm
          onDone={() => {
            setShowCreate(false);
            setPage(1);
          }}
        />
      )}

      {canWrite && editing !== undefined && (
        <SchemeForm
          scheme={editing}
          onDone={() => {
            setEditingId(null);
            setPage(1);
          }}
        />
      )}

      <Card variant="outlined" size="sm">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="scheme-status-filter">Status</Label>
            <select
              id="scheme-status-filter"
              className={SELECT_CLASS}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="scheme-kind-filter">Kind</Label>
            <select
              id="scheme-kind-filter"
              className={SELECT_CLASS}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              <option value="PERCENTAGE">Percentage</option>
              <option value="FLAT">Flat</option>
              <option value="FREE_GOODS">Free goods</option>
              <option value="COMBO">Combo</option>
            </select>
          </div>
        </div>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={<TicketIcon />}
          title="No schemes match"
          description="Try another status or kind, or create one."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Configured schemes</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Kind</TableHeadCell>
                <TableHeadCell>Value</TableHeadCell>
                <TableHeadCell>Window</TableHeadCell>
                <TableHeadCell className="text-right">Priority</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                {canWrite && <TableHeadCell>Actions</TableHeadCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((scheme) => (
                <TableRow key={scheme.id}>
                  <TableCell className="font-medium text-slate-900">{scheme.name}</TableCell>
                  <TableCell className="text-slate-500">{scheme.kind.replace('_', ' ')}</TableCell>
                  <TableCell className="text-slate-500">
                    {scheme.kind === 'PERCENTAGE' && scheme.percentOff !== null
                      ? `${scheme.percentOff}%`
                      : scheme.kind === 'FLAT' && scheme.flatOff !== null
                        ? `₹${scheme.flatOff}`
                        : scheme.kind === 'FREE_GOODS'
                          ? `${scheme.buyQty ?? '–'} + ${scheme.freeQty ?? '–'}`
                          : scheme.comboProductIds.length > 0
                            ? `${scheme.comboProductIds.length} products`
                            : '–'}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {formatWindow(scheme.validFrom, scheme.validTo)}
                  </TableCell>
                  <TableCell className="text-right text-slate-500">{scheme.priority}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[scheme.status] ?? 'neutral'}>
                      {STATUS_LABELS[scheme.status] ?? scheme.status}
                    </Badge>
                  </TableCell>
                  {canWrite && (
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingId(scheme.id);
                            setShowCreate(false);
                          }}
                        >
                          Edit
                        </Button>
                        {scheme.status === 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={archive.isPending}
                            onClick={() => {
                              if (window.confirm(`Archive “${scheme.name}”?`)) {
                                archive.mutate(scheme.id);
                              }
                            }}
                          >
                            Archive
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, filters and table rows —
 * so the page does not jump when the schemes arrive.
 */
function SchemesSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading schemes…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-slate-200">
          <Skeleton className="h-10 w-full rounded-none" />
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-none" />
          ))}
        </div>
      </div>
    </div>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z"
      />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
      />
    </svg>
  );
}
