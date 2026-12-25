'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createPrescriptionsApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  type BadgeVariant,
} from '@medichain/ui';
import { Capability, type PrescriptionStatus } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const STATUS_VARIANT: Readonly<Record<PrescriptionStatus, BadgeVariant>> = {
  PENDING_VERIFICATION: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'neutral',
};

const DESCRIPTION =
  'Verifying one here is what allows the buyer to order Schedule H, H1, X and Narcotic products.';

/** Placeholder rows, so the loading state is the same shape as the loaded one. */
const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e'] as const;

function formatDate(iso: string | null): string {
  return iso === null ? 'No expiry' : new Date(iso).toLocaleDateString();
}

/**
 * Pharmacist verification queue (B2).
 *
 * This reads the same `/prescriptions` list the order gate uses, so approving a
 * document here is what actually unlocks Schedule H/H1/X orders — there is no
 * second "approved" flag in the portal. The `prescription:verify` check below
 * only hides buttons; the API re-checks the capability on every request.
 */
export function PrescriptionsScreen() {
  const [status, setStatus] = useState<'ALL' | PrescriptionStatus>('ALL');
  const [page, setPage] = useState(1);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const { can } = usePermission();
  const canVerify = can(Capability.PRESCRIPTION_VERIFY);
  const queryClient = useQueryClient();

  const prescriptions = useQuery({
    queryKey: ['prescriptions', 'list', status, page],
    queryFn: () =>
      callAuthed((client) =>
        createPrescriptionsApi(client).list({
          status: status === 'ALL' ? undefined : status,
          page,
          pageSize: 25,
        }),
      ),
  });

  const verify = useMutation({
    mutationFn: (input: { id: string; decision: 'APPROVE' | 'REJECT'; reason?: string }) =>
      callAuthed((client) =>
        createPrescriptionsApi(client).verify(input.id, {
          decision: input.decision,
          ...(input.reason === undefined ? {} : { reason: input.reason }),
        }),
      ),
    onSuccess: () => {
      setRejectingId(null);
      setReason('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
    },
    onError: (error: unknown) =>
      setActionError(
        error instanceof ApiError ? error.message : 'Could not update the prescription.',
      ),
  });

  if (prescriptions.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Prescriptions" description={DESCRIPTION} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-64" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          {SKELETON_ROWS.map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (prescriptions.isError || prescriptions.data === undefined) {
    const forbidden = prescriptions.error instanceof ApiError && prescriptions.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader title="Prescriptions" description={DESCRIPTION} />
        <Alert variant="danger">
          <AlertTitle>Could not load prescriptions</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the prescription:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = prescriptions.data;
  const rows = pageData.data;
  const pendingOnPage = rows.filter((row) => row.status === 'PENDING_VERIFICATION').length;

  return (
    <div className="space-y-6">
      <PageHeader title="Prescriptions" description={DESCRIPTION} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Documents"
          value={pageData.meta.total}
          hint={status === 'ALL' ? 'across every status' : 'matching this status'}
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
              />
            </svg>
          }
        />
        <StatTile
          label="Pending on this page"
          value={pendingOnPage}
          hint="awaiting verification"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
          }
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="prescription-status">Status</Label>
        <select
          id="prescription-status"
          className="h-10 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700 sm:w-64"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as typeof status);
            setPage(1);
          }}
        >
          <option value="ALL">All</option>
          <option value="PENDING_VERIFICATION">Pending verification</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      {actionError !== null && (
        <Alert variant="danger">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="Nothing to review"
          description="Try another status or come back later."
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
              />
            </svg>
          }
        />
      ) : (
        <Table aria-label="Prescriptions">
          <TableHead>
            <TableRow>
              <TableHeadCell>Patient / reference</TableHeadCell>
              <TableHeadCell>Doctor</TableHeadCell>
              <TableHeadCell>Validity</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell>Dispensed</TableHeadCell>
              {canVerify ? <TableHeadCell>Action</TableHeadCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  {row.patientRef ?? '—'}
                  <span className="block text-xs text-slate-500">
                    {row.referenceNumber ?? row.id.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell>{row.doctorName ?? '—'}</TableCell>
                <TableCell>
                  {formatDate(row.validFrom)} – {formatDate(row.validTo)}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[row.status] ?? 'neutral'}>
                    {row.status.replace(/_/g, ' ')}
                  </Badge>
                </TableCell>
                <TableCell>
                  {row.dispensingCount} / {row.maxDispensings}
                </TableCell>
                {canVerify ? (
                  <TableCell>
                    {row.status === 'PENDING_VERIFICATION' ? (
                      rejectingId === row.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            aria-label="Rejection reason"
                            className="h-8 w-56"
                            maxLength={500}
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            placeholder="Reason for rejection"
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={reason.trim() === '' || verify.isPending}
                            onClick={() =>
                              verify.mutate({
                                id: row.id,
                                decision: 'REJECT',
                                reason: reason.trim(),
                              })
                            }
                          >
                            Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRejectingId(null);
                              setReason('');
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            loading={verify.isPending}
                            aria-label={`Approve prescription ${row.referenceNumber ?? row.id.slice(0, 8)}`}
                            onClick={() => verify.mutate({ id: row.id, decision: 'APPROVE' })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={`Reject prescription ${row.referenceNumber ?? row.id.slice(0, 8)}`}
                            onClick={() => {
                              setRejectingId(row.id);
                              setReason('');
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      )
                    ) : (
                      <span className="text-xs text-slate-500">Already reviewed</span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="secondary"
          disabled={!pageData.meta.hasPrev}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm text-slate-500">
          Page {pageData.meta.page} of {pageData.meta.totalPages}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={!pageData.meta.hasNext}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
