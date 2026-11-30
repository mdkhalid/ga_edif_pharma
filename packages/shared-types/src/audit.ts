import type { JsonValue, OffsetPaginated } from './common';
import type { ActorType, AuditOutcome } from './enums';

/**
 * Audit-log entries as they cross the wire (B2).
 *
 * The store is append-only and the API is read-only: there is deliberately no
 * update or delete route, and no client method for either. `changes` and
 * `metadata` are the field-level diff and free-form context the writer chose;
 * passwords, tokens, OTPs and prescription payloads are never recorded there.
 */
export interface AuditLogSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly action: string;
  readonly entity: string | null;
  readonly entityId: string | null;
  readonly actorType: ActorType;
  readonly actorId: string | null;
  readonly actorEmail: string | null;
  readonly actorRole: string | null;
  readonly outcome: AuditOutcome;
  /** Ties the row to the logs and traces of the originating request. */
  readonly correlationId: string | null;
  readonly requestId: string | null;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly changes: JsonValue | null;
  readonly metadata: JsonValue | null;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type AuditLogPage = OffsetPaginated<AuditLogSummary>;
