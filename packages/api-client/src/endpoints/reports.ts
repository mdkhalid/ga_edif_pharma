import type { ReportSummary } from '@medichain/shared-types';

import { unwrap, unwrapText, type MediChainClient } from '../client';

/**
 * Reporting client (B2).
 *
 * `summary` needs `report:read`; `exportCsv` needs `report:export`. They are
 * separate methods because they are separate capabilities and separate risk
 * profiles — showing aggregates is not the same act as downloading them.
 */
export interface SummaryReportOptions {
  /** Inclusive ISO 8601 lower bound. */
  readonly from?: string;
  /** Inclusive ISO 8601 upper bound. */
  readonly to?: string;
}

export interface ReportsApi {
  summary(options?: SummaryReportOptions): Promise<ReportSummary>;
  /** The same figures as CSV text, bounded by the same window. */
  exportCsv(options?: SummaryReportOptions): Promise<string>;
}

export function createReportsApi(client: MediChainClient): ReportsApi {
  return {
    async summary(options = {}) {
      return unwrap<ReportSummary>(
        await client.GET('/reports/summary', { params: { query: options } }),
      );
    },

    async exportCsv(options = {}) {
      return unwrapText(
        await client.GET('/reports/summary/export', {
          params: { query: options },
          parseAs: 'text',
        }),
      );
    },
  };
}
