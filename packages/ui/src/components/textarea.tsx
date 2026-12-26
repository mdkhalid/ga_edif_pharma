import type { TextareaHTMLAttributes } from 'react';

import { cn } from '../lib/cn';
import { CONTROL_INVALID, CONTROL_RING } from '../lib/control';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Marks the textarea invalid for assistive technology as well as visually. */
  invalid?: boolean;
}

/**
 * A native `<textarea>` wearing the design system's chrome.
 *
 * Height is deliberately not imposed here. Every call site already sizes its
 * textarea with `rows` or an explicit `h-*`, and a minimum would silently grow
 * the three-row reply boxes that exist today. A caller that wants a floor can
 * pass one through `className`; `cn` will keep it.
 */
export function Textarea({ className, invalid = false, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn('block w-full px-3 py-2', CONTROL_RING, invalid && CONTROL_INVALID, className)}
      {...props}
    />
  );
}
