'use client';

import { linkButtonClasses } from '@medichain/ui';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

/**
 * A router link that looks like a `Button`.
 *
 * `Button` renders a `<button>`, and a button inside an anchor is invalid HTML
 * with the wrong semantics — so navigation keeps a real anchor (middle-click and
 * "open in new tab" still work) and borrows the button's visual language from the
 * shared `linkButtonClasses`, which keeps the styling identical to `Button`
 * without this app owning a second copy of the class strings.
 */
export function LinkButton({
  href,
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: {
  href: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
} & Omit<ComponentProps<typeof Link>, 'href' | 'className' | 'children'>) {
  return (
    <Link href={href} className={linkButtonClasses({ variant, size, className })} {...props}>
      {children}
    </Link>
  );
}
