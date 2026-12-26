import type { SelectHTMLAttributes } from 'react';

import { cn } from '../lib/cn';
import { CONTROL_INVALID, CONTROL_RING } from '../lib/control';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Marks the select invalid for assistive technology as well as visually. */
  invalid?: boolean;
}

/**
 * A native `<select>` wearing the design system's chrome.
 *
 * The element stays native on purpose: it is keyboard- and screen-reader-correct
 * for free, and a custom listbox would have to re-earn all of that. What this
 * adds is the visual contract — the same ring, focus outline and disabled
 * treatment as `Input` — so a form mixing the two reads as one family.
 *
 * Sizing is left to the call site. Every existing select sets its own height
 * and width (`h-8 w-40` for the table-density editors, `h-24` for the
 * multi-select), and `cn` merges those over these defaults.
 */
export function Select({ className, invalid = false, ...props }: SelectProps) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={cn('block h-10 w-full px-3', CONTROL_RING, invalid && CONTROL_INVALID, className)}
      {...props}
    />
  );
}
