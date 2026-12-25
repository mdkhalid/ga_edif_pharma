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
 * Padding comes from `size` only (`sm` → p-4, `md` → p-6, `lg` → p-8), never from
 * the variant: two conflicting Tailwind classes (e.g. `p-4` and `p-6`) on one
 * element resolve by stylesheet order rather than intent, which previously made
 * padding inconsistent between variants.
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
      default: 'bg-white shadow-sm ring-1 ring-slate-200',
      elevated: 'bg-white shadow-lg ring-1 ring-slate-100',
      outlined: 'border border-slate-200 bg-white',
      subtle: 'bg-white shadow-sm ring-1 ring-slate-100',
      'hover-lift':
        'bg-white shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md hover:-translate-y-0.5',
      clickable:
        'bg-white shadow-sm ring-1 ring-slate-200 cursor-pointer hover:shadow-md hover:-translate-y-0.5',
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