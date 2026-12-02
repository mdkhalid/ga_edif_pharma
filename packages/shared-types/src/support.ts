import type { OffsetPaginated } from './common';
import type {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from './enums';

/**
 * Support tickets as they cross the wire (B2, read-only).
 *
 * The viewer answers "what is open, for which organisation, and who owns it" —
 * it does not raise, assign or resolve anything. Those are writes with
 * notification and audit consequences and stay out of this reader.
 */
export interface SupportTicketSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly ticketNo: string;
  readonly subject: string;
  readonly category: SupportTicketCategory;
  readonly priority: SupportTicketPriority;
  readonly status: SupportTicketStatus;
  readonly assigneeId: string | null;
  readonly raisedBy: string | null;
  readonly description: string | null;
  /** ISO 8601. */
  readonly resolvedAt: string | null;
  /** ISO 8601. */
  readonly closedAt: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type SupportTicketPage = OffsetPaginated<SupportTicketSummary>;

/** Assigns a ticket to a staff user in the same tenant. */
export interface AssignSupportTicketRequest {
  readonly assigneeId: string;
}

/** Moves a ticket to another status, optionally with a reason. */
export interface ChangeSupportTicketStatusRequest {
  readonly status: SupportTicketStatus;
  readonly note?: string;
}
