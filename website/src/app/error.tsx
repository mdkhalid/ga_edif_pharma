'use client';

import { Alert, AlertDescription, AlertTitle, Button, Card, PageHeader } from '@medichain/ui';
import Link from 'next/link';

/**
 * Route-level error boundary.
 *
 * Next requires this to be a client component. The message intentionally does not
 * render `error.message`: it is a server internal (a stack frame, a database
 * detail) and showing it to a buyer leaks more than it helps. The digest is shown
 * instead, because it is the value that appears in the server log.
 */

/** A navigation link styled as the secondary action. */
const SECONDARY_LINK =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-medium text-slate-900 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-6 py-16">
      <Card variant="elevated" size="lg" className="w-full max-w-lg">
        <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-danger-500/10 text-danger-500">
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </span>

        <PageHeader
          title="Something went wrong"
          description="The page could not be loaded. Try again — if it keeps failing, quote the reference below to support."
          className="mb-5"
        />

        {error.digest !== undefined && (
          <Alert variant="info" className="mb-5">
            <AlertTitle>Reference</AlertTitle>
            <AlertDescription>
              <span className="font-mono text-xs">{error.digest}</span>
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button onClick={() => reset()}>Try again</Button>
          <Link href="/" className={SECONDARY_LINK}>
            Back to the home page
          </Link>
        </div>
      </Card>
    </main>
  );
}
