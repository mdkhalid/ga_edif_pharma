import { PaymentStatus } from '@medichain/shared-types';

import { ReportQueryService } from '../../src/modules/reporting/application/report-query.service';

/**
 * The summary is pinned at the Prisma seam: each aggregate must carry the
 * tenant filter, the date window must use the right column for each table, and
 * decimal sums must be rendered from the Decimal's own string (never through a
 * JS float). A stub cannot prove the SQL, but it can prove those three things.
 */

const TENANT = '11111111-1111-1111-1111-111111111111';
const FROM = '2026-12-01T00:00:00.000Z';
const TO = '2026-12-31T23:59:59.999Z';

/** Stands in for Prisma's Decimal without pulling in the generated client. */
function dec(value: string): { toString(): string } {
  return { toString: () => value };
}

function makeService() {
  const groupBy = jest.fn(async (_args: Record<string, unknown>) => [
    { status: 'PLACED', _count: { _all: 8 } },
    { status: 'DELIVERED', _count: { _all: 4 } },
  ]);
  const orderAggregate = jest.fn(async (_args: Record<string, unknown>) => ({
    _count: { _all: 12 },
    _sum: { total: dec('1500.2500') },
  }));
  const paymentAggregate = jest.fn(async (args: Record<string, unknown>) => {
    const where = args['where'] as { status?: string };
    return where.status === PaymentStatus.CAPTURED
      ? { _count: { _all: 9 }, _sum: { amount: dec('1200.0000') } }
      : { _count: { _all: 2 }, _sum: { amount: dec('75.5000') } };
  });
  const invoiceAggregate = jest.fn(async (_args: Record<string, unknown>) => ({
    _count: { _all: 7 },
    _sum: { total: dec('1400.0000') },
  }));
  const count = jest.fn(async (_args: Record<string, unknown>) => 3);

  const prisma = {
    customerOrder: { groupBy, aggregate: orderAggregate },
    payment: { aggregate: paymentAggregate },
    invoice: { aggregate: invoiceAggregate },
    prescription: { count },
  } as unknown as ConstructorParameters<typeof ReportQueryService>[0];

  return {
    service: new ReportQueryService(prisma),
    groupBy,
    orderAggregate,
    paymentAggregate,
    invoiceAggregate,
    count,
  };
}

describe('ReportQueryService', () => {
  it('scopes every aggregate to the tenant and applies the date window', async () => {
    const { service, groupBy, orderAggregate, paymentAggregate, invoiceAggregate, count } =
      makeService();

    await service.summary(TENANT, { from: FROM, to: TO });

    expect(groupBy.mock.calls[0]?.[0]).toMatchObject({
      by: ['status'],
      where: {
        tenantId: TENANT,
        createdAt: { gte: new Date(FROM), lte: new Date(TO) },
      },
    });
    expect(orderAggregate.mock.calls[0]?.[0]).toMatchObject({
      where: { tenantId: TENANT, createdAt: { gte: new Date(FROM), lte: new Date(TO) } },
    });
    expect(paymentAggregate.mock.calls.map((call) => call[0])).toEqual([
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          status: PaymentStatus.CAPTURED,
          createdAt: { gte: new Date(FROM), lte: new Date(TO) },
        }),
      }),
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          status: PaymentStatus.REFUNDED,
        }),
      }),
    ]);
    expect(invoiceAggregate.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        invoiceDate: { gte: new Date(FROM), lte: new Date(TO) },
        status: 'ISSUED',
      },
    });
    expect(count.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        createdAt: { gte: new Date(FROM), lte: new Date(TO) },
        status: 'PENDING_VERIFICATION',
      },
    });
  });

  it('keeps only the tenant filter when no window is supplied', async () => {
    const { service, orderAggregate } = makeService();

    const result = await service.summary(TENANT, {});

    expect(orderAggregate.mock.calls[0]?.[0]?.where).toEqual({ tenantId: TENANT });
    expect(result.period).toEqual({ from: null, to: null });
  });

  it('maps grouped statuses and decimal sums without float rounding', async () => {
    const { service } = makeService();
    const summary = await service.summary(TENANT, { from: FROM });

    expect(summary.period).toEqual({ from: FROM, to: null });
    expect(summary.orders).toEqual({
      total: 12,
      byStatus: { PLACED: 8, DELIVERED: 4 },
      totalValue: '1500.2500',
    });
    expect(summary.payments).toEqual({
      capturedCount: 9,
      capturedTotal: '1200.0000',
      refundedTotal: '75.5000',
    });
    expect(summary.invoices).toEqual({ issuedCount: 7, issuedTotal: '1400.0000' });
    expect(summary.prescriptions).toEqual({ pendingCount: 3 });
  });

  it('renders a null sum as zero rather than dropping the field', async () => {
    // Rebuild with a null total: the mapper must still emit a decimal string.
    const prisma = {
      customerOrder: {
        groupBy: jest.fn(async () => []),
        aggregate: jest.fn(async () => ({ _count: { _all: 0 }, _sum: { total: null } })),
      },
      payment: {
        aggregate: jest.fn(async () => ({ _count: { _all: 0 }, _sum: { amount: null } })),
      },
      invoice: {
        aggregate: jest.fn(async () => ({ _count: { _all: 0 }, _sum: { total: null } })),
      },
      prescription: { count: jest.fn(async () => 0) },
    } as unknown as ConstructorParameters<typeof ReportQueryService>[0];

    const summary = await new ReportQueryService(prisma).summary(TENANT, {});

    expect(summary.orders.totalValue).toBe('0');
    expect(summary.payments.capturedTotal).toBe('0');
    expect(summary.invoices.issuedTotal).toBe('0');
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'summary',
    ]);
  });
});
