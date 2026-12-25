import type { ClassValue } from 'clsx';

import { cn } from '../lib/cn';
import { type ButtonSize, type ButtonVariant } from './button';

const VARIANTS: Readonly<Record<ButtonVariant, string>> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 focus-visible:outline-brand-700',
  secondary:
    'bg-white text-slate-900 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus-visible:outline-slate-900',
  ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 focus-visible:outline-slate-900',
  danger: 'bg-danger-500 text-white hover:brightness-95 focus-visible:outline-danger-500',
};

const SIZES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

export interface LinkButtonOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: ClassValue;
}

/**
 * The classes that make a link look like a `Button`.
 *
 * Navigation has to stay an anchor: a `<button>` cannot be middle-clicked or
 * opened in a new tab, and nesting a button inside a link is invalid HTML. So
 * the shared package ships the *classes* and each app applies them to its own
 * router link (`next/link`, `react-router`'s `Link`), instead of this package
 * depending on a router it does not own.
 *
 * ```tsx
 * <Link href="/checkout" className={linkButtonClasses({ size: 'lg' })}>Checkout</Link>
 * ```
 */
export function linkButtonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: LinkButtonOptions = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-medium',
    'transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}
