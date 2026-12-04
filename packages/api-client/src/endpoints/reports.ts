import type {
  Gstr1Report,
  PaymentReconciliationReport,
  ReportSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapText, type MediChainClient } from '../client';

/**
 * Reporting client (B2 / Phase 3).
 *
 * `summary` and `gstr1` need `report:read`; the two exports need
 * `report:export`. They are separate methods because they are separate
 * capabilities and separate risk profiles — showing aggregates is not the same
 * act as downloading them.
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
  /**
   * GSTR-1 B2B section 4A, with a reconciliation against the invoice register.
   * Check `reconciliation.balanced` before filing.
   */
  gstr1(options?: SummaryReportOptions): Promise<Gstr1Report>;
  /** The 4A rows as CSV text, bounded by the same window. */
  exportGstr1(options?: SummaryReportOptions): Promise<string>;
  /**
   * Payment ledger versus invoice register, grouped by order. Check
   * `summary.balanced` before treating the night as explained.
   */
  reconciliation(options?: SummaryReportOptions): Promise<PaymentReconciliationReport>;
  /** The unexplained reconciliation rows as CSV text. */
  exportReconciliation(options?: SummaryReportOptions): Promise<string>;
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

    async gstr1(options = {}) {
      return unwrap<Gstr1Report>(
        await client.GET('/reports/gstr1', { params: { query: options } }),
      );
    },

    async exportGstr1(options = {}) {
      return unwrapText(
        await client.GET('/reports/gstr1/export', {
          params: { query: options },
          parseAs: 'text',
        }),
      );
    },

    async reconciliation(options = {}) {
      return unwrap<PaymentReconciliationReport>(
        await client.GET('/reports/payment-reconciliation', { params: { query: options } }),
      );
    },

    async exportReconciliation(options = {}) {
      return unwrapText(
        await client.GET('/reports/payment-reconciliation/export', {
          params: { query: options },
          parseAs: 'text',
        }),
      );
    },
  };
}
