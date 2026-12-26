import type { InputHTMLAttributes } from 'react';

import { cn } from '../lib/cn';
import { CONTROL_INVALID, CONTROL_RING } from '../lib/control';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Marks the input invalid for assistive technology as well as visually. */
  invalid?: boolean;
}

export function Input({ className, invalid = false, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn('block h-10 w-full px-3', CONTROL_RING, invalid && CONTROL_INVALID, className)}
      {...props}
    />
  );
}
