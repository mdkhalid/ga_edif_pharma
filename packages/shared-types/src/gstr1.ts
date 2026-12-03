import type { DecimalString } from './common';

/**
 * GSTR-1 as the platform can honestly produce it (Phase 3).
 *
 * ## What this is
 *
 * The **B2B section (4A)** of a GSTR-1 return: one row per *invoice × GST rate*,
 * carrying the recipient's GSTIN, the invoice identity, the place of supply and
 * the rate-wise taxable and tax amounts. That is the part a distributor files
 * from its own books, and it is the part this system can derive exactly.
 *
 * ## What this is not
 *
 * It is not a GSTN upload file. The portal's JSON schema also carries sections
 * this system has no data for yet (exports, B2C small, credit/debit notes in
 * their own sections, amendments), and emitting a shape that *looks* filable
 * while silently omitting those would be worse than emitting the one section
 * that reconciles. The reconciliation block below is what makes the claim
 * checkable rather than asserted.
 *
 * ## Why every figure is a decimal string
 *
 * A GSTR-1 is reconciled to the paisa. A `Decimal(18,4)` routed through a JSON
 * number loses precision, and a tax figure that is off by a rounding error is a
 * filing defect, not a display bug.
 */
export interface Gstr1Row {
  /** The buyer's 15-character GSTIN, or `null` when the organisation has none. */
  readonly recipientGstin: string | null;
  readonly recipientName: string;
  /** Gapless invoice number, e.g. `INV/2026-27/000123`. */
  readonly invoiceNumber: string;
  /** ISO 8601 date of the invoice. */
  readonly invoiceDate: string;
  /** The invoice's grand total, including round-off. */
  readonly invoiceValue: DecimalString;
  /** The buyer's two-letter state code — the place of supply. */
  readonly placeOfSupply: string | null;
  /** `Y` when the supply is under reverse charge, `N` otherwise. */
  readonly reverseCharge: 'Y' | 'N';
  /** GST rate as a percentage, e.g. `12`. */
  readonly rate: DecimalString;
  readonly taxableValue: DecimalString;
  readonly cgst: DecimalString;
  readonly sgst: DecimalString;
  readonly igst: DecimalString;
}

/**
 * The reconciliation that makes "matches the register" a check rather than a
 * claim. Each figure is summed from the GSTR-1 rows and compared to the same
 * figure summed from the invoice register over the same window.
 */
export interface Gstr1Reconciliation {
  readonly invoiceCount: number;
  readonly rowCount: number;
  readonly taxable: Gstr1Comparison;
  readonly totalTax: Gstr1Comparison;
  readonly invoiceValue: Gstr1Comparison;
  /**
   * Invoices whose buyer has no GSTIN. A B2B filing cannot legitimately carry
   * these, so the export says how many there are rather than emitting a blank.
   */
  readonly missingGstinCount: number;
  /** True only when every comparison balances and no GSTIN is missing. */
  readonly balanced: boolean;
}

export interface Gstr1Comparison {
  /** Total from the GSTR-1 rows. */
  readonly gstr1: DecimalString;
  /** Total from the invoice register over the same window. */
  readonly register: DecimalString;
  /** `gstr1 − register`, exactly. `"0.00"` when they agree. */
  readonly difference: DecimalString;
  readonly matches: boolean;
}

export interface Gstr1Report {
  readonly period: {
    /** ISO 8601, or `null` when unbounded. */
    readonly from: string | null;
    /** ISO 8601, or `null` when unbounded. */
    readonly to: string | null;
  };
  readonly rows: readonly Gstr1Row[];
  readonly reconciliation: Gstr1Reconciliation;
}
