import { EmptyState, PageHeader } from '@medichain/ui';

/**
 * Placeholder for a back-office module that a later phase fills in.
 *
 * Shows the capability the module is gated on, which is the useful thing to know
 * while the module is unbuilt: if a staff member cannot see the nav entry, the
 * answer is on this page.
 */
export function ModulePlaceholder({
  title,
  capability,
  description,
}: {
  title: string;
  capability: string;
  description: string;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} />

      <EmptyState
        icon={
          <svg
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
            />
          </svg>
        }
        title="Not built yet"
        description={description}
        action={
          <p className="text-sm text-slate-500">
            Gated on the <span className="font-mono text-slate-700">{capability}</span> capability.
          </p>
        }
      />
    </div>
  );
}
