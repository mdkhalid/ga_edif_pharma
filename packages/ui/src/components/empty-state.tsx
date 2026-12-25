import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * The "there is nothing here yet" state.
 *
 * Empty results are a normal outcome, not an error — so this never looks like a
 * failure. It offers the way out (the action slot) instead of just reporting
 * the absence.
 */
export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: ReactNode;
  /** Decorative glyph shown above the title. */
  icon?: ReactNode;
  /** Usually a button or link that starts the next step. */
  action?: ReactNode;
}

export function EmptyState({
  className,
  title,
  description,
  icon,
  action,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center',
        className,
      )}
      {...props}
    >
      {icon !== undefined && (
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          {icon}
        </span>
      )}
      <p className="text-base font-semibold text-slate-900">{title}</p>
      {description !== undefined && (
        <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      )}
      {action !== undefined && <div className="mt-5">{action}</div>}
    </div>
  );
}
