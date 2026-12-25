import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * Inline status messages.
 *
 * `success` and `info` are polite announcements, `warning` and `danger` are
 * assertive ones — so the variant decides the `role` as well as the colour, and
 * a screen reader is not left to guess whether a message matters.
 */
export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

const VARIANTS: Readonly<Record<AlertVariant, string>> = {
  info: 'bg-brand-50 text-brand-900 ring-brand-200',
  success: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200',
  danger: 'bg-red-50 text-red-900 ring-red-200',
};

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  /** Optional leading glyph. Purely decorative — the text carries the meaning. */
  icon?: ReactNode;
}

export function Alert({ className, variant = 'info', icon, children, ...props }: AlertProps) {
  const assertive = variant === 'warning' || variant === 'danger';

  return (
    <div
      role={assertive ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-[var(--radius-control)] px-4 py-3 text-sm ring-1 ring-inset',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {icon !== undefined && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function AlertTitle({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('font-semibold', className)} {...props} />;
}

export function AlertDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('opacity-90', className)} {...props} />;
}
