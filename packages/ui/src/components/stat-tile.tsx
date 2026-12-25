import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * A single number with its label.
 *
 * Used for the few places a screen leads with a count (roles held, order total,
 * tickets open). The value is tabular so a column of tiles lines up.
 */
export interface StatTileProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: ReactNode;
  /** Secondary line under the value, e.g. "across 3 organisations". */
  hint?: ReactNode;
  /** Decorative glyph in the top-right corner. */
  icon?: ReactNode;
}

export function StatTile({ className, label, value, hint, icon, ...props }: StatTileProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-control)] bg-slate-50 p-4 ring-1 ring-slate-100',
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {icon !== undefined && <span className="shrink-0 text-slate-400">{icon}</span>}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900">
        {value}
      </p>
      {hint !== undefined && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
