import type { ReportSummary } from '@medichain/shared-types';

import { unwrap, type MediChainClient } from '../client';

/**
 * Read-only reporting client (B2).
 *
 * There is no export method: `report:export` is a different capability and a
 * different risk profile. Keeping that boundary in the client too means a
 * consumer cannot accidentally ask for a bulk export through this surface.
 */
export interface SummaryReportOptions {
  /** Inclusive ISO 8601 lower bound. */
  readonly from?: string;
  /** Inclusive ISO 8601 upper bound. */
  readonly to?: string;
}

export interface ReportsApi {
  summary(options?: SummaryReportOptions): Promise<ReportSummary>;
}

export function createReportsApi(client: MediChainClient): ReportsApi {
  return {
    async summary(options = {}) {
      return unwrap<ReportSummary>(
        await client.GET('/reports/summary', { params: { query: options } }),
      );
    },
  };
}
