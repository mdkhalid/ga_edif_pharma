/**
 * Pricing simulation as it crosses the wire (B2, read-only).
 *
 * A simulation is a preview: it runs the same pure engine the cart and invoice
 * use, against the caller's supplied base prices and (optionally) an
 * organisation's real price-list overrides, and returns the priced lines. It
 * writes nothing and has no export route.
 */
export interface PriceSimulationLineInput {
  readonly productId: string;
  readonly categoryId?: string;
  /** Exact quantity, supports fractional units. */
  readonly quantity: string;
  /** Catalogue base unit price before any override. */
  readonly baseUnitPrice: string;
}

export interface PriceSimulationRequest {
  readonly organisationId: string;
  /** ISO 8601; defaults to "now" on the server. */
  readonly asOf?: string;
  readonly lines: readonly PriceSimulationLineInput[];
}

export interface PriceSimulationLineResult {
  readonly productId: string;
  readonly quantity: string;
  readonly baseUnitPrice: string;
  readonly effectiveUnitPrice: string;
  readonly lineTotal: string;
  readonly baseLineTotal: string;
  readonly discountTotal: string;
  readonly discounts: readonly {
    readonly schemeId: string;
    readonly kind: string;
    readonly amount: string;
    readonly reason: string;
  }[];
  readonly freeQuantity?: string;
}

export interface PriceSimulationResult {
  readonly lines: readonly PriceSimulationLineResult[];
  readonly subtotal: string;
  readonly totalDiscount: string;
  readonly orderDiscount?: string;
  readonly grandTotal: string;
}
