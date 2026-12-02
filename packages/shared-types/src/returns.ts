import type { OffsetPaginated } from './common';
import type { ReturnStatus } from './enums';

/**
 * Return requests as they cross the wire (B2, read-only).
 *
 * The viewer answers "what was returned, by whom, and in what state" — it does
 * not approve, receive or credit anything. Those are writes with inventory and
 * money consequences and stay out of this reader.
 */
export interface ReturnRequestSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly invoiceId: string | null;
  readonly reason: string;
  readonly status: ReturnStatus;
  readonly notes: string | null;
  /** ISO 8601. */
  readonly requestedAt: string;
  /** ISO 8601. */
  readonly decidedAt: string | null;
  readonly decidedBy: string | null;
  readonly decisionReason: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type ReturnRequestPage = OffsetPaginated<ReturnRequestSummary>;

/** Approves a return request, optionally recording a reason. */
export interface ApproveReturnRequest {
  readonly reason?: string;
}

/** Rejects a return request. A reason is required. */
export interface RejectReturnRequest {
  readonly reason: string;
}
