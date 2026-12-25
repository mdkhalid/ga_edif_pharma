'use client';

import { useQuery } from '@tanstack/react-query';
import { createAuthApi } from '@medichain/api-client';
import { Badge, Card, CardDescription, CardHeader, CardTitle, StatTile } from '@medichain/ui';
import Link from 'next/link';

import { callAuthed } from '@/features/auth/api';

/**
 * The buyer's landing screen.
 *
 * The profile is fetched through `callAuthed`, which refreshes and retries once on a
 * 401 — so a session that expired between page load and this request recovers
 * silently instead of showing an error the user can do nothing about.
 */

/**
 * Skeleton that mirrors the real layout (banner + two cards) rather than a single
 * grey bar, so the page never looks broken while the profile is loading.
 */
function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="skeleton h-32 rounded-[var(--radius-card)]" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="skeleton h-60 rounded-[var(--radius-card)]" />
        <div className="skeleton h-60 rounded-[var(--radius-card)]" />
      </div>
    </div>
  );
}

/** Two-letter monogram so the banner avatar is not an empty circle. */
function initialsOf(fullName: string): string {
  const parts = fullName.split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export default function DashboardPage() {
  const profile = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => callAuthed((client) => createAuthApi(client).me()),
  });

  if (profile.isPending) {
    return <DashboardSkeleton />;
  }

  if (profile.isError || profile.data === undefined) {
    return (
      <Card variant="elevated">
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
  const firstName = user.fullName.split(' ')[0] ?? user.fullName;

  return (
    <div className="space-y-6">
      {/* ---------- Welcome banner ---------- */}
      <section className="animate-fade-in-up overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 px-6 py-7 text-white shadow-md sm:px-8">
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg font-semibold tracking-wide ring-1 ring-white/30">
            {initialsOf(user.fullName)}
          </span>

          <div className="min-w-0">
            <p className="text-sm font-medium text-brand-100">Welcome back</p>
            <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">
              {firstName}
            </h1>
            <p className="truncate text-sm text-brand-100">{user.email ?? user.phone}</p>
          </div>

          <div className="ml-auto flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium ring-1 ring-white/20">
            <span className="inline-block h-2 w-2 rounded-full bg-success-500 ring-2 ring-white/20" />
            {user.status}
          </div>
        </div>
      </section>

      {/* ---------- Content cards ---------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card variant="hover-lift" className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 14a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z" />
                </svg>
              </span>
              <CardTitle>Your account</CardTitle>
            </div>
            <CardDescription>The roles and permissions this organisation grants you.</CardDescription>
          </CardHeader>

          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Roles" value={user.roles.length} />
            <StatTile label="Capabilities" value={user.capabilities.length} />
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Granted as</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {user.roles.length === 0 ? (
                <span className="text-sm text-slate-400">No roles assigned yet</span>
              ) : (
                user.roles.map((role) => (
                  <Badge key={role} variant="brand">
                    {role}
                  </Badge>
                ))
              )}
            </div>
          </div>

          <p className="mt-auto pt-4 text-xs text-slate-500">
            Need more access? Ask your organisation administrator.
          </p>
        </Card>

        <Card variant="elevated" className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h15l-1.5 9h-12L6 6Zm0 0-.7-3H3m6 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
                </svg>
              </span>
              <CardTitle>Start ordering</CardTitle>
            </div>
            <CardDescription>
              Browse the catalogue for a brand, or search by salt composition when you know what
              the product contains but not what it is called.
            </CardDescription>
          </CardHeader>

          <div className="space-y-2.5">
            <Link
              href="/products"
              className="group flex items-center gap-3 rounded-[var(--radius-control)] bg-white p-3.5 ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:bg-brand-50/40 hover:ring-brand-300 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 transition-colors group-hover:bg-brand-200">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h10" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900 transition-colors group-hover:text-brand-800">
                  Browse the catalogue
                </span>
                <span className="block text-xs text-slate-500">Find products by brand name</span>
              </span>
              <svg
                viewBox="0 0 24 24"
                className="ml-auto h-4 w-4 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-600"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
              </svg>
            </Link>

            <Link
              href="/salt-search"
              className="group flex items-center gap-3 rounded-[var(--radius-control)] bg-white p-3.5 ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:bg-brand-50/40 hover:ring-brand-300 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 transition-colors group-hover:bg-brand-200">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900 transition-colors group-hover:text-brand-800">
                  Search by salt
                </span>
                <span className="block text-xs text-slate-500">
                  Match on composition when the brand is unknown
                </span>
              </span>
              <svg
                viewBox="0 0 24 24"
                className="ml-auto h-4 w-4 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-600"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
              </svg>
            </Link>
          </div>

          <p className="mt-auto pt-4 text-xs text-slate-500">
            Questions about a product?{' '}
            <Link href="/support" className="font-medium text-brand-700 hover:underline">
              Ask our support team
            </Link>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}
