'use client';

import { useQuery } from '@tanstack/react-query';
import { createAuthApi } from '@medichain/api-client';
import { Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import Link from 'next/link';

import { callAuthed } from '@/features/auth/api';

/**
 * The buyer's landing screen.
 *
 * The profile is fetched through `callAuthed`, which refreshes and retries once on a
 * 401 — so a session that expired between page load and this request recovers
 * silently instead of showing an error the user can do nothing about.
 */
export default function DashboardPage() {
  const profile = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => callAuthed((client) => createAuthApi(client).me()),
  });

  if (profile.isPending) {
    return <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />;
  }

  if (profile.isError || profile.data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>We could not load your profile</CardTitle>
          <CardDescription>
            This usually means the session has ended. Signing in again should fix it.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const user = profile.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 14a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z" />
          </svg>
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Welcome, {user.fullName}</h1>
          <p className="text-sm text-slate-500">Signed in as {user.email ?? user.phone}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card variant="hover-lift">
          <CardHeader>
            <CardTitle>Your account</CardTitle>
            <CardDescription>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-success-500" />
                {user.status}
              </span>
            </CardDescription>
          </CardHeader>
          <dl className="space-y-2 text-sm text-slate-600">
            <div className="flex items-center justify-between gap-4">
              <dt>Roles</dt>
              <dd className="inline-flex flex-wrap gap-1.5">
                {user.roles.map((role) => (
                  <span
                    key={role}
                    className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700"
                  >
                    {role}
                  </span>
                ))}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt>Capabilities</dt>
              <dd className="inline-flex items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {user.capabilities.length}
              </dd>
            </div>
          </dl>
        </Card>

        <Card variant="elevated">
          <CardHeader>
            <CardTitle>Start ordering</CardTitle>
            <CardDescription>
              Browse the catalogue for a brand, or search by salt composition when you know what
              the product contains but not what it is called.
            </CardDescription>
          </CardHeader>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/products"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-700 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              Browse the catalogue
            </Link>
            <Link
              href="/salt-search"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-medium text-brand-700 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              Search by salt
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
