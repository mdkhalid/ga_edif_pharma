import type { OffsetPaginated } from './common';
import type { ShipmentStatus } from './enums';

/**
 * Shipments as they cross the wire (B2, read-only).
 *
 * The viewer answers "what left the warehouse, with which transporter, and where
 * is it" — it does not create, dispatch or deliver anything. Those are writes
 * with stock and order-status consequences and stay out of this reader.
 */
export interface ShipmentSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly shipmentNo: string;
  readonly transporterName: string | null;
  readonly trackingNumber: string | null;
  readonly status: ShipmentStatus;
  readonly failureReason: string | null;
  /** ISO 8601. */
  readonly expectedDeliveryAt: string | null;
  /** ISO 8601. */
  readonly dispatchedAt: string | null;
  /** ISO 8601. */
  readonly deliveredAt: string | null;
  readonly notes: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type ShipmentPage = OffsetPaginated<ShipmentSummary>;
