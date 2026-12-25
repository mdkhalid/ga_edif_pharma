import type { HTMLAttributes } from 'react';

import { cn } from '../lib/cn';

/**
 * Card variants for different visual contexts.
 *
 * - `default`      : Standard card with subtle elevation (current behavior)
 * - `elevated`     : Higher elevation, softer shadow for primary content
 * - `outlined`     : Border-only card with minimal background fill
 * - `subtle`       : Minimal shadow, maximal use of background texture
 * - `hover-lift`   : Card that lifts on hover (interactive areas)
 * - `clickable`    : Card optimized for click/tap areas with cursor pointer
 */
export type CardVariant =
  | 'default'
  | 'elevated'
  | 'outlined'
  | 'subtle'
  | 'hover-lift'
  | 'clickable';

export type CardSize = 'sm' | 'md' | 'lg';

/**
 * Card component with configurable variant and size.
 *
 * The base class `rounded-[var(--radius-card)] bg-white p-6 shadow-sm ring-1 ring-slate-200`
 * is preserved as the default variant for backward compatibility.
 *
 * All variants share the same root structure so callers can swap `variant` without
 * changing other props.
 */
export function Card({
  className,
  variant = 'default',
  size = 'md',
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: CardVariant; size?: CardSize }) {
  const sizeClasses =
    size === 'sm'
      ? 'p-4'
      : size === 'lg'
        ? 'p-8'
        : 'p-6';

  const variantClasses = cn(
    'rounded-[var(--radius-card)]',
    {
      default: 'bg-white p-6 shadow-sm ring-1 ring-slate-200',
      elevated: 'bg-white p-6 shadow-lg ring-1 ring-slate-100',
      outlined: 'bg-white border border-slate-200 p-6',
      subtle: 'bg-white p-4 shadow-sm ring-1 ring-slate-100',
      'hover-lift':
        'bg-white p-6 shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md hover:-translate-y-0.5',
      clickable:
        'bg-white p-6 shadow-sm ring-1 ring-slate-200 cursor-pointer hover:shadow-md hover:-translate-y-0.5',
    }[variant],
    className,
  );

  return <div className={cn(variantClasses, sizeClasses)} {...props} />;
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-4 space-y-1', className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-lg font-semibold text-slate-900', className)} {...props} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-slate-500', className)} {...props} />;
}