import type { InputHTMLAttributes } from 'react';

import { cn } from '../lib/cn';

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * A native checkbox with the accent colour every hand-written copy used.
 *
 * Only the control is wrapped, not its label. The call sites each lay their
 * label out differently — a toggle row, a card with a description, an inline
 * reply flag — so a primitive that owned the label would need a variant per
 * site, which is exactly the drift C4 exists to end. `type="checkbox"` and the
 * accent token are what actually got pasted four times, so those live here.
 */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return <input type="checkbox" className={cn('size-4 accent-brand-700', className)} {...props} />;
}
