'use client';

import { useQuery } from '@tanstack/react-query';

import { createAuthApi } from '@medichain/api-client';
import { Badge, Card, StatTile } from '@medichain/ui';
import Link from 'next/link';

import { callAuthed } from '@/features/auth/api';

/**
 * Staff landing screen.
 *
 * Fetches the profile through `callAuthed`, so an access token that expired between
 * page load and this request is refreshed silently rather than surfacing as an error.
 * The capability list is the useful part for now: it is what the navigation filters on.
 */
export default function AdminDashboardPage() {
  const profile = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => callAuthed((client) => createAuthApi(client).me()),
  });

  if (profile.isPending) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      </div>
    );
  }

  if (profile.isError || profile.data === undefined) {
    return (
      <Card variant="elevated">
        <h2 className="text-xl font-semibold text-slate-900">Could not load your profile</h2>
        <p className="mt-2 text-sm text-slate-500">
          This usually means the session has ended. Signing in again should fix it.
        </p>
      </Card>
    );
  }

  const user = profile.data;

  /**
   * Only real numbers.
   *
   * This screen used to render placeholder counts (orders, revenue, active users)
   * that no API backed — a back office that shows invented figures is worse than
   * one that shows none, because staff act on what they see. Everything below is
   * derived from the signed-in user's own profile.
   */
  const stats = [
    {
      label: 'Roles held',
      value: user.roles.length,
      hint: user.roles.join(', ') || 'No role assigned',
    },
    {
      label: 'Capabilities granted',
      value: user.capabilities.length,
      hint: 'Decides which modules open',
    },
    {
      label: 'Account status',
      value: user.status,
      hint: 'Re-checked on the server per request',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="mb-1 text-sm font-medium text-brand-400">Welcome back</p>
            <h1 className="truncate text-3xl font-bold text-white">{user.fullName}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-slate-400">
              <span className="truncate">Signed in as {user.email ?? user.phone}</span>
              <Badge variant="success" className="bg-emerald-500/20 text-emerald-300 ring-emerald-400/30">
                {user.status}
              </Badge>
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-3 text-sm text-slate-400 sm:flex">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <StatTile key={stat.label} label={stat.label} value={stat.value} hint={stat.hint} />
        ))}
      </div>

      {/* Main content grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Capabilities card */}
        <Card variant="hover-lift" className="lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Your capabilities</h2>
              <p className="mt-1 text-sm text-slate-500">
                The navigation shows only the modules these grant. Everything is re-checked on
                the server for every request.
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </span>
          </div>

          {user.capabilities.length === 0 ? (
            <p className="mt-6 rounded-[var(--radius-control)] border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              No capabilities granted. Ask an administrator to assign one.
            </p>
          ) : (
            <div className="mt-6 flex flex-wrap gap-2">
              {user.capabilities.map((capability) => (
                <Badge key={capability} variant="neutral" className="font-mono">
                  {capability}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        {/* Quick actions */}
        <Card variant="elevated">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Quick actions</h2>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
            </span>
          </div>

          <div className="mt-4 space-y-2">
            {[
              {
                href: '/onboarding',
                title: 'Review onboarding',
                hint: 'Approve or reject new organisations',
              },
              {
                href: '/orders',
                title: 'Process orders',
                hint: 'Move orders through fulfilment',
              },
              {
                href: '/reports',
                title: 'View reports',
                hint: 'Sales, stock and revenue summaries',
              },
            ].map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="group flex items-center gap-3 rounded-[var(--radius-control)] p-3 transition-colors hover:bg-slate-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="m9 5 7 7-7 7"
                    />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{action.title}</span>
                  <span className="block text-xs text-slate-500">{action.hint}</span>
                </span>
                <svg
                  className="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-brand-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m9 5 7 7-7 7" />
                </svg>
              </Link>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              What comes next
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Onboarding review, catalogue management, order operations, inventory, credit,
              invoicing and reporting all re-check your permissions on every request.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
