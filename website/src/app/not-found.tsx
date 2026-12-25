import { EmptyState, PageHeader } from '@medichain/ui';
import Link from 'next/link';

/**
 * The 404 page.
 *
 * Kept a server component: it is shipped with every route of the app, so the less
 * JavaScript it costs the better.
 */

/** Navigation links styled as the actions of the empty state. */
const PRIMARY_LINK =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-700 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';

const SECONDARY_LINK =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-medium text-slate-900 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-6 py-16">
      <div className="w-full max-w-xl">
        <PageHeader
          title="Page not found"
          description="We could not find the page you asked for."
          className="mb-6"
        />

        <EmptyState
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          }
          title="Try one of these instead"
          description="That page does not exist, or it belongs to an account you are not signed in to."
          action={
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link href="/" className={PRIMARY_LINK}>
                Back to the home page
              </Link>
              <Link href="/products" className={SECONDARY_LINK}>
                Browse the catalogue
              </Link>
            </div>
          }
        />
      </div>
    </main>
  );
}
