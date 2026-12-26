'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
  StatTile,
} from '@medichain/ui';
import { ApiError, createOnboardingApi } from '@medichain/api-client';
import type { OnboardingApplicationSummary } from '@medichain/shared-types';
import { Capability, OrgType } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const ORG_TYPE_LABELS: Record<string, string> = {
  [OrgType.DISTRIBUTOR]: 'Distributor',
  [OrgType.WHOLESALER]: 'Wholesaler',
  [OrgType.PHARMACY]: 'Pharmacy',
  [OrgType.HOSPITAL]: 'Hospital',
};

const DESCRIPTION = 'Distributor and pharmacy applications awaiting a decision.';

/** Placeholder cards, so the loading state is the same shape as the loaded one. */
const SKELETON_CARDS = ['a', 'b', 'c'] as const;

/** The oldest application in the queue, by submission time. */
function oldestApplication(rows: readonly OnboardingApplicationSummary[]): string | null {
  let oldest: string | null = null;
  for (const application of rows) {
    if (oldest === null) {
      oldest = application.createdAt;
      continue;
    }
    if (new Date(application.createdAt).getTime() < new Date(oldest).getTime()) {
      oldest = application.createdAt;
    }
  }
  return oldest;
}

/**
 * The buyer application review queue.
 *
 * Lists every organisation awaiting a decision (`listPending`, oldest first) and
 * lets a reviewer approve or reject each. Approve provisions the organisation's
 * first administrator in one transaction on the backend; the UI only triggers it.
 *
 * The actions are gated on the review/approve capabilities — the API enforces the
 * same, so this is courtesy, not control. A reviewer without `onboarding:approve`
 * simply never sees the button.
 */
export function OnboardingQueueScreen() {
  const queryClient = useQueryClient();
  const { can } = usePermission();
  const canReview = can(Capability.ONBOARDING_REVIEW);
  const canApprove = can(Capability.ONBOARDING_APPROVE);

  const applications = useQuery({
    queryKey: ['onboarding', 'pending'],
    queryFn: () => callAuthed((client) => createOnboardingApi(client).listPending()),
  });

  const onSettled = () => {
    void queryClient.invalidateQueries({ queryKey: ['onboarding', 'pending'] });
  };

  const approve = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createOnboardingApi(client).approve(id)),
    onSettled,
  });

  const reject = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createOnboardingApi(client).reject(id)),
    onSettled,
  });

  if (applications.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Onboarding" description={DESCRIPTION} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-4">
          {SKELETON_CARDS.map((card) => (
            <Card key={card}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-56" />
                  <Skeleton className="h-4 w-72" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-8 w-20" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (applications.isError || applications.data === undefined) {
    const forbidden =
      applications.error instanceof ApiError && applications.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader title="Onboarding" description={DESCRIPTION} />
        <Alert variant="danger">
          <AlertTitle>Could not load the application queue</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the onboarding:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const rows: readonly OnboardingApplicationSummary[] = applications.data;
  const oldest = oldestApplication(rows);

  return (
    <div className="space-y-6">
      <PageHeader title="Onboarding" description={DESCRIPTION} />

      {!canReview && (
        <Alert variant="info">
          <AlertTitle>Read-only</AlertTitle>
          <AlertDescription>Your role can view applications but not decide them.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Applications"
          value={rows.length}
          hint="awaiting a decision"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M2.25 13.5h3.86a2.25 2.25 0 0 1 2.012 1.244l.256.512a2.25 2.25 0 0 0 2.013 1.244h3.218a2.25 2.25 0 0 0 2.013-1.244l.256-.512a2.25 2.25 0 0 1 2.013-1.244h3.859m-19.5.338V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 0 0-2.15-1.588H6.911a2.25 2.25 0 0 0-2.15 1.588L2.35 13.177a2.25 2.25 0 0 0-.1.661Z"
              />
            </svg>
          }
        />
        <StatTile
          label="Oldest application"
          value={oldest === null ? '—' : new Date(oldest).toLocaleDateString()}
          hint="submitted"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
              />
            </svg>
          }
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nothing pending"
          description="Every application has been decided."
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
          }
        />
      ) : (
        <div className="space-y-4">
          {rows.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              canApprove={canApprove}
              onApprove={() => approve.mutate(application.id)}
              onReject={() => reject.mutate(application.id)}
              approving={approve.isPending}
              rejecting={reject.isPending}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ApplicationCard({
  application,
  canApprove,
  onApprove,
  onReject,
  approving,
  rejecting,
}: {
  application: OnboardingApplicationSummary;
  canApprove: boolean;
  onApprove: () => void;
  onReject: () => void;
  approving: boolean;
  rejecting: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{application.legalName}</CardTitle>
            <CardDescription>
              {ORG_TYPE_LABELS[application.type] ?? application.type} · applied{' '}
              {new Date(application.createdAt).toLocaleDateString()}
            </CardDescription>
          </div>
          {canApprove && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="danger"
                loading={rejecting}
                disabled={approving || rejecting}
                aria-label={`Reject ${application.legalName}`}
                onClick={onReject}
              >
                {rejecting ? 'Rejecting…' : 'Reject'}
              </Button>
              <Button
                size="sm"
                loading={approving}
                disabled={approving || rejecting}
                aria-label={`Approve ${application.legalName}`}
                onClick={onApprove}
              >
                {approving ? 'Approving…' : 'Approve'}
              </Button>
            </div>
          )}
        </div>
        <p className="mt-2 font-mono text-xs text-slate-500">#{application.id.slice(0, 8)}</p>
      </CardHeader>
    </Card>
  );
}
