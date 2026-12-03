import Decimal from 'decimal.js';

import { Money, paisa, ZERO } from '../../pricing';

/**
 * Splits an order's post-discount taxable value across partial invoices.
 *
 * ## Why this is a pure function
 *
 * Partial invoicing is the one money path where the same order is billed more
 * than once, so the rule that makes the invoices add up must be testable
 * without a database. It is also the rule most likely to drift: a rounding
 * convention that looks harmless on one invoice is a filing defect once there
 * are two.
 *
 * ## The rule, stated once
 *
 * For each product, the order has a net taxable value after the order-level
 * discount (`netTaxable`, from `distributeDiscount` over the *whole* order) and
 * an ordered quantity. An invoice takes some of that quantity, and its taxable
 * share is proportional to **what is still un-invoiced**, not to the original
 * order:
 *
 *   remaining = netTaxable − already invoiced taxable
 *   share     = round(remaining × invoicesQty / remainingQty)
 *
 * and when the invoice takes the last unit, the share is exactly `remaining`.
 * That last step is the whole point: the final invoice absorbs the accumulated
 * rounding, so the sum of every invoice's taxable value equals the order's
 * taxable total to the paisa — not approximately.
 *
 * ## What it deliberately does not do
 *
 * It does not recompute tax. Each invoice's tax is computed from its own line
 * values by the invoice builder, as a tax document must be internally
 * consistent (`cgst = taxable × rate/2`, rounded). Splitting a line therefore
 * can move the summed tax by at most a paisa per invoice, which is inherent to
 * per-invoice rounding; the *taxable* reconciliation is exact, and that is the
 * figure the exit criterion is about.
 */
export interface PartialOrderItem {
  readonly productId: string;
  /** Quantity on the order. */
  readonly orderedQuantity: string;
  /** Net taxable value of the whole ordered quantity, after the order discount. */
  readonly netTaxable: string;
}

export interface AlreadyInvoiced {
  readonly quantity: string;
  readonly taxable: string;
}

export interface RequestedQuantity {
  readonly productId: string;
  /** Quantity this invoice covers. Must be > 0 and <= what remains. */
  readonly quantity: string;
}

export interface PartialInvoiceLine {
  readonly productId: string;
  readonly quantity: string;
  readonly taxableValue: string;
  /** The order line's own quantity, kept so the caller can persist `already`. */
  readonly orderedQuantity: string;
  /** The order line's full net taxable, kept for the same reason. */
  readonly orderedTaxable: string;
}

export class PartialInvoiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PartialInvoiceError';
  }
}

/**
 * Allocates taxable value to one invoice's lines.
 *
 * `already` is keyed by product and is the sum across the order's live
 * (non-cancelled) invoices. Products absent from it have nothing invoiced yet.
 */
export function allocatePartialInvoice(
  items: readonly PartialOrderItem[],
  already: ReadonlyMap<string, AlreadyInvoiced>,
  requested: readonly RequestedQuantity[],
): PartialInvoiceLine[] {
  const byProduct = new Map(items.map((item) => [item.productId, item]));
  const seen = new Set<string>();
  const lines: PartialInvoiceLine[] = [];

  for (const want of requested) {
    if (seen.has(want.productId)) {
      throw new PartialInvoiceError('A product may appear only once per invoice.');
    }
    seen.add(want.productId);

    const item = byProduct.get(want.productId);
    if (item === undefined) {
      throw new PartialInvoiceError('An invoiced product is not on this order.');
    }

    const quantity = new Decimal(want.quantity);
    if (quantity.lessThanOrEqualTo(0)) {
      throw new PartialInvoiceError('An invoiced quantity must be greater than zero.');
    }

    const ordered = new Decimal(item.orderedQuantity);
    const invoicedQty = new Decimal(already.get(want.productId)?.quantity ?? 0);
    const invoicedTaxable = new Money(already.get(want.productId)?.taxable ?? 0);

    const remainingQty = ordered.minus(invoicedQty);
    const remainingTaxable = Money.max(new Money(item.netTaxable).minus(invoicedTaxable), ZERO);

    if (quantity.greaterThan(remainingQty)) {
      throw new PartialInvoiceError(
        `Only ${remainingQty.toString()} of that product remains uninvoiced.`,
      );
    }

    // The final slice takes the exact remainder; earlier slices are
    // proportional to what is left. This is what makes the invoices sum to the
    // order's taxable total rather than to a rounding of it.
    const taxable = quantity.equals(remainingQty)
      ? remainingTaxable
      : new Money(remainingTaxable.value.times(quantity).dividedBy(remainingQty)).round();

    lines.push({
      productId: want.productId,
      quantity: quantity.toString(),
      taxableValue: paisa(taxable.toString()),
      orderedQuantity: ordered.toString(),
      orderedTaxable: paisa(item.netTaxable),
    });
  }

  return lines;
}
