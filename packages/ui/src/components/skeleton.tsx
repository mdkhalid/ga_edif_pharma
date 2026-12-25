import type { HTMLAttributes } from 'react';

import { cn } from '../lib/cn';

/**
 * Loading placeholder.
 *
 * Uses the shared `animate-skeleton` shimmer from the design tokens, so a
 * loading state looks the same in every app rather than only where someone
 * remembered to write the gradient by hand.
 */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'animate-skeleton rounded-[var(--radius-control)] bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100 bg-[length:200%_100%]',
        className,
      )}
      {...props}
    />
  );
}
