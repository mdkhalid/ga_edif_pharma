import { Skeleton } from '@medichain/ui';

/**
 * Route-level loading UI.
 *
 * A skeleton rather than a spinner: it reserves roughly the final layout, so the
 * page does not jump when the content arrives. The blocks below mirror a typical
 * screen — a heading, a filter row and a grid of results.
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="sr-only" role="status">
        Loading…
      </p>

      <div aria-hidden="true" className="space-y-6">
        {/* Page heading */}
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>

        {/* Filter row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Skeleton className="h-10 w-full sm:max-w-xs" />
          <Skeleton className="h-10 w-28" />
        </div>

        {/* Results */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
        </div>
      </div>
    </div>
  );
}
