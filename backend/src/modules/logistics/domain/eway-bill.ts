import type { ShipmentStatus } from '@medichain/shared-types';

/**
 * E-way bill derivation (Phase 3, criterion 1) — pure and deterministic so the
 * rules can be tested without a database.
 *
 * An e-way bill is a legal necessity for every inter-state consignment, and in
 * the real system it is minted by the NIC portal, which computes validity from
 * the goods' distance (one day per 200 km, rounded). This service carries no
 * distance anywhere on a consignment, so the honest window is one flat day from
 * dispatch — the minimum the distance rule can give. That is recorded here so
 * nobody later mistakes it for a complete NIC implementation: when distance
 * data arrives, this function is the one to change.
 */

/** The flat validity window, in days. One day is the rule's floor. */
export const EWAY_BILL_VALIDITY_DAYS = 1;

/** The end of the e-way bill's validity window, measured from dispatch. */
export function ewayBillValidUntil(dispatchedAt: Date, validityMs = EWAY_BILL_VALIDITY_DAYS * 86_400_000): Date {
  return new Date(dispatchedAt.getTime() + validityMs);
}

/** States from which a consignment can still get its e-way bill. */
export function canGenerateEwayBill(status: ShipmentStatus): boolean {
  return (
    status === 'DISPATCHED' ||
    status === 'IN_TRANSIT' ||
    status === 'OUT_FOR_DELIVERY'
  );
}

/**
 * A 12-digit numeric e-way bill number, as the EWB format requires.
 *
 * This is a stand-in for the NIC portal's numbering — documented as such on the
 * route — and it is unique per shipment by construction of the one-document
 * rule, not by this collision-resistant draw.
 */
export function generateEwayBillNumber(random: () => number = Math.random): string {
  const firstDigit = Math.floor(random() * 9) + 1;
  const rest = Math.floor(random() * 1e11)
    .toString()
    .padStart(11, '0');
  return `${firstDigit}${rest}`;
}
