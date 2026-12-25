import { Badge, type BadgeVariant } from '@medichain/ui';

import type { OrderStatus } from '@medichain/shared-types';
import { TERMINAL_ORDER_STATUSES } from '@medichain/shared-types';

/**
 * One badge variant per status.
 *
 * `Partial` on purpose: the API is the source of truth for status strings, so a
 * status added server-side before this client's copy catches up must still render
 * a pill rather than `undefined`.
 */
const VARIANT: Readonly<Partial<Record<OrderStatus, BadgeVariant>>> = {
  DRAFT: 'neutral',
  PLACED: 'brand',
  PENDING_APPROVAL: 'warning',
  CONFIRMED: 'brand',
  CREDIT_HOLD: 'warning',
  PROCESSING: 'brand',
  PARTIALLY_DISPATCHED: 'brand',
  DISPATCHED: 'brand',
  DELIVERED: 'success',
  DELIVERY_FAILED: 'danger',
  CANCELLED: 'danger',
  REJECTED: 'danger',
  RETURN_REQUESTED: 'neutral',
  RETURNED: 'neutral',
};

/**
 * A status pill for order rows.
 *
 * The variant is derived from the status, not the caller, so every list agrees on
 * what "delivered" looks like. Only the design system's semantic variants are used
 * — no colour classes at the call site — so the pill follows the tokens.
 *
 * Success and danger carry meaning rather than decoration: delivered is the good
 * outcome, cancelled / rejected / a failed delivery are the ones staff must not
 * miss. Everything in flight stays on the brand tone, and the returns sit neutral.
 */
export function OrderStatusBadge({ status, label }: { status: OrderStatus; label: string }) {
  return <Badge variant={VARIANT[status] ?? 'neutral'}>{label}</Badge>;
}

/** Exposed so non-order screens can mark a row terminal without re-deriving it. */
export function isTerminalStatus(status: OrderStatus): boolean {
  return (TERMINAL_ORDER_STATUSES as readonly OrderStatus[]).includes(status);
}
