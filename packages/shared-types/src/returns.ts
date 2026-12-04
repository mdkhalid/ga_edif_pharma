import type { DecimalString, OffsetPaginated } from './common';
import type { ReturnStatus } from './enums';

/**
 * Return requests as they cross the wire (B2).
 *
 * A return moves through `REQUESTED → APPROVED | REJECTED` (the decision),
 * `APPROVED → RECEIVED` (the goods came back into a warehouse) and
 * `RECEIVED → CREDITED` (a GST credit note was issued). The summary is the list
 * row; the detail adds the lines and the credit note.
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

/**
 * One returned line.
 *
 * `taxableValue` and `taxRate` are snapshotted when the return is raised, from
 * the same priced order the invoice was built from. The credit note is computed
 * from these numbers, never from today's product price.
 */
export interface ReturnRequestLineSummary {
  readonly id: string;
  readonly lineNo: number;
  readonly productId: string;
  readonly productName: string | null;
  readonly quantity: DecimalString;
  readonly receiveQuantity: DecimalString;
  readonly unitPrice: DecimalString;
  readonly taxableValue: DecimalString;
  readonly taxRate: DecimalString;
  readonly hsnCode: string;
  readonly description: string | null;
}

/** The credit note issued for a received return. */
export interface CreditNoteSummary {
  readonly id: string;
  /** Gapless, e.g. `CN/2026-27/000001`. */
  readonly creditNoteNumber: string;
  readonly status: string;
  /** ISO 8601. */
  readonly noteDate: string;
  readonly taxableAmount: DecimalString;
  readonly totalTax: DecimalString;
  readonly total: DecimalString;
  readonly currency: string;
}

export interface ReturnRequestDetail extends ReturnRequestSummary {
  /** ISO 8601. */
  readonly receivedAt: string | null;
  readonly receivedBy: string | null;
  readonly receivedWarehouseId: string | null;
  /** ISO 8601. */
  readonly creditedAt: string | null;
  readonly creditedBy: string | null;
  readonly lines: readonly ReturnRequestLineSummary[];
  readonly creditNote: CreditNoteSummary | null;
}

/** Approves a return request, optionally recording a reason. */
export interface ApproveReturnRequest {
  readonly reason?: string;
}

/** Rejects a return request. A reason is required. */
export interface RejectReturnRequest {
  readonly reason: string;
}
