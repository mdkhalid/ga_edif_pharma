import type { DecimalString, OffsetPaginated } from './common';
import type { ShipmentStatus } from './enums';

/**
 * Shipments as they cross the wire (B2).
 *
 * A shipment carries the lines that move stock: `dispatch` decrements
 * `warehouse_stock` and writes a `SALE` ledger entry per line, so the header
 * alone is not enough to describe a consignment.
 */
export interface ShipmentLineSummary {
  readonly id: string;
  readonly lineNo: number;
  readonly productId: string;
  readonly productName: string | null;
  readonly quantity: DecimalString;
}

export interface ShipmentSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly shipmentNo: string;
  readonly transporterName: string | null;
  readonly trackingNumber: string | null;
  readonly status: ShipmentStatus;
  /** The warehouse the goods left from; set at dispatch. */
  readonly warehouseId: string | null;
  readonly failureReason: string | null;
  /** ISO 8601. */
  readonly expectedDeliveryAt: string | null;
  /** ISO 8601. */
  readonly dispatchedAt: string | null;
  /** ISO 8601. */
  readonly deliveredAt: string | null;

  /** The 12-digit e-way bill number; generated for a dispatched consignment. */
  readonly ewbNumber: string | null;
  /** ISO 8601 — when the e-way bill document was generated. */
  readonly ewbGeneratedAt: string | null;
  /** ISO 8601 — the end of the e-way bill's validity window. */
  readonly ewbValidUntil: string | null;

  /** Proof of delivery: who received the consignment. */
  readonly podReceivedBy: string | null;
  /** ISO 8601 — when the POD was signed. */
  readonly podSignedAt: string | null;
  readonly podNotes: string | null;

  readonly notes: string | null;
  readonly lines: readonly ShipmentLineSummary[];
  /** ISO 8601. */
  readonly createdAt: string;
}

export type ShipmentPage = OffsetPaginated<ShipmentSummary>;

/** Creates a shipment against a confirmed order. */
export interface CreateShipmentRequest {
  readonly orderId: string;
  readonly transporterName?: string;
  readonly trackingNumber?: string;
  /** ISO 8601. */
  readonly expectedDeliveryAt?: string;
  readonly notes?: string;
  /**
   * The quantities in the consignment. Omit for a header-only shipment; a
   * shipment with lines must be dispatched with a warehouse, and moves stock.
   */
  readonly lines?: readonly { readonly productId: string; readonly quantity: DecimalString }[];
}

/** Records dispatch details and moves the shipment to DISPATCHED. */
export interface DispatchShipmentRequest {
  /** Required when the shipment has lines: stock leaves this warehouse. */
  readonly warehouseId?: string;
  readonly transporterName?: string;
  readonly trackingNumber?: string;
  /** ISO 8601. */
  readonly expectedDeliveryAt?: string;
}

/** Moves a shipment to another status along the allowed transitions. */
export interface ChangeShipmentStatusRequest {
  readonly status: ShipmentStatus;
  /** Required when moving to DELIVERY_FAILED. */
  readonly failureReason?: string;
  readonly note?: string;
}

/** Records proof of delivery on a DELIVERED consignment. */
export interface RecordPodRequest {
  /** Who signed for the goods (required). */
  readonly receivedBy: string;
  readonly notes?: string;
}
