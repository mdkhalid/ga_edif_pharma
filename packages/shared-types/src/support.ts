import type { OffsetPaginated } from './common';
import type {
  SupportAuthorType,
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

/** One message in a ticket thread. */
export interface SupportMessageSummary {
  readonly id: string;
  readonly ticketId: string;
  /** Null for a system message. */
  readonly authorId: string | null;
  readonly authorType: SupportAuthorType;
  readonly body: string;
  /** Staff-only note; never returned to the buyer. */
  readonly isInternal: boolean;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** A ticket with its visible messages. */
export interface SupportThread {
  readonly ticket: SupportTicketSummary;
  readonly messages: readonly SupportMessageSummary[];
}

/** Raises a ticket for the caller's organisation. */
export interface CreateSupportTicketRequest {
  readonly subject: string;
  readonly category?: SupportTicketCategory;
  readonly priority?: SupportTicketPriority;
  readonly orderId?: string;
  readonly description?: string;
}

/** Adds a message to a thread. `internal` is honoured for staff only. */
export interface PostSupportMessageRequest {
  readonly body: string;
  readonly internal?: boolean;
}
