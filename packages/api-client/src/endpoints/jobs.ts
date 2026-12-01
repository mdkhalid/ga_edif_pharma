import type { JobPage, OutboxStatus } from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only outbox/job client (B2).
 *
 * There is no retry or purge method: those change delivery and belong to an
 * audited write slice. Keeping the client narrow makes that boundary visible
 * to every consumer, not just to someone reading the controller.
 */
export interface ListJobsOptions {
  readonly status?: OutboxStatus;
  /** Case-insensitive substring of the dotted event name. */
  readonly eventType?: string;
  readonly aggregateType?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface JobsApi {
  list(options?: ListJobsOptions): Promise<JobPage>;
}

export function createJobsApi(client: MediChainClient): JobsApi {
  return {
    async list(options = {}) {
      return unwrapPage<JobPage>(
        await client.GET('/jobs', { params: { query: options } }),
      );
    },
  };
}
