import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * The heading every screen starts with.
 *
 * Title and description on the left, actions on the right, so a screen with a
 * primary action does not have to invent its own header layout. The actions slot
 * wraps under the title on narrow screens rather than overflowing.
 */
export interface PageHeaderProps extends HTMLAttributes<HTMLElement> {
  title: string;
  description?: ReactNode;
  /** Buttons or links that belong to the heading, e.g. "Browse catalogue". */
  actions?: ReactNode;
}

export function PageHeader({
  className,
  title,
  description,
  actions,
  children,
  ...props
}: PageHeaderProps) {
  return (
    <header
      className={cn('flex flex-wrap items-start justify-between gap-x-6 gap-y-3', className)}
      {...props}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description !== undefined && (
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
        )}
        {children}
      </div>
      {actions !== undefined && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
