import type { OffsetPaginated } from './common';
import type { OutboxStatus } from './enums';

/**
 * Outbox jobs as they cross the wire (B2, read-only).
 *
 * The outbox payload is deliberately not selected or mapped: it can contain
 * order and organisation data, and a queue viewer only needs to answer "what
 * is pending, what failed, and why". Retrying or purging a job is a write with
 * an immediate delivery consequence and stays out of this reader.
 */
export interface JobSummary {
  readonly id: string;
  /** `null` for platform events that are not tenant-owned. */
  readonly tenantId: string | null;
  readonly eventType: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly status: OutboxStatus;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly lastError: string | null;
  /** ISO 8601. */
  readonly publishedAt: string | null;
  /** ISO 8601. */
  readonly availableAt: string;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type JobPage = OffsetPaginated<JobSummary>;
