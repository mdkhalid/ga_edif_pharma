import type { ReportSummary } from '@medichain/shared-types';

import { summaryToCsv } from '../../src/modules/reporting/application/report-csv';

const SUMMARY: ReportSummary = {
  period: { from: '2026-12-01T00:00:00.000Z', to: null },
  orders: {
    total: 3,
    byStatus: { PLACED: 2, DELIVERED: 1 },
    totalValue: '236.00',
  },
  payments: { capturedCount: 2, capturedTotal: '200.00', refundedTotal: '0' },
  invoices: { issuedCount: 1, issuedTotal: '236.00' },
  prescriptions: { pendingCount: 1 },
};

describe('summaryToCsv', () => {
  it('writes a header and one quoted row per metric', () => {
    const csv = summaryToCsv(SUMMARY);
    const lines = csv.split('\n');

    expect(lines[0]).toBe('metric,value');
    expect(lines).toContain('"orders.total","3"');
    expect(lines).toContain('"orders.totalValue","236.00"');
    expect(lines).toContain('"payments.capturedTotal","200.00"');
    expect(lines).toContain('"invoices.issuedTotal","236.00"');
    expect(lines).toContain('"prescriptions.pendingCount","1"');
  });

  it('lists every order status in a stable order', () => {
    const csv = summaryToCsv(SUMMARY);

    expect(csv).toContain('"orders.byStatus.DELIVERED","1"');
    expect(csv).toContain('"orders.byStatus.PLACED","2"');
  });

  it('renders a missing period bound as an empty cell', () => {
    expect(summaryToCsv(SUMMARY)).toContain('"period.to",""');
  });

  it('escapes quotes in caller-supplied values', () => {
    const csv = summaryToCsv({
      ...SUMMARY,
      period: { from: '2026-12-01T00:00:00.000Z', to: 'a","b' },
    });

    expect(csv).toContain('"period.to","a"",""b"');
  });
});
