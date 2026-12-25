import type { OffsetPageMeta } from '@medichain/shared-types';
import { Button } from '@medichain/ui';

import { cn } from '@medichain/ui';

/**
 * Offset pagination controls.
 *
 * Renders nothing for an empty result set: "Page 1 of 1" above an empty state is
 * noise that reads like a control the user should be using.
 *
 * The page numbers are a window around the current page rather than every page —
 * a catalogue with 40 pages would otherwise render a control bar wider than the
 * screen.
 */
export function Pagination({
  meta,
  onPage,
}: {
  meta: OffsetPageMeta;
  onPage: (page: number) => void;
}) {
  if (meta.total === 0) return null;

  const window = pageWindow(meta.page, meta.totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200"
    >
      <span className="text-sm text-slate-500">
        Page {meta.page} of {meta.totalPages} · {meta.total}{' '}
        {meta.total === 1 ? 'product' : 'products'}
      </span>

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={!meta.hasPrev}
          onClick={() => {
            onPage(meta.page - 1);
          }}
        >
          Previous
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {window.map((page) => (
            <button
              key={page}
              type="button"
              aria-current={page === meta.page ? 'page' : undefined}
              onClick={() => {
                onPage(page);
              }}
              className={cn(
                'h-8 min-w-8 rounded-[var(--radius-control)] px-2 text-sm font-medium transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700',
                page === meta.page
                  ? 'bg-brand-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              {page}
            </button>
          ))}
        </div>

        <Button
          size="sm"
          variant="secondary"
          disabled={!meta.hasNext}
          onClick={() => {
            onPage(meta.page + 1);
          }}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}

/**
 * The page numbers to show: the current page, its neighbours, and the first and
 * last page, so the ends of the range are always one click away.
 */
function pageWindow(current: number, total: number): number[] {
  const pages = new Set<number>([1, total]);
  for (let offset = -1; offset <= 1; offset += 1) {
    const page = current + offset;
    if (page >= 1 && page <= total) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}
